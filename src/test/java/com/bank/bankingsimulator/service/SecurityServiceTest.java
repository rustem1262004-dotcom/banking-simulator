package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.LoginRequest;
import com.bank.bankingsimulator.dto.InternationalTransferRequest;
import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.SecurityRequests;
import com.bank.bankingsimulator.dto.SecuritySettingsRequest;
import com.bank.bankingsimulator.dto.SecurityStateResponse;
import com.bank.bankingsimulator.dto.TransferCreateRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.TransferMethod;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** ORDA Shield: защита входа, PIN, смена пароля, 2FA, запреты, журнал и сессии. */
class SecurityServiceTest extends BankingTestBase {

    @Autowired private SecurityService securityService;
    @Autowired private UserService userService;
    @Autowired private TransferService transferService;
    @Autowired private TransactionService transactionService;
    @Autowired private PasswordEncoder passwordEncoder;

    private User userWithPassword(String name, String password) {
        User u = user(name);
        u.setPasswordHash(passwordEncoder.encode(password));
        return userRepository.save(u);
    }

    private SecuritySettingsRequest settings(Boolean twoFactor, String threshold, Boolean blockIntl, Boolean blockOnline) {
        return new SecuritySettingsRequest(null, null, twoFactor,
                threshold == null ? null : money(threshold), null, blockOnline, blockIntl);
    }

    private TransferCreateRequest external(Account from, String amount, String otp) {
        return new TransferCreateRequest(TransferMethod.EXTERNAL, from.getId(), null, "5169 4931 2345 6789",
                money(amount), null, otp);
    }

    private long events(User u, String type) {
        return securityService.state(u.getId(), null).auditLog().stream().filter(e -> e.type().equals(type)).count();
    }

    // ---------- защита от подбора пароля ----------

    @Test
    @DisplayName("Подбор пароля: после 5 неверных попыток вход блокируется, даже верный пароль не пускает")
    void accountLocksAfterWrongPasswords() {
        User u = userWithPassword("Анна", "Correct#2026");
        LoginRequest wrong = new LoginRequest(u.getEmail(), "wrong-password");

        for (int i = 0; i < 4; i++) {
            assertThatThrownBy(() -> userService.authenticate(wrong, "10.0.0.1"))
                    .isInstanceOf(BadCredentialsException.class).hasMessage("Invalid email or password");
        }
        assertThatThrownBy(() -> userService.authenticate(wrong, "10.0.0.1"))
                .isInstanceOf(BadCredentialsException.class).hasMessageContaining("заблокирован");

        assertThatThrownBy(() -> userService.authenticate(new LoginRequest(u.getEmail(), "Correct#2026"), "10.0.0.1"))
                .hasMessageContaining("заблокирован до");
        assertThat(userRepository.findById(u.getId()).orElseThrow().getLockedUntil()).isAfter(LocalDateTime.now());
        assertThat(events(u, "LOGIN_FAILED")).isEqualTo(4);
        assertThat(events(u, "ACCOUNT_LOCKED")).isEqualTo(1);
    }

    @Test
    @DisplayName("Успешный вход сбрасывает счётчик, а после срока блокировки вход снова работает")
    void successfulLoginResetsCounterAndLockExpires() {
        User u = userWithPassword("Борис", "Correct#2026");
        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> userService.authenticate(new LoginRequest(u.getEmail(), "bad"), null));
        }
        userService.authenticate(new LoginRequest(u.getEmail(), "Correct#2026"), "10.0.0.2");
        assertThat(userRepository.findById(u.getId()).orElseThrow().getFailedLoginAttempts()).isZero();
        assertThat(events(u, "LOGIN_SUCCESS")).isEqualTo(1);

        User locked = userRepository.findById(u.getId()).orElseThrow();
        locked.setLockedUntil(LocalDateTime.now().minusMinutes(1)); // срок блокировки истёк
        userRepository.save(locked);
        assertThat(userService.authenticate(new LoginRequest(u.getEmail(), "Correct#2026"), null).email()).isEqualTo(u.getEmail());
    }

    // ---------- PIN ----------

    @Test
    @DisplayName("PIN хранится хэшем, неверные попытки считаются, после 5 проверка блокируется")
    void pinVerificationAndLock() {
        User u = user("Анна");
        assertThatThrownBy(() -> securityService.updateSettings(u.getId(),
                new SecuritySettingsRequest(true, null, null, null, null, null, null), null))
                .hasMessageContaining("Сначала задайте PIN");
        assertThatThrownBy(() -> securityService.updateSettings(u.getId(),
                new SecuritySettingsRequest(null, "12ab", null, null, null, null, null), null))
                .hasMessageContaining("4 цифры");

        securityService.updateSettings(u.getId(), new SecuritySettingsRequest(null, "4321", null, null, null, null, null), null);
        assertThat(securityService.settingsOf(u.getId()).getPinHash()).isNotEqualTo("4321").startsWith("$2");
        assertThat(securityService.verifyPin(u.getId(), "4321", null)).isNull();

        assertThat(securityService.verifyPin(u.getId(), "0000", null)).contains("Осталось попыток: 4");
        for (int i = 0; i < 3; i++) {
            securityService.verifyPin(u.getId(), "0000", null);
        }
        assertThat(securityService.verifyPin(u.getId(), "0000", null)).contains("заблокирована");
        assertThat(securityService.verifyPin(u.getId(), "4321", null)).contains("Слишком много"); // даже верный PIN
        assertThat(events(u, "PIN_LOCKED")).isEqualTo(1);
    }

    // ---------- смена пароля ----------

    @Test
    @DisplayName("Смена пароля: неверный текущий отклоняется и пишется в журнал; новый работает, сторонние сессии закрываются")
    void passwordChange() {
        User u = userWithPassword("Анна", "Old#Password1");
        securityService.registerSession(u, "sess-current", "Mozilla Chrome/120 Windows", "10.0.0.1");
        securityService.registerSession(u, "sess-other", "Mozilla Firefox/120 Android", "10.0.0.9");

        assertThatThrownBy(() -> securityService.changePassword(u.getId(), "nope", "New#Password2", "sess-current", null))
                .hasMessageContaining("неверно");
        assertThat(events(u, "PWD_FAIL")).isEqualTo(1); // запись сохранена, хотя операция отклонена
        assertThatThrownBy(() -> securityService.changePassword(u.getId(), "Old#Password1", "short", "sess-current", null))
                .hasMessageContaining("минимум 8");
        assertThatThrownBy(() -> securityService.changePassword(u.getId(), "Old#Password1", "Old#Password1", "sess-current", null))
                .hasMessageContaining("отличаться");

        securityService.changePassword(u.getId(), "Old#Password1", "New#Password2", "sess-current", "10.0.0.1");

        assertThat(userService.authenticate(new LoginRequest(u.getEmail(), "New#Password2"), null)).isNotNull();
        assertThatThrownBy(() -> userService.authenticate(new LoginRequest(u.getEmail(), "Old#Password1"), null))
                .isInstanceOf(BadCredentialsException.class);
        assertThat(securityService.isRevokedAndTouch("sess-other")).isTrue();
        assertThat(securityService.isRevokedAndTouch("sess-current")).isFalse();
        assertThat(securityService.settingsOf(u.getId()).getPasswordChangedAt()).isNotNull();
        assertThat(events(u, "PWD_CHANGED")).isEqualTo(1);
    }

    // ---------- сессии ----------

    @Test
    @DisplayName("Список сессий и завершение остальных: текущая остаётся, чужие получают 401 при следующем запросе")
    void sessionsList() {
        User u = user("Анна");
        securityService.registerSession(u, "s1", "Mozilla Edg/120 Windows", "10.0.0.1");
        securityService.registerSession(u, "s2", "Mozilla iPhone Safari/605", "10.0.0.2");

        SecurityStateResponse before = securityService.state(u.getId(), "s1");
        assertThat(before.sessions()).hasSize(2);
        assertThat(before.sessions()).filteredOn(SecurityStateResponse.Session::current).extracting(SecurityStateResponse.Session::device)
                .containsExactly("Edge · Windows");

        assertThat(securityService.terminateOtherSessions(u.getId(), "s1", null)).isEqualTo(1);
        assertThat(securityService.state(u.getId(), "s1").sessions()).extracting(SecurityStateResponse.Session::id).containsExactly("s1");
        assertThat(securityService.isRevokedAndTouch("s2")).isTrue();
        assertThat(events(u, "SESSIONS_REVOKED")).isEqualTo(1);
    }

    // ---------- запреты ORDA Shield ----------

    @Test
    @DisplayName("Запрет международных переводов: сервер отклоняет перевод, деньги не двигаются, попытка в журнале")
    void blockInternationalIsEnforced() {
        User u = user("Анна");
        Account acc = account(u, "KZT", "500000.00");
        securityService.updateSettings(u.getId(), settings(null, null, true, null), null);

        assertThatThrownBy(() -> transferService.transferInternational(u.getId(), new InternationalTransferRequest(
                acc.getId(), "TR", "USD", "SWIFT", "Aidar Nurlan", "TR330006100519786457841326", "TCZBTR2A",
                money("50000.00"), null))).hasMessageContaining("заблокированы настройками ORDA Shield");

        assertThat(balance(acc)).isEqualByComparingTo("500000.00");
        assertThat(transactionRepository.count()).isZero();
        assertThat(events(u, "BLOCKED_INTL")).isEqualTo(1);

        securityService.updateSettings(u.getId(), settings(null, null, false, null), null);
        assertThat(transferService.transferInternational(u.getId(), new InternationalTransferRequest(
                acc.getId(), "TR", "USD", "SWIFT", "Aidar Nurlan", "TR330006100519786457841326", "TCZBTR2A",
                money("50000.00"), null)).fee()).isEqualByComparingTo("3500.00");
    }

    @Test
    @DisplayName("Запрет интернет-платежей: платёж за услуги отклоняется, обычное снятие проходит")
    void blockOnlinePaymentsIsEnforced() {
        User u = user("Анна");
        Account acc = account(u, "KZT", "100000.00");
        securityService.updateSettings(u.getId(), settings(null, null, null, true), null);

        assertThatThrownBy(() -> transactionService.withdraw(u.getId(),
                new OperationRequest(acc.getId(), money("1000.00"), null, "Оплата услуги", true)))
                .hasMessageContaining("Интернет-платежи запрещены");
        assertThat(balance(acc)).isEqualByComparingTo("100000.00");

        transactionService.withdraw(u.getId(), new OperationRequest(acc.getId(), money("1000.00"), null, "Снятие", false));
        assertThat(balance(acc)).isEqualByComparingTo("99000.00");
    }

    // ---------- 2FA ----------

    @Test
    @DisplayName("2FA: перевод от порога требует одноразовый код; неверный и повторный код отклоняются, ниже порога код не нужен")
    void twoFactorThreshold() {
        User u = user("Анна");
        Account acc = account(u, "KZT", "500000.00");
        cardService().setDailyLimit(u.getId(), cardOf(acc).getId(), money("5000000.00"));
        securityService.updateSettings(u.getId(), settings(true, "20000", null, null), null);

        transferService.transfer(u.getId(), external(acc, "10000.00", null)); // ниже порога
        assertThatThrownBy(() -> transferService.transfer(u.getId(), external(acc, "30000.00", null)))
                .hasMessageContaining("Требуется код подтверждения");
        assertThatThrownBy(() -> securityService.issueOtp(user("Другой").getId(), null)).hasMessageContaining("2FA выключена");

        String code = securityService.issueOtp(u.getId(), null).code();
        String wrong = code.equals("000000") ? "111111" : "000000";
        assertThatThrownBy(() -> transferService.transfer(u.getId(), external(acc, "30000.00", wrong)))
                .hasMessageContaining("Осталось попыток: 2");
        assertThat(balance(acc)).isEqualByComparingTo("489900.00"); // списан только первый перевод (10 000 + 100 комиссии)

        transferService.transfer(u.getId(), external(acc, "30000.00", code));
        assertThat(balance(acc)).isEqualByComparingTo("459750.00");
        assertThatThrownBy(() -> transferService.transfer(u.getId(), external(acc, "30000.00", code)))
                .hasMessageContaining("истёк или не запрошен"); // код одноразовый
        assertThat(events(u, "2FA_FAIL")).isEqualTo(1);
        assertThat(events(u, "TRANSFER_VERIFIED")).isEqualTo(1);
    }

    @Test
    @DisplayName("2FA: три неверных кода сжигают код; международный перевод требует код при любой сумме")
    void twoFactorAttemptsAndInternational() {
        User u = user("Анна");
        Account acc = account(u, "KZT", "500000.00");
        securityService.updateSettings(u.getId(), settings(true, "1000000", null, null), null);
        InternationalTransferRequest noCode = new InternationalTransferRequest(acc.getId(), "UZ", "USD", "VISA_DIRECT",
                "Dilnoza Karimova", "4400 6612 0098 3315", null, money("10000.00"), null);

        assertThatThrownBy(() -> transferService.transferInternational(u.getId(), noCode))
                .hasMessageContaining("Требуется код подтверждения");

        String code = securityService.issueOtp(u.getId(), null).code();
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> transferService.transferInternational(u.getId(), withOtp(noCode, wrong)));
        }
        assertThatThrownBy(() -> transferService.transferInternational(u.getId(), withOtp(noCode, code)))
                .hasMessageContaining("истёк или не запрошен");

        String fresh = securityService.issueOtp(u.getId(), null).code();
        assertThat(transferService.transferInternational(u.getId(), withOtp(noCode, fresh)).total()).isEqualByComparingTo("11500.00");
    }

    @Test
    @DisplayName("Настройки: порог и автоблокировка проверяются на сервере, переводы между своими счетами 2FA не требуют")
    void settingsValidationAndOwnTransfers() {
        User u = user("Анна");
        Account a = account(u, "KZT", "100000.00");
        Account b = account(u, "KZT", "0.00");
        assertThatThrownBy(() -> securityService.updateSettings(u.getId(), settings(null, "-5", null, null), null))
                .hasMessageContaining("Порог");
        assertThatThrownBy(() -> securityService.updateSettings(u.getId(),
                new SecuritySettingsRequest(null, null, null, null, 0, null, null), null)).hasMessageContaining("Автоблокировка");

        securityService.updateSettings(u.getId(), settings(true, "100", null, null), null);
        transferService.transfer(u.getId(), new TransferCreateRequest(TransferMethod.OWN, a.getId(), b.getId(), null, money("50000.00"), null));
        assertThat(balance(b)).isEqualByComparingTo("50000.00");

        SecurityStateResponse state = securityService.state(u.getId(), null);
        assertThat(state.twoFactorEnabled()).isTrue();
        assertThat(state.twoFactorThreshold()).isEqualByComparingTo("100.00");
        assertThat(state.pinSet()).isFalse();
    }

    @Autowired private CardService cardService;

    private CardService cardService() {
        return cardService;
    }

    private static InternationalTransferRequest withOtp(InternationalTransferRequest r, String otp) {
        return new InternationalTransferRequest(r.fromAccountId(), r.country(), r.currency(), r.rail(), r.recipientName(),
                r.recipient(), r.swiftBic(), r.amount(), r.description(), otp);
    }
}
