package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AdminAccountResponse;
import com.bank.bankingsimulator.dto.AdminSummaryResponse;
import com.bank.bankingsimulator.dto.AdminTransactionResponse;
import com.bank.bankingsimulator.dto.AdminUserResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Comparator;
import java.util.List;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final com.bank.bankingsimulator.repository.CardRepository cardRepository;
    private final com.bank.bankingsimulator.repository.SecurityEventRepository eventRepository;
    private final com.bank.bankingsimulator.repository.SupportTicketRepository ticketRepository;
    private final InternationalCatalog catalog;
    private final SecurityService securityService;

    public AdminService(UserRepository userRepository, AccountRepository accountRepository,
                        TransactionRepository transactionRepository,
                        com.bank.bankingsimulator.repository.CardRepository cardRepository,
                        com.bank.bankingsimulator.repository.SecurityEventRepository eventRepository,
                        com.bank.bankingsimulator.repository.SupportTicketRepository ticketRepository,
                        InternationalCatalog catalog, SecurityService securityService) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.cardRepository = cardRepository;
        this.eventRepository = eventRepository;
        this.ticketRepository = ticketRepository;
        this.catalog = catalog;
        this.securityService = securityService;
    }

    // ---------- панель администратора ----------

    @Transactional(readOnly = true)
    public com.bank.bankingsimulator.dto.AdminDashboardResponse dashboard() {
        var cards = cardRepository.findAll();
        java.math.BigDecimal liquidity = accountRepository.findAll().stream()
                .map(a -> catalog.toKzt(a.getCurrency(), a.getBalance()))
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        var effective = transactionRepository.findAll().stream()
                .filter(t -> com.bank.bankingsimulator.entity.TransactionStatus.EFFECTIVE.contains(t.getStatus()))
                .toList();
        java.math.BigDecimal volume = effective.stream()
                .map(t -> catalog.toKzt(resolveCurrency(t), t.getAmount()))
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        var now = java.time.LocalDateTime.now();
        var locked = userRepository.findByLockedUntilAfter(now);
        var stats = new com.bank.bankingsimulator.dto.AdminDashboardResponse.Stats(
                liquidity, volume, effective.size(),
                userRepository.findAll().stream().filter(u -> u.getRole() != com.bank.bankingsimulator.entity.Role.ADMIN).count(),
                accountRepository.count(), cards.size(),
                cards.stream().filter(c -> c.getStatus() != com.bank.bankingsimulator.entity.CardStatus.ACTIVE).count(),
                eventRepository.countByLevelAndCreatedAtAfter("WARN", now.minusDays(30)), locked.size(),
                ticketRepository.countByStatus("OPEN"));
        var ops = transactionRepository.findTop50ByOrderByCreatedAtDesc().stream().limit(15)
                .map(t -> new com.bank.bankingsimulator.dto.AdminDashboardResponse.Op(t.getId(), t.getUuid(),
                        t.getCreatedAt(), t.getType().name(), t.getStatus().name(), formatAccounts(t), t.getAmount(),
                        resolveCurrency(t), t.getDescription()))
                .toList();
        var lockedIds = locked.stream().map(User::getId).collect(java.util.stream.Collectors.toSet());
        var clients = userRepository.findAll().stream().sorted(Comparator.comparing(User::getId))
                .map(u -> new com.bank.bankingsimulator.dto.AdminDashboardResponse.Client(u.getId(), u.getFullName(),
                        u.getEmail(), u.getPhone(), u.getRole().name(), u.isActive(), lockedIds.contains(u.getId()),
                        accountRepository.countByUserId(u.getId())))
                .toList();
        var cardRows = cards.stream().sorted(Comparator.comparing(com.bank.bankingsimulator.entity.Card::getId))
                .map(c -> new com.bank.bankingsimulator.dto.AdminDashboardResponse.Card(c.getId(),
                        c.getNumber().substring(Math.max(0, c.getNumber().length() - 4)),
                        c.getAccount().getUser().getFullName(), c.getAccount().getNumber(), c.getAccount().getCurrency(),
                        c.getAccount().getBalance(), c.getStatus().name(), c.getDailyLimit()))
                .toList();
        return new com.bank.bankingsimulator.dto.AdminDashboardResponse(stats, ops, clients, cardRows, flow(effective));
    }

    /**
     * Поток денег через банк за последние 6 месяцев (включая текущий). Поступления — DEPOSIT; списания — WITHDRAWAL,
     * EXTERNAL_TRANSFER, INTERNATIONAL_TRANSFER и FEE. Переводы внутри банка, накопления и инвестиции деньги из банка
     * не выводят и в график не попадают. Суммы пересчитываются в тенге по серверному курсу.
     */
    java.util.List<com.bank.bankingsimulator.dto.AdminDashboardResponse.FlowPoint> flow(
            java.util.List<com.bank.bankingsimulator.entity.Transaction> effective) {
        java.time.YearMonth current = java.time.YearMonth.now();
        java.util.Map<java.time.YearMonth, java.math.BigDecimal[]> sums = new java.util.LinkedHashMap<>();
        for (int i = 5; i >= 0; i--) {
            sums.put(current.minusMonths(i), new java.math.BigDecimal[]{java.math.BigDecimal.ZERO, java.math.BigDecimal.ZERO});
        }
        for (var t : effective) {
            var sum = sums.get(java.time.YearMonth.from(t.getCreatedAt()));
            if (sum == null) {
                continue;
            }
            java.math.BigDecimal kzt = catalog.toKzt(resolveCurrency(t), t.getAmount());
            switch (t.getType()) {
                case DEPOSIT -> sum[0] = sum[0].add(kzt);
                case WITHDRAWAL, EXTERNAL_TRANSFER, INTERNATIONAL_TRANSFER, FEE -> sum[1] = sum[1].add(kzt);
                default -> { }
            }
        }
        return sums.entrySet().stream()
                .map(e -> new com.bank.bankingsimulator.dto.AdminDashboardResponse.FlowPoint(e.getKey().toString(), e.getValue()[0], e.getValue()[1]))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<com.bank.bankingsimulator.dto.AdminDashboardResponse.SecurityRow> securityEvents() {
        return eventRepository.findTop100ByOrderByCreatedAtDescIdDesc().stream()
                .map(e -> new com.bank.bankingsimulator.dto.AdminDashboardResponse.SecurityRow(e.getId(), e.getCreatedAt(),
                        e.getUser().getEmail(), e.getType(), e.getTitle(), e.getDetails(), e.getLevel()))
                .toList();
    }

    @Transactional
    public void setCardBlocked(Long cardId, boolean blocked) {
        var card = cardRepository.findById(cardId).orElseThrow(() -> new IllegalArgumentException("Карта не найдена"));
        card.setStatus(blocked ? com.bank.bankingsimulator.entity.CardStatus.BLOCKED
                : com.bank.bankingsimulator.entity.CardStatus.ACTIVE);
        cardRepository.save(card);
        securityService.event(card.getAccount().getUser(), blocked ? "ADMIN_BLOCK_CARD" : "ADMIN_UNBLOCK_CARD",
                (blocked ? "Администратор заблокировал карту •••• " : "Администратор разблокировал карту •••• ")
                        + card.getNumber().substring(Math.max(0, card.getNumber().length() - 4)),
                "Счёт " + card.getAccount().getNumber(), blocked ? "WARN" : "OK", null);
    }

    @Transactional
    public void setCardLimit(Long cardId, java.math.BigDecimal limit) {
        var card = cardRepository.findById(cardId).orElseThrow(() -> new IllegalArgumentException("Карта не найдена"));
        card.setDailyLimit(limit.setScale(2, java.math.RoundingMode.HALF_UP));
        cardRepository.save(card);
        securityService.event(card.getAccount().getUser(), "ADMIN_LIMIT_UPDATE",
                "Администратор изменил дневной лимит карты", "Новый лимит: " + card.getDailyLimit().toPlainString(), "INFO", null);
    }

    /** Снимает блокировку входа после неверных паролей (Brute-Force Guard). */
    @Transactional
    public int unlockLogins() {
        var locked = userRepository.findByLockedUntilAfter(java.time.LocalDateTime.now());
        for (User u : locked) {
            u.setLockedUntil(null);
            u.setFailedLoginAttempts(0);
            securityService.event(u, "ADMIN_UNLOCK_GUARD", "Администратор снял блокировку входа",
                    "Доступ к авторизации восстановлен", "OK", null);
        }
        userRepository.saveAll(locked);
        return locked.size();
    }

    @Transactional(readOnly = true)
    public AdminSummaryResponse summary() {
        return new AdminSummaryResponse(userRepository.count(), accountRepository.count(),
                transactionRepository.count());
    }

    @Transactional(readOnly = true)
    public List<AdminUserResponse> users() {
        return userRepository.findAll().stream()
                .map(this::toUserResponse)
                .sorted(Comparator.comparing(AdminUserResponse::id))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminAccountResponse> accounts() {
        return accountRepository.findAll().stream()
                .map(this::toAccountResponse)
                .sorted(Comparator.comparing(AdminAccountResponse::id))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminTransactionResponse> transactions() {
        return transactionRepository.findTop50ByOrderByCreatedAtDesc().stream()
                .map(transaction -> new AdminTransactionResponse(
                        transaction.getId(),
                        transaction.getUuid(),
                        transaction.getCreatedAt(),
                        transaction.getType().name(),
                        formatAccounts(transaction),
                        transaction.getAmount(),
                        resolveCurrency(transaction),
                        transaction.getStatus().name(),
                        transaction.getCategory() == null ? null : transaction.getCategory().getName()))
                .toList();
    }

    @Transactional
    public AdminAccountResponse setActive(Long accountId, boolean active) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found"));
        account.setActive(active);
        return toAccountResponse(accountRepository.save(account));
    }

    @Transactional
    public AdminUserResponse setUserActive(Long userId, boolean active) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        user.setActive(active);
        return toUserResponse(userRepository.save(user));
    }

    private AdminUserResponse toUserResponse(User user) {
        return new AdminUserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole().name(),
                accountRepository.countByUserId(user.getId()),
                user.isActive() ? "Active" : "Blocked");
    }

    private AdminAccountResponse toAccountResponse(Account account) {
        User owner = account.getUser();
        String ownerName = owner == null ? null : owner.getFullName();
        return new AdminAccountResponse(account.getId(), account.getNumber(), account.getName(), ownerName,
                account.getCurrency(), account.getBalance(), account.isActive() ? "Active" : "Blocked");
    }

    private String formatAccounts(Transaction transaction) {
        Account from = transaction.getFromAccount();
        Account to = transaction.getToAccount();
        if (from != null && to != null) {
            return from.getNumber() + " > " + to.getNumber();
        }
        if (from != null) {
            return from.getNumber();
        }
        if (to != null) {
            return to.getNumber();
        }
        return "-";
    }

    private String resolveCurrency(Transaction transaction) {
        if (transaction.getFromAccount() != null) {
            return transaction.getFromAccount().getCurrency();
        }
        if (transaction.getToAccount() != null) {
            return transaction.getToAccount().getCurrency();
        }
        return "";
    }
}
