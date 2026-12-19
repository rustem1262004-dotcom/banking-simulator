package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.BudgetLimitRequest;
import com.bank.bankingsimulator.dto.BudgetResponse;
import com.bank.bankingsimulator.dto.BudgetUpdateRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.BudgetLimit;
import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.CategoryType;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.BudgetLimitRepository;
import com.bank.bankingsimulator.repository.CategoryRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class BudgetService {

    private final CategoryRepository categoryRepository;
    private final BudgetLimitRepository budgetLimitRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;

    public BudgetService(CategoryRepository categoryRepository, BudgetLimitRepository budgetLimitRepository,
                         AccountRepository accountRepository, TransactionRepository transactionRepository,
                         UserRepository userRepository) {
        this.categoryRepository = categoryRepository;
        this.budgetLimitRepository = budgetLimitRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<BudgetResponse> get(Long userId, String month) {
        YearMonth period = parseMonth(month);
        LocalDateTime from = period.atDay(1).atStartOfDay();
        LocalDateTime to = period.plusMonths(1).atDay(1).atStartOfDay();

        List<Long> accountIds = accountRepository.findByUserId(userId).stream().map(Account::getId).toList();
        Map<Long, BudgetLimit> existing = new HashMap<>();
        for (BudgetLimit limit : budgetLimitRepository.findByUserIdAndMonth(userId, month)) {
            existing.put(limit.getCategory().getId(), limit);
        }

        return categoryRepository.findAll().stream()
                .filter(category -> category.getType() == CategoryType.EXPENSE)
                .map(category -> {
                    BigDecimal limit = existing.containsKey(category.getId())
                            ? existing.get(category.getId()).getLimitAmount() : BigDecimal.ZERO;
                    BigDecimal spent = spent(category.getId(), accountIds, from, to);
                    int percent = percent(spent, limit);
                    return new BudgetResponse(category.getId(), category.getName(), limit, spent, percent);
                }).toList();
    }

    @Transactional
    public List<BudgetResponse> save(Long userId, BudgetUpdateRequest request) {
        String month = request.month();
        parseMonth(month);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Map<Long, BudgetLimit> existing = new HashMap<>();
        for (BudgetLimit limit : budgetLimitRepository.findByUserIdAndMonth(userId, month)) {
            existing.put(limit.getCategory().getId(), limit);
        }

        if (request.limits() != null) {
            for (BudgetLimitRequest item : request.limits()) {
                Category category = categoryRepository.findById(item.categoryId())
                        .orElseThrow(() -> new IllegalArgumentException("Category not found"));
                if (category.getType() != CategoryType.EXPENSE) {
                    throw new IllegalArgumentException("Budget limits are only allowed for expense categories");
                }
                BudgetLimit limit = existing.get(category.getId());
                if (limit == null) {
                    limit = new BudgetLimit();
                    limit.setUser(user);
                    limit.setCategory(category);
                    limit.setMonth(month);
                }
                limit.setLimitAmount(item.limit());
                budgetLimitRepository.save(limit);
                existing.put(category.getId(), limit);
            }
        }
        return get(userId, month);
    }

    private BigDecimal spent(Long categoryId, List<Long> accountIds, LocalDateTime from, LocalDateTime to) {
        if (accountIds.isEmpty()) {
            return BigDecimal.ZERO;
        }
        // Р’ СЃРёРјСѓР»СЏС‚РѕСЂРµ СЂР°СЃС…РѕРґ РјРѕР¶РµС‚ Р±С‹С‚СЊ СЃРїРёСЃР°РЅРёРµРј (fromAccount) РёР»Рё РїРµСЂРµРІРѕРґРѕРј (toAccount).
        return transactionRepository.findForAccountsAndCategoryInPeriod(
                        accountIds, categoryId, TransactionStatus.COMPLETED, from, to).stream()
                .filter(t -> !TransactionAmounts.isOwnMovement(t))
                .map(Transaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private int percent(BigDecimal spent, BigDecimal limit) {
        if (limit.compareTo(BigDecimal.ZERO) == 0) {
            return 0;
        }
        return spent.multiply(BigDecimal.valueOf(100))
                .divide(limit, 0, RoundingMode.HALF_UP).intValue();
    }

    private YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Month must be in YYYY-MM format");
        }
    }
}
