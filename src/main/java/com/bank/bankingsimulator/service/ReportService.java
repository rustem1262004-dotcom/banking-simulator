package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CategoryAmountResponse;
import com.bank.bankingsimulator.dto.MonthlyReportResponse;
import com.bank.bankingsimulator.dto.ReportTransactionResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReportService {

    private static final String UNCATEGORIZED = "Uncategorized";

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public ReportService(AccountRepository accountRepository, TransactionRepository transactionRepository) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public MonthlyReportResponse monthly(Long userId, Long accountId, String month) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found"));
        checkOwner(account, userId);

        YearMonth period = parseMonth(month);
        LocalDateTime from = period.atDay(1).atStartOfDay();
        LocalDateTime to = period.plusMonths(1).atDay(1).atStartOfDay();
        List<Transaction> transactions = transactionRepository.findForAccountInPeriod(
                accountId, TransactionStatus.EFFECTIVE, from, to);

        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expenses = BigDecimal.ZERO;
        Map<String, BigDecimal> categories = new LinkedHashMap<>();
        List<ReportTransactionResponse> operations = new ArrayList<>();

        for (Transaction transaction : transactions) {
            BigDecimal amount = TransactionAmounts.signed(transaction, accountId);
            String categoryName = transaction.getCategory() == null ? null : transaction.getCategory().getName();
            if (TransactionAmounts.isOwnMovement(transaction)) {
                // Переводы между своими счетами и накопления — не доход и не расход.
            } else if (amount.signum() >= 0) {
                income = income.add(amount);
            } else {
                expenses = expenses.add(amount.abs());
                String name = categoryName == null ? UNCATEGORIZED : categoryName;
                categories.merge(name, amount.abs(), BigDecimal::add);
            }
            operations.add(new ReportTransactionResponse(transaction.getId(), transaction.getCreatedAt(),
                    transaction.getDescription(), categoryName, transaction.getType().name(), amount));
        }

        List<CategoryAmountResponse> byCategory = categories.entrySet().stream()
                .map(entry -> new CategoryAmountResponse(entry.getKey(), entry.getValue()))
                .sorted(Comparator.comparing(CategoryAmountResponse::amount).reversed()
                        .thenComparing(CategoryAmountResponse::category))
                .toList();
        BigDecimal net = income.subtract(expenses);
        return new MonthlyReportResponse(income, expenses, net, byCategory, operations);
    }

    private void checkOwner(Account account, Long userId) {
        if (!account.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("This account does not belong to you");
        }
    }

    private YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Month must be in YYYY-MM format");
        }
    }
}
