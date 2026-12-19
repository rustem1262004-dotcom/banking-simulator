package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CreateGoalRequest;
import com.bank.bankingsimulator.dto.DepositResponse;
import com.bank.bankingsimulator.dto.OpenDepositRequest;
import com.bank.bankingsimulator.dto.SavingsGoalResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Deposit;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.DepositRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Вклады и копилки: деньги между счётом и накоплением двигаются атомарно (@Transactional). */
class SavingsServiceTest extends BankingTestBase {

    @Autowired private SavingsService savingsService;
    @Autowired private DepositRepository depositRepository;

    @Test
    @DisplayName("Накопления: открытие вклада, пополнение и вывод меняют счёт и вклад вместе и пишутся в историю")
    void depositLifecycleMovesMoney() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "100000.00");

        DepositResponse deposit = savingsService.openDeposit(anna.getId(),
                new OpenDepositRequest("orda-accumulative", acc.getId(), money("30000.00"), null));
        assertThat(balance(acc)).isEqualByComparingTo("70000.00");
        assertThat(deposit.balance()).isEqualByComparingTo("30000.00");

        savingsService.topUpDeposit(anna.getId(), deposit.id(), acc.getId(), money("5000.50"));
        assertThat(balance(acc)).isEqualByComparingTo("64999.50");

        DepositResponse after = savingsService.withdrawFromDeposit(anna.getId(), deposit.id(), acc.getId(), money("10000.00"));
        assertThat(after.balance()).isEqualByComparingTo("25000.50");
        assertThat(balance(acc)).isEqualByComparingTo("74999.50");

        // Сумма на счёте и во вкладе остаётся равной исходным 100 000.
        assertThat(balance(acc).add(savingsService.deposits(anna.getId()).getFirst().balance()))
                .isEqualByComparingTo("100000.00");
        assertThat(transactionRepository.findAll()).hasSize(3)
                .allMatch(t -> t.getType() == TransactionType.SAVINGS);
    }

    @Test
    @DisplayName("Накопления: при нехватке средств ни счёт, ни вклад не меняются, вклад не создаётся (откат)")
    void insufficientFundsRollsBackDeposit() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "20000.00");

        assertThatThrownBy(() -> savingsService.openDeposit(anna.getId(),
                new OpenDepositRequest("orda-accumulative", acc.getId(), money("20000.01"), null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Недостаточно");

        assertThat(balance(acc)).isEqualByComparingTo("20000.00");
        assertThat(depositRepository.count()).isZero();
        assertThat(transactionRepository.count()).isZero();
    }

    @Test
    @DisplayName("Срочный вклад нельзя забрать до окончания срока; гибкий — можно в любой момент")
    void termDepositIsLockedUntilMaturity() {
        User anna = user("Анна");
        Account acc = account(anna, "KZT", "200000.00");
        DepositResponse term = savingsService.openDeposit(anna.getId(),
                new OpenDepositRequest("orda-term", acc.getId(), money("60000.00"), 12));

        assertThatThrownBy(() -> savingsService.withdrawFromDeposit(anna.getId(), term.id(), acc.getId(), money("1000.00")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("срок");
        assertThat(balance(acc)).isEqualByComparingTo("140000.00");

        // Срок вышел (вклад открыт 13 месяцев назад) — вывод разрешён.
        Deposit stored = depositRepository.findById(term.id()).orElseThrow();
        stored.setOpenedAt(LocalDateTime.now().minusMonths(13));
        depositRepository.save(stored);
        savingsService.withdrawFromDeposit(anna.getId(), term.id(), acc.getId(), money("60000.00"));
        assertThat(balance(acc)).isEqualByComparingTo("200000.00");
    }

    @Test
    @DisplayName("Копилка: пополнение и вывод со счёта, чужой счёт и чужая копилка недоступны")
    void goalTopUpAndOwnership() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account annaAcc = account(anna, "KZT", "50000.00");
        Account borisAcc = account(boris, "KZT", "50000.00");

        SavingsGoalResponse goal = savingsService.createGoal(anna.getId(),
                new CreateGoalRequest("Ноутбук", "Техника", money("300000.00")));
        savingsService.topUpGoal(anna.getId(), goal.id(), annaAcc.getId(), money("12000.00"));
        SavingsGoalResponse after = savingsService.withdrawFromGoal(anna.getId(), goal.id(), annaAcc.getId(), money("2000.00"));

        assertThat(after.savedAmount()).isEqualByComparingTo("10000.00");
        assertThat(balance(annaAcc)).isEqualByComparingTo("40000.00");

        assertThatThrownBy(() -> savingsService.topUpGoal(anna.getId(), goal.id(), borisAcc.getId(), money("100.00")))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> savingsService.topUpGoal(boris.getId(), goal.id(), borisAcc.getId(), money("100.00")))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(balance(borisAcc)).isEqualByComparingTo("50000.00");
        assertThatThrownBy(() -> savingsService.withdrawFromGoal(anna.getId(), goal.id(), annaAcc.getId(), money("10000.01")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
