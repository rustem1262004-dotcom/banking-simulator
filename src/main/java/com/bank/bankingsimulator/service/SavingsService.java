package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.CreateGoalRequest;
import com.bank.bankingsimulator.dto.DepositProductResponse;
import com.bank.bankingsimulator.dto.DepositResponse;
import com.bank.bankingsimulator.dto.OpenDepositRequest;
import com.bank.bankingsimulator.dto.SavingsGoalResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Deposit;
import com.bank.bankingsimulator.entity.SavingsGoal;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.DepositRepository;
import com.bank.bankingsimulator.repository.SavingsGoalRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Вклады и копилки. Каждое движение денег между счётом и накоплением — одна транзакция БД:
 * списание/зачисление на счёте, изменение остатка вклада (копилки) и запись в историю
 * фиксируются вместе или откатываются вместе. Деньги везде BigDecimal (DECIMAL(19,2)).
 */
@Service
public class SavingsService {

    private static final String NO_FUNDS = "Недостаточно средств на выбранном счёте";

    private record Product(String id, String name, String description, BigDecimal rate, BigDecimal min,
                           int defaultMonths, boolean flexible) {
    }

    private static final List<Product> PRODUCTS = List.of(
            new Product("orda-accumulative", "ORDA Накопительный",
                    "Свободное пополнение и снятие в любой момент без потери процентов",
                    new BigDecimal("13.50"), new BigDecimal("1000.00"), 12, true),
            new Product("orda-term", "ORDA Срочный",
                    "Максимальная доходность с фиксированной ставкой на выбранный срок",
                    new BigDecimal("15.20"), new BigDecimal("50000.00"), 12, false),
            new Product("orda-education", "ORDA Образовательный",
                    "Целевой вклад для оплаты обучения с повышенной ставкой для студентов",
                    new BigDecimal("16.00"), new BigDecimal("25000.00"), 12, false));

    private final DepositRepository depositRepository;
    private final SavingsGoalRepository goalRepository;
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final TransactionRepository transactionRepository;
    private final CardService cardService;

    public SavingsService(DepositRepository depositRepository, SavingsGoalRepository goalRepository,
                          AccountRepository accountRepository, UserRepository userRepository,
                          TransactionRepository transactionRepository, CardService cardService) {
        this.depositRepository = depositRepository;
        this.goalRepository = goalRepository;
        this.accountRepository = accountRepository;
        this.userRepository = userRepository;
        this.transactionRepository = transactionRepository;
        this.cardService = cardService;
    }

    // ---------- вклады ----------

    public List<DepositProductResponse> products() {
        return PRODUCTS.stream()
                .map(p -> new DepositProductResponse(p.id(), p.name(), p.description(), p.rate(), p.min(),
                        p.defaultMonths(), p.flexible()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DepositResponse> deposits(Long userId) {
        return depositRepository.findByUserIdOrderByOpenedAtDescIdDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public DepositResponse openDeposit(Long userId, OpenDepositRequest request) {
        Product product = PRODUCTS.stream().filter(p -> p.id().equals(request.productId())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Продукт не найден"));
        BigDecimal amount = request.amount().setScale(2, RoundingMode.HALF_UP);
        if (amount.compareTo(product.min()) < 0) {
            throw new IllegalArgumentException("Минимальный взнос — " + product.min().toPlainString());
        }
        Integer term = null;
        if (!product.flexible()) {
            term = request.termMonths() == null ? product.defaultMonths() : request.termMonths();
            if (term < 3 || term > 60) {
                throw new IllegalArgumentException("Срок вклада — от 3 до 60 месяцев");
            }
        }
        User user = userRepository.findById(userId).orElseThrow(() -> new IllegalArgumentException("User not found"));

        Deposit deposit = new Deposit();
        deposit.setUser(user);
        deposit.setProductId(product.id());
        deposit.setName(product.name());
        deposit.setNumber(uniqueNumber("SAV", depositRepository::existsByNumber));
        deposit.setAnnualRate(product.rate());
        deposit.setTermMonths(term);
        deposit.setFlexible(product.flexible());
        deposit.setBalance(BigDecimal.ZERO.setScale(2));
        Deposit saved = depositRepository.save(deposit);

        moveFromAccount(userId, request.sourceAccountId(), amount, "Открытие вклада «" + product.name() + "»");
        saved.setBalance(amount);
        return toResponse(depositRepository.save(saved));
    }

    @Transactional
    public DepositResponse topUpDeposit(Long userId, Long depositId, Long accountId, BigDecimal amount) {
        Deposit deposit = lockDeposit(userId, depositId);
        BigDecimal sum = amount.setScale(2, RoundingMode.HALF_UP);
        moveFromAccount(userId, accountId, sum, "Пополнение вклада «" + deposit.getName() + "»");
        deposit.setBalance(deposit.getBalance().add(sum));
        return toResponse(depositRepository.save(deposit));
    }

    @Transactional
    public DepositResponse withdrawFromDeposit(Long userId, Long depositId, Long accountId, BigDecimal amount) {
        Deposit deposit = lockDeposit(userId, depositId);
        BigDecimal sum = amount.setScale(2, RoundingMode.HALF_UP);
        if (!canWithdraw(deposit)) {
            throw new IllegalArgumentException("Срочный вклад можно забрать только по окончании срока");
        }
        if (deposit.getBalance().compareTo(sum) < 0) {
            throw new IllegalArgumentException("Недостаточно средств на вкладе");
        }
        deposit.setBalance(deposit.getBalance().subtract(sum));
        moveToAccount(userId, accountId, sum, "Вывод со вклада «" + deposit.getName() + "»");
        return toResponse(depositRepository.save(deposit));
    }

    // ---------- копилки ----------

    @Transactional(readOnly = true)
    public List<SavingsGoalResponse> goals(Long userId) {
        return goalRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public SavingsGoalResponse createGoal(Long userId, CreateGoalRequest request) {
        User user = userRepository.findById(userId).orElseThrow(() -> new IllegalArgumentException("User not found"));
        SavingsGoal goal = new SavingsGoal();
        goal.setUser(user);
        goal.setTitle(request.title().trim());
        goal.setCategory(request.category() == null || request.category().isBlank() ? "Другое" : request.category().trim());
        goal.setNumber(uniqueNumber("GOAL", goalRepository::existsByNumber));
        goal.setTargetAmount(request.targetAmount().setScale(2, RoundingMode.HALF_UP));
        goal.setSavedAmount(BigDecimal.ZERO.setScale(2));
        return toResponse(goalRepository.save(goal));
    }

    @Transactional
    public SavingsGoalResponse topUpGoal(Long userId, Long goalId, Long accountId, BigDecimal amount) {
        SavingsGoal goal = lockGoal(userId, goalId);
        BigDecimal sum = amount.setScale(2, RoundingMode.HALF_UP);
        moveFromAccount(userId, accountId, sum, "Пополнение копилки «" + goal.getTitle() + "»");
        goal.setSavedAmount(goal.getSavedAmount().add(sum));
        return toResponse(goalRepository.save(goal));
    }

    @Transactional
    public SavingsGoalResponse withdrawFromGoal(Long userId, Long goalId, Long accountId, BigDecimal amount) {
        SavingsGoal goal = lockGoal(userId, goalId);
        BigDecimal sum = amount.setScale(2, RoundingMode.HALF_UP);
        if (goal.getSavedAmount().compareTo(sum) < 0) {
            throw new IllegalArgumentException("Недостаточно средств в копилке");
        }
        goal.setSavedAmount(goal.getSavedAmount().subtract(sum));
        moveToAccount(userId, accountId, sum, "Вывод из копилки «" + goal.getTitle() + "»");
        return toResponse(goalRepository.save(goal));
    }

    // ---------- движение денег ----------

    /** Списание со счёта клиента в накопления (остаток накопления меняет вызывающий метод). */
    private void moveFromAccount(Long userId, Long accountId, BigDecimal amount, String description) {
        Account account = lockOwnedKzt(userId, accountId);
        cardService.assertCanSpend(account, amount, false);
        if (account.getBalance().compareTo(amount) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }
        account.setBalance(account.getBalance().subtract(amount));
        accountRepository.save(account);
        record(account, null, amount, description);
    }

    private void moveToAccount(Long userId, Long accountId, BigDecimal amount, String description) {
        Account account = lockOwnedKzt(userId, accountId);
        account.setBalance(account.getBalance().add(amount));
        accountRepository.save(account);
        record(null, account, amount, description);
    }

    private Account lockOwnedKzt(Long userId, Long accountId) {
        Account account = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Счёт не найден"));
        if (!account.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Этот счёт вам не принадлежит");
        }
        if (!account.isActive()) {
            throw new IllegalArgumentException("Счёт заблокирован");
        }
        if (!"KZT".equals(account.getCurrency())) {
            throw new IllegalArgumentException("Накопления доступны только со счёта в тенге");
        }
        return account;
    }

    private void record(Account from, Account to, BigDecimal amount, String description) {
        Transaction t = new Transaction();
        t.setType(TransactionType.SAVINGS);
        t.setFromAccount(from);
        t.setToAccount(to);
        t.setAmount(amount);
        t.setStatus(TransactionStatus.COMPLETED);
        t.setDescription(description);
        transactionRepository.save(t);
    }

    private Deposit lockDeposit(Long userId, Long id) {
        Deposit deposit = depositRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Вклад не найден"));
        if (!deposit.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Этот вклад вам не принадлежит");
        }
        return deposit;
    }

    private SavingsGoal lockGoal(Long userId, Long id) {
        SavingsGoal goal = goalRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Копилка не найдена"));
        if (!goal.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Эта копилка вам не принадлежит");
        }
        return goal;
    }

    private boolean canWithdraw(Deposit d) {
        return d.isFlexible() || d.getTermMonths() == null
                || !LocalDateTime.now().isBefore(d.getOpenedAt().plusMonths(d.getTermMonths()));
    }

    private String uniqueNumber(String prefix, java.util.function.Predicate<String> exists) {
        String number;
        do {
            number = prefix + ThreadLocalRandom.current().nextInt(10_000_000, 100_000_000);
        } while (exists.test(number));
        return number;
    }

    private DepositResponse toResponse(Deposit d) {
        // Начисленные проценты считаются на лету (простые проценты по дням), в остаток не капитализируются.
        long days = Math.max(0, Duration.between(d.getOpenedAt(), LocalDateTime.now()).toDays());
        BigDecimal interest = d.getBalance().multiply(d.getAnnualRate()).multiply(BigDecimal.valueOf(days))
                .divide(BigDecimal.valueOf(36500), 2, RoundingMode.HALF_UP);
        return new DepositResponse(d.getId(), d.getProductId(), d.getName(), d.getNumber(), d.getBalance(), interest,
                d.getAnnualRate(), d.getTermMonths(), d.getOpenedAt(), canWithdraw(d), "ACTIVE");
    }

    private SavingsGoalResponse toResponse(SavingsGoal g) {
        return new SavingsGoalResponse(g.getId(), g.getTitle(), g.getCategory(), g.getNumber(),
                g.getTargetAmount(), g.getSavedAmount(), g.getCreatedAt());
    }
}
