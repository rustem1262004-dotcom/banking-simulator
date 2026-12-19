package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InternationalCountryResponse;
import com.bank.bankingsimulator.dto.InternationalQuoteResponse;
import com.bank.bankingsimulator.dto.InternationalTransferRequest;
import com.bank.bankingsimulator.dto.InternationalTransferResultResponse;
import com.bank.bankingsimulator.dto.RecentRecipientResponse;
import com.bank.bankingsimulator.dto.TransferCreateRequest;
import com.bank.bankingsimulator.dto.TransferQuoteResponse;
import com.bank.bankingsimulator.dto.TransferResultResponse;
import com.bank.bankingsimulator.dto.TransferTariffResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Card;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.TransferMethod;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CardRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Переводы всеми пятью способами. Каждый перевод — одна транзакция БД (@Transactional):
 * списание, зачисление, запись перевода и комиссии либо сохраняются вместе, либо не сохраняется ничего.
 * Деньги считаются только в BigDecimal с двумя знаками после запятой.
 */
@Service
public class TransferService {

    static final String NO_FUNDS = "Недостаточно средств на выбранном счёте";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2);

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final CardRepository cardRepository;
    private final CardService cardService;
    private final InternationalCatalog internationalCatalog;
    private final SecurityService securityService;

    /** Комиссия за перевод в другой банк, % от суммы (application.properties: fee.external.percent). */
    private final BigDecimal externalPercent;
    /** Минимальная комиссия за перевод в другой банк, ₸ (application.properties: fee.external.min). */
    private final BigDecimal externalMinimum;

    public TransferService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                           UserRepository userRepository, CardRepository cardRepository, CardService cardService,
                           InternationalCatalog internationalCatalog, SecurityService securityService,
                           @Value("${fee.external.percent:0.5}") BigDecimal externalPercent,
                           @Value("${fee.external.min:100}") BigDecimal externalMinimum) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
        this.cardRepository = cardRepository;
        this.cardService = cardService;
        this.internationalCatalog = internationalCatalog;
        this.securityService = securityService;
        this.externalPercent = externalPercent;
        this.externalMinimum = externalMinimum;
    }

    // ---------- комиссия: единственное место расчёта ----------

    /**
     * Комиссия за перевод. В другой банк — процент от суммы, но не меньше минимума;
     * остальные способы бесплатны. Результат округляется до копеек (HALF_UP).
     */
    public BigDecimal calculateFee(TransferMethod method, BigDecimal amount) {
        if (method == TransferMethod.INTERNATIONAL) {
            throw new IllegalArgumentException("Комиссию международного перевода считает /api/transfers/international/quote");
        }
        if (method != TransferMethod.EXTERNAL || amount == null || amount.signum() <= 0) {
            return ZERO;
        }
        BigDecimal percentFee = amount.multiply(externalPercent).divide(HUNDRED, 2, RoundingMode.HALF_UP);
        return percentFee.max(externalMinimum).setScale(2, RoundingMode.HALF_UP);
    }

    public TransferQuoteResponse quote(TransferMethod method, BigDecimal amount) {
        BigDecimal sum = amount == null || amount.signum() < 0 ? ZERO : amount.setScale(2, RoundingMode.HALF_UP);
        BigDecimal fee = calculateFee(method, sum);
        return new TransferQuoteResponse(method.name(), sum, fee, sum.add(fee));
    }

    public List<TransferTariffResponse> tariffs() {
        return Arrays.stream(TransferMethod.values())
                .filter(m -> m != TransferMethod.INTERNATIONAL)
                .map(m -> m == TransferMethod.EXTERNAL
                        ? new TransferTariffResponse(m.name(), m.label(), externalPercent, externalMinimum)
                        : new TransferTariffResponse(m.name(), m.label(), BigDecimal.ZERO, BigDecimal.ZERO))
                .toList();
    }

    // ---------- перевод ----------

    @Transactional
    public TransferResultResponse transfer(Long userId, TransferCreateRequest request) {
        TransferMethod method = request.method();
        BigDecimal amount = request.amount().setScale(2, RoundingMode.HALF_UP);
        if (amount.signum() <= 0) {
            throw new IllegalArgumentException("Сумма перевода должна быть больше 0");
        }

        Account source = accountRepository.findById(request.fromAccountId())
                .orElseThrow(() -> new IllegalArgumentException("Счёт списания не найден"));
        checkOwner(source, userId);
        Recipient recipient = resolveRecipient(method, request, source, userId);

        // Счета блокируются в порядке id, чтобы встречные переводы не ждали друг друга вечно.
        Account from;
        Account to = null;
        if (recipient.account() == null) {
            from = lock(source.getId());
        } else {
            if (recipient.account().getId().equals(source.getId())) {
                throw new IllegalArgumentException("Нельзя перевести на тот же счёт");
            }
            Account first = lock(Math.min(source.getId(), recipient.account().getId()));
            Account second = lock(Math.max(source.getId(), recipient.account().getId()));
            from = first.getId().equals(source.getId()) ? first : second;
            to = from == first ? second : first;
        }

        if (!from.isActive()) {
            throw new IllegalArgumentException("Счёт списания заблокирован");
        }
        if (to != null) {
            if (!to.isActive()) {
                throw new IllegalArgumentException("Счёт получателя заблокирован");
            }
            if (!from.getCurrency().equals(to.getCurrency())) {
                throw new IllegalArgumentException("Счета должны быть в одной валюте");
            }
        }
        if (method == TransferMethod.EXTERNAL && !"KZT".equals(from.getCurrency())) {
            throw new IllegalArgumentException("Перевод в другой банк доступен только со счёта в тенге");
        }

        BigDecimal fee = calculateFee(method, amount);
        BigDecimal total = amount.add(fee);
        String denied = securityService.authorizeTransfer(userId, false, method == TransferMethod.OWN, total,
                request.otpCode(), null);
        if (denied != null) {
            throw new IllegalArgumentException(denied);
        }
        // Заморозка и дневной лимит проверяются на сервере; перевод между своими счетами в лимит не входит.
        boolean toAnotherPerson = to == null || !to.getUser().getId().equals(userId);
        cardService.assertCanSpend(from, total, toAnotherPerson);
        if (from.getBalance().compareTo(total) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }

        from.setBalance(from.getBalance().subtract(total));
        accountRepository.save(from);
        if (to != null) {
            to.setBalance(to.getBalance().add(amount));
            accountRepository.save(to);
        }

        TransactionType type = method == TransferMethod.EXTERNAL ? TransactionType.EXTERNAL_TRANSFER : TransactionType.TRANSFER;
        String description = request.description() == null || request.description().isBlank()
                ? recipient.defaultDescription() : request.description().trim();
        Transaction main = record(type, from, to, amount, method, recipient.counterparty(), description);
        if (fee.signum() > 0) {
            record(TransactionType.FEE, from, null, fee, method, null, "Комиссия: " + method.label().toLowerCase());
        }
        return new TransferResultResponse(main.getId(), main.getUuid(), method.name(), amount, fee, total,
                from.getCurrency(), recipient.name());
    }

    /** Получатель перевода: счёт в ORDA (null для другого банка), введённый реквизит и подписи. */
    private record Recipient(Account account, String counterparty, String name, String defaultDescription) {
    }

    private Recipient resolveRecipient(TransferMethod method, TransferCreateRequest request, Account source, Long userId) {
        String raw = request.recipient() == null ? "" : request.recipient().trim();
        switch (method) {
            case OWN -> {
                if (request.toAccountId() == null) {
                    throw new IllegalArgumentException("Выберите счёт зачисления");
                }
                Account target = accountRepository.findById(request.toAccountId())
                        .orElseThrow(() -> new IllegalArgumentException("Счёт зачисления не найден"));
                if (!target.getUser().getId().equals(userId)) {
                    throw new IllegalArgumentException("Между своими счетами можно переводить только на свой счёт");
                }
                return new Recipient(target, target.getNumber(), target.getName(), "Перевод между своими счетами");
            }
            case PHONE -> {
                String phone = DemoIdentifiers.normalizePhone(raw);
                if (phone == null) {
                    throw new IllegalArgumentException("Введите номер телефона в формате +7 7XX XXX XX XX");
                }
                User user = userRepository.findByPhone(phone)
                        .orElseThrow(() -> new IllegalArgumentException("Клиент ORDA с таким номером телефона не найден"));
                Account target = accountRepository.findByUserId(user.getId()).stream()
                        .filter(a -> a.isActive() && a.getCurrency().equals(source.getCurrency()))
                        .min(Comparator.comparing(Account::getId))
                        .orElseThrow(() -> new IllegalArgumentException(
                                "У получателя нет активного счёта в валюте " + source.getCurrency()));
                return new Recipient(target, phone, user.getFullName(), "Перевод по номеру телефона");
            }
            case CARD -> {
                String number = DemoIdentifiers.normalizeCard(raw);
                if (number == null) {
                    throw new IllegalArgumentException("Введите 16 цифр номера карты");
                }
                Card card = cardRepository.findByNumber(number)
                        .orElseThrow(() -> new IllegalArgumentException("Карта ORDA с таким номером не найдена"));
                return new Recipient(card.getAccount(), number, card.getAccount().getUser().getFullName(),
                        "Перевод по номеру карты");
            }
            case ACCOUNT -> {
                if (raw.isEmpty()) {
                    throw new IllegalArgumentException("Введите номер счёта получателя");
                }
                Account target = accountRepository.findByNumber(raw.toUpperCase())
                        .orElseThrow(() -> new IllegalArgumentException("Счёт получателя не найден"));
                return new Recipient(target, target.getNumber(), target.getUser().getFullName(), "Перевод по номеру счёта");
            }
            case EXTERNAL -> {
                String number = DemoIdentifiers.normalizeCard(raw);
                if (number == null) {
                    throw new IllegalArgumentException("Введите 16 цифр номера карты получателя");
                }
                if (cardRepository.findByNumber(number).isPresent()) {
                    throw new IllegalArgumentException("Это карта ORDA — выберите способ «По номеру карты»");
                }
                String masked = "•••• " + number.substring(12);
                return new Recipient(null, number, "Карта " + masked, "Перевод в другой банк на карту " + masked);
            }
            default -> throw new IllegalArgumentException("Неизвестный способ перевода");
        }
    }

    // ---------- недавние получатели ----------

    /** До 4 последних уникальных получателей из исходящих переводов клиента (свои счета не считаются). */
    @Transactional(readOnly = true)
    public List<RecentRecipientResponse> recentRecipients(Long userId) {
        List<Transaction> outgoing = transactionRepository.findOutgoingByUser(userId,
                List.of(TransactionType.TRANSFER, TransactionType.EXTERNAL_TRANSFER), TransactionStatus.EFFECTIVE,
                PageRequest.of(0, 100));
        Map<String, RecentRecipientResponse> unique = new LinkedHashMap<>();
        for (Transaction t : outgoing) {
            if (unique.size() == 4) {
                break;
            }
            if (t.getType() == TransactionType.EXTERNAL_TRANSFER) {
                String number = t.getCounterparty();
                if (number != null && number.length() >= 4) {
                    unique.putIfAbsent("ext:" + number, new RecentRecipientResponse(TransferMethod.EXTERNAL.name(),
                            number, "Карта •••• " + number.substring(number.length() - 4), "••"));
                }
                continue;
            }
            Account to = t.getToAccount();
            if (to == null || to.getUser().getId().equals(userId)) {
                continue;
            }
            // Старые переводы без способа считаются переводами по номеру счёта.
            TransferMethod method = t.getChannel() == null || t.getChannel() == TransferMethod.OWN
                    ? TransferMethod.ACCOUNT : t.getChannel();
            String value = t.getChannel() == null || t.getCounterparty() == null ? to.getNumber() : t.getCounterparty();
            String fullName = to.getUser().getFullName() == null ? to.getUser().getEmail() : to.getUser().getFullName();
            unique.putIfAbsent("user:" + to.getUser().getId(),
                    new RecentRecipientResponse(method.name(), value, shortName(fullName), initials(fullName)));
        }
        return new ArrayList<>(unique.values());
    }

    static String shortName(String fullName) {
        String[] parts = fullName.trim().split("\\s+");
        return parts.length > 1 ? parts[0] + " " + parts[1].charAt(0) + "." : parts[0];
    }

    static String initials(String fullName) {
        String[] parts = fullName.trim().split("\\s+");
        String first = parts[0].isEmpty() ? "?" : parts[0].substring(0, 1);
        String second = parts.length > 1 ? parts[1].substring(0, 1) : "";
        return (first + second).toUpperCase();
    }

    // ---------- вспомогательное ----------

    // ---------- международные переводы ----------

    public List<InternationalCountryResponse> internationalCountries() {
        return internationalCatalog.countries();
    }

    public InternationalQuoteResponse quoteInternational(String country, String rail, String currency, BigDecimal amount) {
        InternationalCatalog.Quote q = internationalCatalog.quote(country, rail, currency, amount);
        return new InternationalQuoteResponse(q.corridor().code(), q.rail(), q.currency(), q.amount(), q.fee(),
                q.total(), q.rate(), q.foreignAmount(), q.corridor().instant(), q.corridor().eta(),
                internationalCatalog.minAmount(), internationalCatalog.maxAmount());
    }

    /**
     * Перевод за границу одной транзакцией БД: блокировка счёта, проверки, списание суммы и комиссии,
     * запись перевода (со страной, курсом и суммой в валюте получателя) и отдельной строки FEE.
     * Мгновенные направления сразу COMPLETED, остальные PENDING до подтверждения (см. InternationalSettlementJob).
     */
    @Transactional
    public InternationalTransferResultResponse transferInternational(Long userId, InternationalTransferRequest request) {
        InternationalCatalog.Quote quote = internationalCatalog.quote(
                request.country(), request.rail(), request.currency(), request.amount());
        BigDecimal amount = quote.amount();
        if (amount.compareTo(internationalCatalog.minAmount()) < 0 || amount.compareTo(internationalCatalog.maxAmount()) > 0) {
            throw new IllegalArgumentException("Сумма международного перевода — от "
                    + internationalCatalog.minAmount().toPlainString() + " до " + internationalCatalog.maxAmount().toPlainString());
        }
        String name = request.recipientName().trim();
        if (!name.matches("[A-Za-z][A-Za-z .'-]{2,63}")) {
            throw new IllegalArgumentException("Имя получателя — латиницей, не короче 3 символов");
        }
        String recipient = request.recipient().replaceAll("[\\s-]", "").toUpperCase();
        String bic = request.swiftBic() == null ? "" : request.swiftBic().trim().toUpperCase();
        if (InternationalCatalog.SWIFT.equals(quote.rail())) {
            if (!bic.matches("[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?")) {
                throw new IllegalArgumentException("Неверный SWIFT/BIC: 8 или 11 символов (например, TCZBTR2A)");
            }
            if (!recipient.matches("[A-Z0-9]{8,34}")) {
                throw new IllegalArgumentException("Укажите счёт или IBAN получателя (8–34 символа)");
            }
        } else {
            bic = null;
            if (!recipient.matches("\\d{16}")) {
                throw new IllegalArgumentException("Для Visa Direct укажите 16 цифр номера карты получателя");
            }
        }

        Account source = accountRepository.findById(request.fromAccountId())
                .orElseThrow(() -> new IllegalArgumentException("Счёт списания не найден"));
        checkOwner(source, userId);
        Account from = lock(source.getId());
        if (!from.isActive()) {
            throw new IllegalArgumentException("Счёт списания заблокирован");
        }
        if (!"KZT".equals(from.getCurrency())) {
            throw new IllegalArgumentException("Международный перевод доступен только со счёта в тенге");
        }
        String denied = securityService.authorizeTransfer(userId, true, false, quote.total(), request.otpCode(), null);
        if (denied != null) {
            throw new IllegalArgumentException(denied);
        }
        cardService.assertCanSpend(from, quote.total(), true);
        if (from.getBalance().compareTo(quote.total()) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }
        from.setBalance(from.getBalance().subtract(quote.total()));
        accountRepository.save(from);

        String masked = recipient.length() > 4 ? "•••• " + recipient.substring(recipient.length() - 4) : recipient;
        TransactionStatus status = quote.corridor().instant() ? TransactionStatus.COMPLETED : TransactionStatus.PENDING;
        Transaction main = new Transaction();
        main.setType(TransactionType.INTERNATIONAL_TRANSFER);
        main.setFromAccount(from);
        main.setAmount(amount);
        main.setStatus(status);
        main.setChannel(TransferMethod.INTERNATIONAL);
        main.setCounterparty(name);
        main.setDescription(request.description() == null || request.description().isBlank()
                ? "Международный перевод: " + quote.corridor().nameRu() + ", " + quote.rail() + ", " + masked
                : request.description().trim());
        main.setFee(quote.fee());
        main.setCountry(quote.corridor().code());
        main.setForeignCurrency(quote.currency());
        main.setForeignAmount(quote.foreignAmount());
        main.setFxRate(quote.rate());
        main.setRail(quote.rail());
        main.setSwiftBic(bic);
        main = transactionRepository.save(main);
        record(TransactionType.FEE, from, null, quote.fee(), TransferMethod.INTERNATIONAL, null,
                "Комиссия: международный перевод");
        return new InternationalTransferResultResponse(main.getId(), main.getUuid(), status.name(), amount, quote.fee(),
                quote.total(), from.getCurrency(), quote.corridor().code(), quote.currency(), quote.foreignAmount(),
                quote.rate(), quote.rail(), name, quote.corridor().eta());
    }

    /** Подтверждает международные переводы, ожидающие дольше срока (вызывается планировщиком). */
    @Transactional
    public int settleInternationalDue(java.time.LocalDateTime createdBefore) {
        List<Transaction> due = transactionRepository.findByTypeAndStatusAndCreatedAtBefore(
                TransactionType.INTERNATIONAL_TRANSFER, TransactionStatus.PENDING, createdBefore);
        for (Transaction t : due) {
            t.setStatus(TransactionStatus.COMPLETED);
        }
        transactionRepository.saveAll(due);
        return due.size();
    }

    private Account lock(Long id) {
        return accountRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Счёт не найден"));
    }

    private void checkOwner(Account account, Long userId) {
        if (!account.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Этот счёт вам не принадлежит");
        }
    }

    private Transaction record(TransactionType type, Account from, Account to, BigDecimal amount,
                               TransferMethod method, String counterparty, String description) {
        Transaction t = new Transaction();
        t.setType(type);
        t.setFromAccount(from);
        t.setToAccount(to);
        t.setAmount(amount);
        t.setStatus(TransactionStatus.COMPLETED);
        t.setChannel(method);
        t.setCounterparty(counterparty);
        t.setDescription(description);
        return transactionRepository.save(t);
    }
}
