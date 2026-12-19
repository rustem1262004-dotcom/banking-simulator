package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InternationalQuoteResponse;
import com.bank.bankingsimulator.dto.InternationalTransferRequest;
import com.bank.bankingsimulator.dto.InternationalTransferResultResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Международные переводы: курс, комиссия и статус считает сервер, списание атомарно. */
class InternationalTransferTest extends BankingTestBase {

    @Autowired private TransferService transferService;
    @Autowired private CardService cardService;

    private InternationalTransferRequest request(Account from, String country, String rail, String amount) {
        return new InternationalTransferRequest(from.getId(), country, null, rail, "Aidar Nurlan",
                "TR330006100519786457841326", "TCZBTR2A", money(amount), null);
    }

    @Test
    @DisplayName("Перевод в Турцию по SWIFT: сумма и минимальная комиссия списаны, статус PENDING, курс и страна записаны")
    void swiftTransferChargesFeeAndIsPending() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "200000.00");

        InternationalTransferResultResponse result = transferService.transferInternational(anna.getId(),
                request(acc, "TR", "SWIFT", "100000.00"));

        // 1,5 % от 100 000 = 1 500 < минимума 3 500, поэтому комиссия 3 500; курс 463,02 ₸ за 1 USD.
        assertThat(result.fee()).isEqualByComparingTo("3500.00");
        assertThat(result.total()).isEqualByComparingTo("103500.00");
        assertThat(result.status()).isEqualTo("PENDING");
        assertThat(result.foreignCurrency()).isEqualTo("USD");
        assertThat(result.foreignAmount()).isEqualByComparingTo("215.97");
        assertThat(balance(acc)).isEqualByComparingTo("96500.00");

        List<Transaction> rows = transactionRepository.findAll();
        assertThat(rows).extracting(Transaction::getType)
                .containsExactlyInAnyOrder(TransactionType.INTERNATIONAL_TRANSFER, TransactionType.FEE);
        Transaction main = rows.stream().filter(t -> t.getType() == TransactionType.INTERNATIONAL_TRANSFER).findFirst().orElseThrow();
        assertThat(main.getStatus()).isEqualTo(TransactionStatus.PENDING);
        assertThat(main.getCountry()).isEqualTo("TR");
        assertThat(main.getFee()).isEqualByComparingTo("3500.00");
        assertThat(main.getFxRate()).isEqualByComparingTo("463.02");
        assertThat(main.getAmount()).isEqualByComparingTo("100000.00");
    }

    @Test
    @DisplayName("Процентная комиссия и мгновенное направление: Узбекистан по Visa Direct сразу COMPLETED")
    void instantCorridorIsCompleted() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "1000000.00");
        cardService.setDailyLimit(anna.getId(), cardOf(acc).getId(), money("2000000.00")); // по умолчанию лимит карты 250 000

        InternationalQuoteResponse quote = transferService.quoteInternational("UZ", "VISA_DIRECT", "USD", money("500000.00"));
        InternationalTransferResultResponse result = transferService.transferInternational(anna.getId(),
                new InternationalTransferRequest(acc.getId(), "UZ", "USD", "VISA_DIRECT", "Dilnoza Karimova",
                        "4400 6612 0098 3315", null, money("500000.00"), "Подарок"));

        // 0,8 % от 500 000 = 4 000 > минимума 1 500.
        assertThat(quote.fee()).isEqualByComparingTo("4000.00");
        assertThat(result.fee()).isEqualByComparingTo(quote.fee());
        assertThat(result.total()).isEqualByComparingTo(quote.total());
        assertThat(result.status()).isEqualTo("COMPLETED");
        assertThat(balance(acc)).isEqualByComparingTo("496000.00");
    }

    @Test
    @DisplayName("Нехватка средств: ни баланс, ни история не меняются")
    void insufficientFundsChangesNothing() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "100000.00");

        // 100 000 + комиссия 3 500 больше остатка.
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(acc, "TR", "SWIFT", "100000.00")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Недостаточно");

        assertThat(balance(acc)).isEqualByComparingTo("100000.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Откат: сбой записи перевода после списания возвращает баланс и не оставляет операций")
    void failureAfterDebitRollsBack() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "300000.00");
        // Описание длиннее колонки (255): БД отвергнет запись уже после списания, @Transactional откатит всё.
        InternationalTransferRequest tooLong = new InternationalTransferRequest(acc.getId(), "DE", "EUR", "SWIFT",
                "Hans Mueller", "DE89370400440532013000", "DEUTDEFF", money("50000.00"), "x".repeat(400));

        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), tooLong))
                .isInstanceOf(RuntimeException.class);

        assertThat(balance(acc)).isEqualByComparingTo("300000.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Серверные проверки: неверный BIC, чужой счёт, валютный счёт, замороженная карта, лимиты суммы")
    void serverRejectsInvalidRequests() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account acc = account(anna, "KZT", "500000.00");
        Account usd = account(anna, "USD", "5000.00");
        Account foreign = account(boris, "KZT", "500000.00");

        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(),
                new InternationalTransferRequest(acc.getId(), "TR", null, "SWIFT", "Aidar Nurlan",
                        "TR330006100519786457841326", "BAD", money("50000.00"), null)))
                .hasMessageContaining("SWIFT");
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(foreign, "TR", "SWIFT", "50000.00")))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(usd, "TR", "SWIFT", "50000.00")))
                .hasMessageContaining("тенге");
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(acc, "ZZ", "SWIFT", "50000.00")))
                .hasMessageContaining("Страна");
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(acc, "TR", "SWIFT", "100.00")))
                .hasMessageContaining("от");

        cardService.setStatus(anna.getId(), cardOf(acc).getId(), "FROZEN");
        assertThatThrownBy(() -> transferService.transferInternational(anna.getId(), request(acc, "TR", "SWIFT", "50000.00")))
                .hasMessageContaining("заморожена");
        assertThat(balance(acc)).isEqualByComparingTo("500000.00");
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Подтверждение: PENDING становится COMPLETED после срока, свежие переводы не трогаются")
    void pendingTransfersAreSettled() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "500000.00");
        transferService.transferInternational(anna.getId(), request(acc, "US", "SWIFT", "100000.00"));

        assertThat(transferService.settleInternationalDue(LocalDateTime.now().minusMinutes(5))).isZero();
        assertThat(transferService.settleInternationalDue(LocalDateTime.now().plusMinutes(5))).isEqualTo(1);

        assertThat(transactionRepository.findAll()).filteredOn(t -> t.getType() == TransactionType.INTERNATIONAL_TRANSFER)
                .singleElement().extracting(Transaction::getStatus).isEqualTo(TransactionStatus.COMPLETED);
    }
}
