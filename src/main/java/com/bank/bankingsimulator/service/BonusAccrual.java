package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.BonusChoice;
import com.bank.bankingsimulator.entity.BonusEntry;
import com.bank.bankingsimulator.repository.BonusChoiceRepository;
import com.bank.bankingsimulator.repository.BonusEntryRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Бонусный счёт: каталог категорий кэшбэка и начисление за платежи. Бонусы — запись в bonus_entries,
 * баланс — сумма записей. Зависит только от репозиториев, поэтому его можно вызывать из TransactionService.
 */
@Component
public class BonusAccrual {

    public static final BigDecimal DEFAULT_RATE = new BigDecimal("1.0");

    public record Category(String id, String name, BigDecimal rate) {
    }

    public static final List<Category> CATALOG = List.of(
            new Category("cat-edu", "Образование и курсы", new BigDecimal("5.0")),
            new Category("cat-transport", "Транспорт и Avtobys", new BigDecimal("5.0")),
            new Category("cat-food", "Кафе и супермаркеты", new BigDecimal("3.0")),
            new Category("cat-tech", "Книги и IT-сервисы", new BigDecimal("7.0")));

    private final BonusEntryRepository entries;
    private final BonusChoiceRepository choices;
    private final UserRepository users;

    public BonusAccrual(BonusEntryRepository entries, BonusChoiceRepository choices, UserRepository users) {
        this.entries = entries;
        this.choices = choices;
        this.users = users;
    }

    public BigDecimal balance(Long userId) {
        return entries.balance(userId).setScale(2, RoundingMode.HALF_UP);
    }

    /** Какой категории каталога соответствует категория расходов банка; null — обычный платёж (базовый кэшбэк). */
    static String catalogIdFor(String expenseCategory) {
        if (expenseCategory == null) {
            return null;
        }
        String n = expenseCategory.toLowerCase(Locale.ROOT);
        if (n.contains("educ") || n.contains("образ") || n.contains("курс")) return "cat-edu";
        if (n.contains("transport") || n.contains("транспорт") || n.contains("такси")) return "cat-transport";
        if (n.contains("food") || n.contains("питани") || n.contains("продукт") || n.contains("кафе")) return "cat-food";
        if (n.contains("book") || n.contains("книг") || n.contains("software") || n.contains("подпис")) return "cat-tech";
        return null;
    }

    public BigDecimal rateFor(Long userId, String expenseCategory) {
        String id = catalogIdFor(expenseCategory);
        if (id == null) {
            return DEFAULT_RATE;
        }
        Set<String> selected = choices.findByUserId(userId).stream().map(BonusChoice::getCategoryCode).collect(Collectors.toSet());
        return selected.contains(id)
                ? CATALOG.stream().filter(c -> c.id().equals(id)).findFirst().map(Category::rate).orElse(DEFAULT_RATE)
                : DEFAULT_RATE;
    }

    /** Начисляет бонусы за платёж amount (в тенге) по категории; меньше 0,01 Б не начисляется. Возвращает начисленное. */
    @Transactional
    public BigDecimal onPayment(Long userId, BigDecimal amount, String expenseCategory, String reason) {
        BigDecimal bonus = amount.multiply(rateFor(userId, expenseCategory)).divide(BigDecimal.valueOf(100), 2, RoundingMode.DOWN);
        if (bonus.signum() <= 0) {
            return BigDecimal.ZERO.setScale(2);
        }
        add(userId, bonus, reason);
        return bonus;
    }

    @Transactional
    public void add(Long userId, BigDecimal amount, String reason) {
        BonusEntry e = new BonusEntry();
        e.setUser(users.getReferenceById(userId));
        e.setAmount(amount);
        e.setReason(reason.length() > 160 ? reason.substring(0, 160) : reason);
        entries.save(e);
    }
}
