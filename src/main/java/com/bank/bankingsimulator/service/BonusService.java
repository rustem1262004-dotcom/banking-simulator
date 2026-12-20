package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.BonusChoice;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.BonusChoiceRepository;
import com.bank.bankingsimulator.repository.BonusEntryRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Бонусы ORDA: сводка, выбор категорий повышенного кэшбэка, обмен бонусов на деньги 1:1. */
@Service
public class BonusService {

    private static final BigDecimal MIN_REDEEM = new BigDecimal("1.00");
    private static final List<ProductDtos.BonusOffer> OFFERS = List.of(
            new ProductDtos.BonusOffer("off-refinance", "Рефинансирование", "Сниженная ставка по рефинансированию",
                    "Учебная программа ORDA Bank для замены действующего кредита на более выгодных условиях.",
                    "9500000.00", "15–23%", "5 лет", "ГЭСВ: 25,6–35,6%"),
            new ProductDtos.BonusOffer("off-partner", "Кэшбэк партнёров", "Повышенные бонусы 10% на учебники и курсы",
                    "Оплачивайте образовательные платформы и учебную литературу виртуальной картой ORDA VISA.",
                    "50000.00", "10% бонусов", "До 31 янв.", "Начисление мгновенно"));

    private final BonusAccrual accrual;
    private final BonusChoiceRepository choices;
    private final BonusEntryRepository entries;
    private final AccountRepository accounts;
    private final UserRepository users;
    private final TransactionService transactionService;

    public BonusService(BonusAccrual accrual, BonusChoiceRepository choices, BonusEntryRepository entries,
                        AccountRepository accounts, UserRepository users, TransactionService transactionService) {
        this.accrual = accrual;
        this.choices = choices;
        this.entries = entries;
        this.accounts = accounts;
        this.users = users;
        this.transactionService = transactionService;
    }

    @Transactional(readOnly = true)
    public ProductDtos.BonusSummary summary(Long userId) {
        Set<String> selected = choices.findByUserId(userId).stream().map(BonusChoice::getCategoryCode).collect(Collectors.toSet());
        var categories = BonusAccrual.CATALOG.stream()
                .map(c -> new ProductDtos.BonusCategory(c.id(), c.name(), c.rate(), selected.contains(c.id()))).toList();
        BigDecimal earned = entries.earnedSince(userId, LocalDate.now().withDayOfMonth(1).atStartOfDay());
        return new ProductDtos.BonusSummary(accrual.balance(userId), earned, BonusAccrual.DEFAULT_RATE, categories, OFFERS);
    }

    @Transactional
    public ProductDtos.BonusSummary toggle(Long userId, String categoryId) {
        if (BonusAccrual.CATALOG.stream().noneMatch(c -> c.id().equals(categoryId))) {
            throw new IllegalArgumentException("Категория не найдена.");
        }
        var existing = choices.findByUserIdAndCategoryCode(userId, categoryId);
        if (existing.isPresent()) {
            choices.delete(existing.get());
        } else {
            BonusChoice choice = new BonusChoice();
            choice.setUser(users.getReferenceById(userId));
            choice.setCategoryCode(categoryId);
            choices.save(choice);
        }
        choices.flush();
        return summary(userId);
    }

    /** Обмен всех бонусов на тенге 1:1 одной транзакцией: зачисление на счёт и списание бонусов. */
    @Transactional
    public ProductDtos.BonusRedeemResult redeem(Long userId, Long accountId) {
        Account account = accounts.findById(accountId).filter(a -> a.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Счёт не найден."));
        if (!"KZT".equals(account.getCurrency())) {
            throw new IllegalArgumentException("Бонусы зачисляются только на счёт в тенге.");
        }
        BigDecimal balance = accrual.balance(userId);
        if (balance.compareTo(MIN_REDEEM) < 0) {
            throw new IllegalArgumentException("Нет доступных бонусов для перевода (минимум 1 Б).");
        }
        transactionService.deposit(userId, new OperationRequest(accountId, balance, null, "Конвертация бонусов ORDA"));
        accrual.add(userId, balance.negate(), "Обмен бонусов на деньги");
        return new ProductDtos.BonusRedeemResult(balance, account.getNumber());
    }
}
