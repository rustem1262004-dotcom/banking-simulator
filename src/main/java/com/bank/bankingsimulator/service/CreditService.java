package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Credit;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CreditRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

/**
 * Кредиты (учебные): ставка и лимиты берутся из серверного каталога, а не от браузера; платёж — аннуитет
 * (BigDecimal). Выдача и платежи — деньги на счёте клиента в одной транзакции с записью кредита.
 * Формула аннуитета: P · r / (1 − (1 + r)^−n), где r — ставка за месяц.
 */
@Service
public class CreditService {

    static final BigDecimal MIN_AMOUNT = new BigDecimal("10000.00");
    static final int MIN_MONTHS = 3;
    /** Суммарный остаток по всем действующим кредитам клиента не может превышать этот предел. */
    static final BigDecimal MAX_TOTAL_DEBT = new BigDecimal("50000000.00");

    private static ProductDtos.CreditProgram p(String id, String name, String rate, String max, int months) {
        return new ProductDtos.CreditProgram(id, name, new BigDecimal(rate), new BigDecimal(max), months);
    }

    private static final ProductDtos.CreditCatalog CATALOG = new ProductDtos.CreditCatalog(
            List.of(p("refinance-promo", "Акция на рефинансирование", "15.0", "9500000.00", 60),
                    p("cash-no-collateral", "Кредит без залога", "18.5", "5000000.00", 48),
                    p("consumer-loan", "Потребительский кредит", "17.9", "7000000.00", 60),
                    p("student-edu", "Учебный кредит ORDA", "11.5", "3000000.00", 36)),
            List.of(p("mortgage-std", "Ипотека стандартная", "14.5", "45000000.00", 240),
                    p("mortgage-72025", "Ипотека 7-20-25", "7.0", "25000000.00", 300),
                    p("mortgage-new", "Ипотека на строящееся жильё", "13.8", "35000000.00", 240),
                    p("orda-sale", "Orda Sale · Молодёжная", "9.5", "20000000.00", 180)),
            List.of(p("auto-digital", "Цифровой автокредит", "16.5", "18000000.00", 84),
                    p("auto-brk", "Льготный автокредит БРК", "4.0", "10000000.00", 84),
                    p("auto-126", "Автокредит 12,6%", "12.6", "15000000.00", 60)));

    private final CreditRepository creditRepository;
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final TransactionService transactionService;
    private final CategoryLookup categoryLookup;
    private final NotificationService notificationService;

    public CreditService(CreditRepository creditRepository, AccountRepository accountRepository, UserRepository userRepository,
                         TransactionService transactionService, CategoryLookup categoryLookup,
                         NotificationService notificationService) {
        this.creditRepository = creditRepository;
        this.accountRepository = accountRepository;
        this.userRepository = userRepository;
        this.transactionService = transactionService;
        this.categoryLookup = categoryLookup;
        this.notificationService = notificationService;
    }

    public ProductDtos.CreditCatalog programs() {
        return CATALOG;
    }

    private static ProductDtos.CreditProgram find(String id, String name) {
        return java.util.stream.Stream.of(CATALOG.cash(), CATALOG.mortgage(), CATALOG.auto()).flatMap(List::stream)
                .filter(x -> (id != null && x.id().equals(id)) || (id == null && name != null && x.name().equals(name)))
                .findFirst().orElseThrow(() -> new IllegalArgumentException("Кредитная программа не найдена."));
    }

    /** Аннуитетный платёж в месяц, округление вверх до копейки (банк не недополучает). */
    static BigDecimal annuity(BigDecimal principal, BigDecimal annualRatePercent, int months) {
        BigDecimal r = annualRatePercent.divide(BigDecimal.valueOf(1200), MathContext.DECIMAL64);
        if (r.signum() == 0) {
            return principal.divide(BigDecimal.valueOf(months), 2, RoundingMode.UP);
        }
        BigDecimal growth = BigDecimal.ONE.add(r).pow(months, MathContext.DECIMAL64);
        BigDecimal factor = BigDecimal.ONE.subtract(BigDecimal.ONE.divide(growth, MathContext.DECIMAL64));
        return principal.multiply(r).divide(factor, 2, RoundingMode.UP);
    }

    static BigDecimal monthlyInterest(BigDecimal remaining, BigDecimal annualRatePercent) {
        return remaining.multiply(annualRatePercent).divide(BigDecimal.valueOf(1200), 2, RoundingMode.HALF_UP);
    }

    @Transactional
    public ProductDtos.CreditResponse apply(Long userId, ProductDtos.CreditApplyRequest request) {
        ProductDtos.CreditProgram program = find(request.programId(), request.programName());
        BigDecimal amount = request.amount().setScale(2, RoundingMode.UNNECESSARY);
        int months = request.months();
        if (amount.compareTo(MIN_AMOUNT) < 0) {
            throw new IllegalArgumentException("Минимальная сумма кредита — 10 000 ₸.");
        }
        if (amount.compareTo(program.maxAmount()) > 0) {
            throw new IllegalArgumentException("Сумма превышает максимум по программе.");
        }
        if (months < MIN_MONTHS || months > program.maxMonths()) {
            throw new IllegalArgumentException("Срок по программе — от " + MIN_MONTHS + " до " + program.maxMonths() + " мес.");
        }
        Account account = accountRepository.findById(request.accountId()).filter(a -> a.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Выберите счёт зачисления."));
        if (!"KZT".equals(account.getCurrency())) {
            throw new IllegalArgumentException("Кредит выдаётся на счёт в тенге.");
        }
        BigDecimal currentDebt = creditRepository.findByUserIdAndStatus(userId, "ACTIVE").stream()
                .map(Credit::getRemainingDebt).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (currentDebt.add(amount).compareTo(MAX_TOTAL_DEBT) > 0) {
            throw new IllegalArgumentException("Общий долг по кредитам не может превышать 50 000 000 ₸.");
        }
        Credit credit = new Credit();
        credit.setUser(userRepository.getReferenceById(userId));
        credit.setProgramName(program.name());
        credit.setRate(program.rate());
        credit.setPrincipal(amount);
        credit.setRemainingDebt(amount);
        credit.setMonthlyPayment(annuity(amount, program.rate(), months));
        credit.setMonthsTotal(months);
        credit.setMonthsPaid(0);
        credit.setStatus("ACTIVE");
        credit.setNextPaymentDate(LocalDate.now().plusMonths(1));
        credit = creditRepository.save(credit);
        transactionService.deposit(userId, new OperationRequest(account.getId(), amount, null, "Выдача кредита: " + program.name()));
        return toResponse(credit);
    }

    /**
     * Платёж по кредиту: очередной аннуитетный платёж либо (full = true) полное погашение остатка с процентами
     * за текущий месяц. Из платежа сначала покрываются проценты, остальное уменьшает долг.
     */
    @Transactional
    public ProductDtos.CreditResponse pay(Long userId, Long creditId, Long accountId, boolean full) {
        Credit credit = creditRepository.findById(creditId).filter(c -> c.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Кредит не найден."));
        if (!"ACTIVE".equals(credit.getStatus())) {
            throw new IllegalArgumentException("Кредит уже погашен.");
        }
        BigDecimal interest = monthlyInterest(credit.getRemainingDebt(), credit.getRate());
        BigDecimal payoff = credit.getRemainingDebt().add(interest);
        BigDecimal payment = full ? payoff : credit.getMonthlyPayment().min(payoff);
        transactionService.withdraw(userId, new OperationRequest(accountId, payment, categoryLookup.expenseId("Credits"),
                (full ? "Полное погашение кредита: " : "Платёж по кредиту: ") + credit.getProgramName()));
        BigDecimal principalPart = payment.subtract(interest);
        BigDecimal remaining = credit.getRemainingDebt().subtract(principalPart).max(BigDecimal.ZERO);
        credit.setRemainingDebt(remaining);
        credit.setMonthsPaid(full ? credit.getMonthsTotal() : Math.min(credit.getMonthsTotal(), credit.getMonthsPaid() + 1));
        if (remaining.signum() == 0) {
            credit.setStatus("PAID");
            credit.setNextPaymentDate(null);
            notificationService.add(userId, "INFO", "Кредит погашен", "Кредит «" + credit.getProgramName() + "» полностью погашен.",
                    null, null, null, "/credits.html", null);
        } else {
            credit.setNextPaymentDate(credit.getNextPaymentDate().plusMonths(1));
        }
        return toResponse(creditRepository.save(credit));
    }

    @Transactional(readOnly = true)
    public List<ProductDtos.CreditResponse> list(Long userId) {
        return creditRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ProductDtos.CreditSummary summary(Long userId) {
        List<Credit> active = creditRepository.findByUserIdAndStatus(userId, "ACTIVE");
        if (active.isEmpty()) {
            return new ProductDtos.CreditSummary(false, "Учебный кредит", "На образование и развитие", BigDecimal.ZERO.setScale(2), null);
        }
        Credit latest = active.stream().max(Comparator.comparing(Credit::getCreatedAt).thenComparing(Credit::getId)).orElseThrow();
        BigDecimal debt = active.stream().map(Credit::getRemainingDebt).reduce(BigDecimal.ZERO, BigDecimal::add);
        LocalDate next = active.stream().map(Credit::getNextPaymentDate).min(Comparator.naturalOrder()).orElse(null);
        return new ProductDtos.CreditSummary(true, latest.getProgramName(), "Ставка " + latest.getRate().stripTrailingZeros().toPlainString() + "% годовых", debt, next);
    }

    private ProductDtos.CreditResponse toResponse(Credit c) {
        return new ProductDtos.CreditResponse(c.getId(), c.getProgramName(), c.getRate(), c.getPrincipal(), c.getRemainingDebt(),
                c.getMonthlyPayment(), c.getMonthsTotal(), c.getMonthsPaid(), c.getStatus(), c.getNextPaymentDate(), c.getCreatedAt());
    }
}
