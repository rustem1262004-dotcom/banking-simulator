package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.ProductDtos;
import com.bank.bankingsimulator.dto.TransactionResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.repository.AccountRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;

/**
 * Платежи за услуги. Комиссию поставщика считает сервер по своей таблице тарифов (фронтенд лишь показывает
 * предварительный расчёт): платёж и комиссия — две записи в одной транзакции, при нехватке денег откатываются обе.
 */
@Service
public class PaymentService {

    static final BigDecimal MAX_PAYMENT = new BigDecimal("2000000.00");
    public static final String PAYMENT_PREFIX = "Платёж: ";

    private record Tariff(BigDecimal percent, BigDecimal minimum) {
    }

    private static final Tariff FREE = new Tariff(BigDecimal.ZERO, BigDecimal.ZERO);
    private static final Tariff FINES = new Tariff(new BigDecimal("0.50"), new BigDecimal("100.00"));

    /** Поставщики страницы «Платежи»: id → тариф. Платные — железная дорога и штрафы ПДД (0,5 %, минимум 100 ₸). */
    private static final Map<String, Tariff> PROVIDERS = Map.ofEntries(
            Map.entry("activ", FREE), Map.entry("beeline", FREE), Map.entry("tele2", FREE), Map.entry("maek", FREE),
            Map.entry("alseco", FREE), Map.entry("qazaqgaz", FREE), Map.entry("avtobys", FREE), Map.entry("onay", FREE),
            Map.entry("ktzh", FINES), Map.entry("orda-uni", FREE), Map.entry("dorm", FREE), Map.entry("it-courses", FREE),
            Map.entry("kazakhtelecom", FREE), Map.entry("beeline-home", FREE), Map.entry("esalyq", FREE), Map.entry("pdd", FINES));

    private final TransactionService transactionService;
    private final AccountRepository accountRepository;

    public PaymentService(TransactionService transactionService, AccountRepository accountRepository) {
        this.transactionService = transactionService;
        this.accountRepository = accountRepository;
    }

    static BigDecimal fee(String providerId, BigDecimal amount) {
        Tariff tariff = PROVIDERS.get(providerId);
        if (tariff == null) {
            throw new IllegalArgumentException("Поставщик услуг не найден.");
        }
        if (tariff.percent().signum() == 0) {
            return BigDecimal.ZERO.setScale(2);
        }
        return amount.multiply(tariff.percent()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP).max(tariff.minimum());
    }

    @Transactional
    public ProductDtos.PaymentResult pay(Long userId, ProductDtos.PaymentRequest r) {
        BigDecimal amount = r.amount().setScale(2, RoundingMode.UNNECESSARY);
        if (amount.compareTo(MAX_PAYMENT) > 0) {
            throw new IllegalArgumentException("Максимальная сумма одного платежа — 2 000 000 ₸.");
        }
        BigDecimal fee = fee(r.providerId(), amount);
        Account account = accountRepository.findById(r.accountId()).filter(a -> a.getUser().getId().equals(userId))
                .orElseThrow(() -> new IllegalArgumentException("Счёт списания не найден."));
        if (!"KZT".equals(account.getCurrency())) {
            throw new IllegalArgumentException("Платежи за услуги оплачиваются со счёта в тенге.");
        }
        String name = r.providerName() == null || r.providerName().isBlank() ? r.providerId() : r.providerName().trim();
        String requisite = r.requisite().trim();
        TransactionResponse payment = transactionService.withdraw(userId,
                new OperationRequest(account.getId(), amount, r.expenseCategoryId(), PAYMENT_PREFIX + name + " · " + requisite, true));
        if (fee.signum() > 0) {
            transactionService.withdraw(userId, new OperationRequest(account.getId(), fee, r.expenseCategoryId(),
                    "Комиссия за платёж: " + name, false));
        }
        BigDecimal balance = accountRepository.findById(account.getId()).orElseThrow().getBalance();
        return new ProductDtos.PaymentResult(payment.id(), payment.uuid(), payment.createdAt(), name, requisite,
                account.getNumber(), payment.categoryName(), amount, fee, "COMPLETED", balance);
    }
}
