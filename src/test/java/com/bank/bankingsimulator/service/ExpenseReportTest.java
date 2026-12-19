package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.BudgetLimitRequest;
import com.bank.bankingsimulator.dto.BudgetResponse;
import com.bank.bankingsimulator.dto.BudgetUpdateRequest;
import com.bank.bankingsimulator.dto.MonthlyReportResponse;
import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.OpenDepositRequest;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.YearMonth;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Анализ расходов и лимиты бюджета: свои переводы и накопления расходом не считаются. */
class ExpenseReportTest extends BankingTestBase {

    @Autowired private ReportService reportService;
    @Autowired private BudgetService budgetService;
    @Autowired private TransactionService transactionService;
    @Autowired private SavingsService savingsService;

    private final String month = YearMonth.now().toString();

    @Test
    @DisplayName("Отчёт: перевод между своими счетами и вклад — не расход и не доход, настоящая трата считается")
    void ownTransfersAreNotExpenses() {
        User anna = user("Анна");
        Account main = account(anna, "KZT", "100000.00");
        Account second = account(anna, "KZT", "0.00");
        Category food = expenseCategory("Food");

        transactionService.transfer(anna.getId(), new TransferRequest(main.getId(), second.getId(), money("20000.00"), null, null));
        savingsService.openDeposit(anna.getId(), new OpenDepositRequest("orda-accumulative", main.getId(), money("10000.00"), null));
        transactionService.withdraw(anna.getId(), new OperationRequest(main.getId(), money("1500.00"), food.getId(), "Обед"));

        MonthlyReportResponse report = reportService.monthly(anna.getId(), main.getId(), month);
        assertThat(report.expenses()).isEqualByComparingTo("1500.00");
        assertThat(report.income()).isEqualByComparingTo("0.00");
        assertThat(report.byCategory()).hasSize(1);

        // Для второго счёта входящий свой перевод тоже не доход.
        MonthlyReportResponse secondReport = reportService.monthly(anna.getId(), second.getId(), month);
        assertThat(secondReport.income()).isEqualByComparingTo("0.00");
        assertThat(secondReport.expenses()).isEqualByComparingTo("0.00");
    }

    @Test
    @DisplayName("Лимит бюджета: траты в категории растут, процент считается, переводы себе не учитываются")
    void budgetLimitTracksOnlyRealSpending() {
        User anna = user("Анна");
        Account main = account(anna, "KZT", "100000.00");
        Account second = account(anna, "KZT", "0.00");
        Category food = expenseCategory("Food");

        budgetService.save(anna.getId(), new BudgetUpdateRequest(month, List.of(new BudgetLimitRequest(food.getId(), money("10000.00")))));
        transactionService.withdraw(anna.getId(), new OperationRequest(main.getId(), money("2500.00"), food.getId(), "Магазин"));
        // Перевод себе с той же категорией не должен «тратить» бюджет.
        transactionService.transfer(anna.getId(), new TransferRequest(main.getId(), second.getId(), money("30000.00"), food.getId(), null));

        BudgetResponse row = budgetService.get(anna.getId(), month).stream()
                .filter(b -> b.categoryId().equals(food.getId())).findFirst().orElseThrow();
        assertThat(row.limit()).isEqualByComparingTo("10000.00");
        assertThat(row.spent()).isEqualByComparingTo("2500.00");
        assertThat(row.percent()).isEqualTo(25);
    }
}
