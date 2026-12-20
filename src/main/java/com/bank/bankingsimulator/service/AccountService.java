package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AccountResponse;
import com.bank.bankingsimulator.dto.CreateAccountRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class AccountService {

    /** Название, под которым открывается накопительный счёт (см. SavingsController). */
    public static final String SAVINGS_NAME = "ORDA Savings";

    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final TransactionRepository transactionRepository;
    private final CardRepository cardRepository;
    private final InternationalCatalog catalog;

    public AccountService(AccountRepository accountRepository, UserRepository userRepository,
                          TransactionRepository transactionRepository, CardRepository cardRepository,
                          InternationalCatalog catalog) {
        this.catalog = catalog;
        this.accountRepository = accountRepository;
        this.userRepository = userRepository;
        this.transactionRepository = transactionRepository;
        this.cardRepository = cardRepository;
    }

    /** Общий баланс клиента в тенге: каждый счёт пересчитывается по текущему серверному курсу (живому или справочному). */
    @Transactional(readOnly = true)
    public com.bank.bankingsimulator.dto.AccountSummaryResponse summary(Long userId) {
        java.math.BigDecimal total = accountRepository.findByUserId(userId).stream()
                .map(a -> catalog.toKzt(a.getCurrency(), a.getBalance()))
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        return new com.bank.bankingsimulator.dto.AccountSummaryResponse(total, catalog.rate("USD"), catalog.rate("EUR"),
                catalog.ratesLive(), catalog.ratesSource());
    }

    @Transactional
    public AccountResponse create(Long userId, CreateAccountRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        BigDecimal initial = request.initialDeposit() == null ? BigDecimal.ZERO : request.initialDeposit();

        Account account = new Account();
        account.setUser(user);
        account.setName(request.name().trim());
        account.setCurrency(request.currency().trim().toUpperCase());
        account.setNumber(generateNumber());
        account.setBalance(initial);
        Account saved = accountRepository.save(account);

        // У каждого счёта есть виртуальная карта: по её номеру работает перевод «По номеру карты».
        Card card = new Card();
        card.setAccount(saved);
        card.setNumber(DemoIdentifiers.cardNumberFor(saved));
        card.setExpiry(DemoIdentifiers.expiryFrom(java.time.LocalDate.now()));
        cardRepository.save(card);

        if (initial.compareTo(BigDecimal.ZERO) > 0) {
            Transaction deposit = new Transaction();
            deposit.setToAccount(saved);
            deposit.setType(TransactionType.DEPOSIT);
            deposit.setAmount(initial);
            deposit.setStatus(TransactionStatus.COMPLETED);
            deposit.setDescription("Initial deposit");
            transactionRepository.save(deposit);
        }
        return toResponse(saved);
    }

    public List<AccountResponse> findByUser(Long userId) {
        return accountRepository.findByUserId(userId).stream().map(this::toResponse).toList();
    }

    private String generateNumber() {
        String number;
        do {
            number = "ACC" + ThreadLocalRandom.current().nextInt(10_000_000, 100_000_000);
        } while (accountRepository.findByNumber(number).isPresent());
        return number;
    }

    private AccountResponse toResponse(Account a) {
        Card card = cardRepository.findByAccountId(a.getId()).orElse(null);
        String number = card == null ? null : card.getNumber();
        return new AccountResponse(a.getId(), a.getNumber(), a.getName(), a.getCurrency(), a.getBalance(),
                a.isActive() ? "Active" : "Blocked",
                number == null ? null : number.substring(number.length() - 4),
                card == null ? null : card.getExpiry(),
                SAVINGS_NAME.equals(a.getName()) ? "SAVINGS" : "CURRENT");
    }
}
