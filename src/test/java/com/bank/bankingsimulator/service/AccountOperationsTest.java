package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Базовые денежные операции: пополнение, снятие, перевод, нехватка средств и откат. */
class AccountOperationsTest extends BankingTestBase {

    @Autowired private TransactionService transactionService;

    @Test
    @DisplayName("Пополнение и снятие меняют баланс на точную сумму до копеек и пишутся в историю")
    void depositAndWithdrawAreExact() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "100.10");

        transactionService.deposit(anna.getId(), new OperationRequest(acc.getId(), money("0.20"), null, "взнос"));
        assertThat(balance(acc)).isEqualByComparingTo("100.30"); // 0.1 + 0.2 в BigDecimal без погрешности

        transactionService.withdraw(anna.getId(), new OperationRequest(acc.getId(), money("50.05"), null, "снятие"));
        assertThat(balance(acc)).isEqualByComparingTo("50.25");
        assertThat(transactionRepository.findAll()).extracting(t -> t.getType())
                .containsExactlyInAnyOrder(TransactionType.DEPOSIT, TransactionType.WITHDRAWAL);
    }

    @Test
    @DisplayName("Перевод между счетами: нехватка средств ничего не меняет, сбой после списания откатывает всё")
    void insufficientFundsAndRollback() {
        User anna = user("Анна");
        Account from = account(anna, "KZT", "1000.00");
        Account to = account(anna, "KZT", "0.00");

        assertThatThrownBy(() -> transactionService.transfer(anna.getId(),
                new TransferRequest(from.getId(), to.getId(), money("1000.01"), null, null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Insufficient funds");
        assertThatThrownBy(() -> transactionService.withdraw(anna.getId(),
                new OperationRequest(from.getId(), money("1000.01"), null, null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Insufficient funds");
        assertThat(balance(from)).isEqualByComparingTo("1000.00");

        // Несуществующая категория падает уже после изменения балансов: @Transactional откатывает оба счёта.
        assertThatThrownBy(() -> transactionService.transfer(anna.getId(),
                new TransferRequest(from.getId(), to.getId(), money("400.00"), 987_654L, null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Category not found");
        assertThat(balance(from)).isEqualByComparingTo("1000.00");
        assertThat(balance(to)).isEqualByComparingTo("0.00");
        assertThat(transactionRepository.count()).isZero();

        transactionService.transfer(anna.getId(), new TransferRequest(from.getId(), to.getId(), money("400.00"), null, null));
        assertThat(balance(from)).isEqualByComparingTo("600.00");
        assertThat(balance(to)).isEqualByComparingTo("400.00");
    }
}
