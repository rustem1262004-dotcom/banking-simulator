package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.Category;
import com.bank.bankingsimulator.entity.CategoryType;
import com.bank.bankingsimulator.entity.Role;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.BudgetLimitRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.CategoryRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicInteger;

/** Общая подготовка для интеграционных тестов на H2: чистая база и фабрики пользователей, счетов и карт. */
@SpringBootTest
abstract class BankingTestBase {

    private static final AtomicInteger SEQ = new AtomicInteger(1);

    @Autowired protected UserRepository userRepository;
    @Autowired protected AccountRepository accountRepository;
    @Autowired protected CardRepository cardRepository;
    @Autowired protected TransactionRepository transactionRepository;
    @Autowired protected BudgetLimitRepository budgetLimitRepository;
    @Autowired protected CategoryRepository categoryRepository;

    /** Вклады и копилки удаляются каскадом (ON DELETE CASCADE по user_id) вместе с пользователем. */
    @BeforeEach
    void cleanDatabase() {
        transactionRepository.deleteAll();
        budgetLimitRepository.deleteAll();
        cardRepository.deleteAll();
        accountRepository.deleteAll();
        userRepository.deleteAll();
    }

    protected User user(String name) {
        int n = SEQ.getAndIncrement();
        User user = new User();
        user.setEmail("user" + n + "-" + System.nanoTime() + "@test.local");
        user.setPasswordHash("not-a-real-hash");
        user.setFullName(name);
        user.setRole(Role.CUSTOMER);
        user.setPhone("+7700" + String.format("%07d", n));
        return userRepository.save(user);
    }

    /** Счёт с виртуальной картой (как при открытии через AccountService). */
    protected Account account(User owner, String currency, String balance) {
        Account account = new Account();
        account.setUser(owner);
        account.setName("Тест " + currency);
        account.setCurrency(currency);
        account.setNumber("ACC" + (10_000_000 + SEQ.getAndIncrement() * 7 + System.nanoTime() % 50_000_000));
        account.setBalance(new BigDecimal(balance));
        Account saved = accountRepository.save(account);
        Card card = new Card();
        card.setAccount(saved);
        card.setNumber(DemoIdentifiers.cardNumberFor(saved));
        cardRepository.save(card);
        return saved;
    }

    protected Card cardOf(Account account) {
        return cardRepository.findByAccountId(account.getId()).orElseThrow();
    }

    protected BigDecimal balance(Account account) {
        return accountRepository.findById(account.getId()).orElseThrow().getBalance();
    }

    protected Category expenseCategory(String name) {
        Category category = new Category();
        category.setName(name + "-" + System.nanoTime());
        category.setType(CategoryType.EXPENSE);
        return categoryRepository.save(category);
    }

    protected static BigDecimal money(String value) {
        return new BigDecimal(value);
    }
}
