package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AdminDashboardResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.CardStatus;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AdminServiceTest extends BankingTestBase {

    @Autowired private AdminService adminService;
    @Autowired private CardService cardService;
    @Autowired private SecurityService securityService;
    @Autowired private TransactionService transactionService;

    @Test
    @DisplayName("Сводка: ликвидность пересчитана в тенге по курсу сервера, считаются клиенты, карты и заблокированные входы")
    void dashboardStats() {
        User anna = user("Анна");
        account(anna, "KZT", "100000.00");
        account(anna, "USD", "100.00"); // 100 × 463,02 = 46 302,00 ₸
        User locked = user("Борис");
        locked.setLockedUntil(LocalDateTime.now().plusMinutes(10));
        userRepository.save(locked);

        AdminDashboardResponse d = adminService.dashboard();

        assertThat(d.stats().totalLiquidityKzt()).isEqualByComparingTo("146302.00");
        assertThat(d.stats().clientsCount()).isEqualTo(2);
        assertThat(d.stats().accountsCount()).isEqualTo(2);
        assertThat(d.stats().cardsCount()).isEqualTo(2);
        assertThat(d.stats().lockedUsers()).isEqualTo(1);
        assertThat(d.clients()).filteredOn(AdminDashboardResponse.Client::loginLocked).hasSize(1);
        assertThat(d.cards()).allSatisfy(c -> assertThat(c.last4()).hasSize(4));
    }

    @Test
    @DisplayName("График потока денег: пополнения и списания за 6 месяцев в тенге, переводы между своими счетами не считаются")
    void flowChart() {
        User anna = user("Анна");
        Account kzt = account(anna, "KZT", "10000.00");
        Account second = account(anna, "KZT", "0.00");
        Account usd = account(anna, "USD", "0.00");
        cardService.setDailyLimit(anna.getId(), cardOf(kzt).getId(), money("5000000.00"));
        transactionService.deposit(anna.getId(), new com.bank.bankingsimulator.dto.OperationRequest(kzt.getId(), money("200000.00"), null, "Пополнение"));
        transactionService.deposit(anna.getId(), new com.bank.bankingsimulator.dto.OperationRequest(usd.getId(), money("10.00"), null, "Пополнение $"));
        transactionService.withdraw(anna.getId(), new com.bank.bankingsimulator.dto.OperationRequest(kzt.getId(), money("30000.00"), null, "Снятие"));
        transactionService.transfer(anna.getId(), new com.bank.bankingsimulator.dto.TransferRequest(kzt.getId(), second.getId(), money("50000.00"), null, "Между своими"));

        var flow = adminService.dashboard().flow();

        assertThat(flow).hasSize(6);
        assertThat(flow.get(5).month()).isEqualTo(java.time.YearMonth.now().toString());
        assertThat(flow.get(5).income()).isEqualByComparingTo("204630.20"); // 200 000 + 10 $ × 463,02
        assertThat(flow.get(5).expenses()).isEqualByComparingTo("30000.00");
        assertThat(flow.get(0).income()).isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("Блокировка карты админом: списания запрещены, клиент не может её разморозить, событие видно клиенту")
    void adminBlocksCard() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "50000.00");
        Long cardId = cardOf(acc).getId();

        adminService.setCardBlocked(cardId, true);

        assertThat(cardOf(acc).getStatus()).isEqualTo(CardStatus.BLOCKED);
        assertThatThrownBy(() -> transactionService.withdraw(anna.getId(),
                new com.bank.bankingsimulator.dto.OperationRequest(acc.getId(), money("100.00"), null, "Снятие")))
                .hasMessageContaining("заблокирована банком");
        assertThatThrownBy(() -> cardService.setStatus(anna.getId(), cardId, "ACTIVE"))
                .hasMessageContaining("только администратор");
        assertThatThrownBy(() -> cardService.setStatus(anna.getId(), cardId, "BLOCKED"))
                .hasMessageContaining("Карта заблокирована банком");
        assertThat(securityService.state(anna.getId(), null).auditLog()).extracting(e -> e.type()).contains("ADMIN_BLOCK_CARD");

        adminService.setCardBlocked(cardId, false);
        cardService.setStatus(anna.getId(), cardId, "FROZEN"); // клиент снова управляет картой
        assertThat(cardOf(acc).getStatus()).isEqualTo(CardStatus.FROZEN);
    }

    @Test
    @DisplayName("Лимит карты меняется админом с проверкой, разблокировка входа снимает блокировку и сбрасывает счётчик")
    void limitAndUnlock() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "50000.00");
        adminService.setCardLimit(cardOf(acc).getId(), money("120000"));
        assertThat(cardOf(acc).getDailyLimit()).isEqualByComparingTo("120000.00");

        User u = userRepository.findById(anna.getId()).orElseThrow();
        u.setLockedUntil(LocalDateTime.now().plusMinutes(15));
        u.setFailedLoginAttempts(3);
        userRepository.save(u);

        assertThat(adminService.unlockLogins()).isEqualTo(1);
        User after = userRepository.findById(anna.getId()).orElseThrow();
        assertThat(after.getLockedUntil()).isNull();
        assertThat(after.getFailedLoginAttempts()).isZero();
        assertThat(adminService.securityEvents()).extracting(AdminDashboardResponse.SecurityRow::type)
                .contains("ADMIN_UNLOCK_GUARD", "ADMIN_LIMIT_UPDATE");
        assertThatThrownBy(() -> adminService.setCardBlocked(999999L, true)).hasMessageContaining("не найдена");
    }
}
