package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.OperationRequest;
import com.bank.bankingsimulator.dto.RecipientTransferRequest;
import com.bank.bankingsimulator.dto.TransactionResponse;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.CategoryRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.util.List;

@Service
public class TransactionService {

    private static final String NO_FUNDS = "Insufficient funds: the amount exceeds the available balance";

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final CardService cardService;
    private final SecurityService securityService;
    private final NotificationService notificationService;
    private final BonusAccrual bonusAccrual;

    public TransactionService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                              CategoryRepository categoryRepository, CardService cardService,
                              SecurityService securityService, NotificationService notificationService,
                              BonusAccrual bonusAccrual) {
        this.notificationService = notificationService;
        this.bonusAccrual = bonusAccrual;
        this.cardService = cardService;
        this.securityService = securityService;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
    }

    @Transactional
    public TransactionResponse deposit(Long userId, OperationRequest r) {
        Account account = lockOwned(r.accountId(), userId);
        checkActive(account);
        account.setBalance(account.getBalance().add(r.amount()));
        accountRepository.save(account);
        TransactionResponse response = record(TransactionType.DEPOSIT, null, account, r.amount(), r.categoryId(), r.description());
        notificationService.add(userId, "IN", "Зачисление на счёт",
                r.description() == null || r.description().isBlank() ? "Пополнение счёта" : r.description(),
                r.amount(), symbol(account.getCurrency()), account.getNumber(), "/history.html", null);
        return response;
    }

    private static String symbol(String currency) {
        return switch (currency) {
            case "KZT" -> "₸";
            case "USD" -> "$";
            case "EUR" -> "€";
            default -> currency;
        };
    }

    @Transactional
    public TransactionResponse withdraw(Long userId, OperationRequest r) {
        if (Boolean.TRUE.equals(r.onlinePayment()) && securityService.isOnlinePaymentsBlocked(userId)) {
            throw new IllegalArgumentException("Интернет-платежи запрещены настройками ORDA Shield. Разрешите их в разделе «Защита».");
        }
        Account account = lockOwned(r.accountId(), userId);
        checkActive(account);
        cardService.assertCanSpend(account, r.amount(), true);
        if (account.getBalance().compareTo(r.amount()) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }
        account.setBalance(account.getBalance().subtract(r.amount()));
        accountRepository.save(account);
        TransactionResponse response = record(TransactionType.WITHDRAWAL, account, null, r.amount(), r.categoryId(), r.description());
        if (Boolean.TRUE.equals(r.onlinePayment()) && "KZT".equals(account.getCurrency())) {
            // Кэшбэк бонусами за платёж: ставка зависит от категории и выбора клиента на странице «Бонусы».
            bonusAccrual.onPayment(userId, r.amount(), response.categoryName(), "Бонусы за платёж: " + (r.description() == null ? "" : r.description()));
        }
        notificationService.checkBudget(userId, r.categoryId());
        return response;
    }

    // Atomic transfer: if anything fails, the whole transaction is rolled back.
    @Transactional
    public TransactionResponse transfer(Long userId, TransferRequest r) {
        if (r.fromAccountId().equals(r.toAccountId())) {
            throw new IllegalArgumentException("Cannot transfer to the same account");
        }
        // Lock accounts in a fixed order (by id) to avoid deadlocks.
        Account first = lock(Math.min(r.fromAccountId(), r.toAccountId()));
        Account second = lock(Math.max(r.fromAccountId(), r.toAccountId()));
        Account from = first.getId().equals(r.fromAccountId()) ? first : second;
        Account to = from == first ? second : first;

        checkOwner(from, userId);
        checkActive(from);
        checkActive(to);
        if (!from.getCurrency().equals(to.getCurrency())) {
            throw new IllegalArgumentException("Accounts must have the same currency");
        }
        cardService.assertCanSpend(from, r.amount(), !to.getUser().getId().equals(userId));
        if (from.getBalance().compareTo(r.amount()) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }
        from.setBalance(from.getBalance().subtract(r.amount()));
        to.setBalance(to.getBalance().add(r.amount()));
        accountRepository.save(from);
        accountRepository.save(to);
        TransactionResponse response = record(TransactionType.TRANSFER, from, to, r.amount(), r.categoryId(), r.description());
        notifyRecipient(userId, to, r.amount());
        return response;
    }

    @Transactional
    public TransactionResponse transferToRecipient(Long userId, RecipientTransferRequest r) {
        Account recipientReference = accountRepository.findByNumber(r.recipientAccountNumber().trim())
                .orElseThrow(() -> new IllegalArgumentException("Recipient account not found"));
        if (r.fromAccountId().equals(recipientReference.getId())) {
            throw new IllegalArgumentException("Cannot transfer to the same account");
        }
        Account first = lock(Math.min(r.fromAccountId(), recipientReference.getId()));
        Account second = lock(Math.max(r.fromAccountId(), recipientReference.getId()));
        Account source = first.getId().equals(r.fromAccountId()) ? first : second;
        Account recipient = source == first ? second : first;
        checkOwner(source, userId);
        checkActive(source);
        checkActive(recipient);
        if (!source.getCurrency().equals(recipient.getCurrency())) {
            throw new IllegalArgumentException("Accounts must have the same currency");
        }
        cardService.assertCanSpend(source, r.amount(), !recipient.getUser().getId().equals(userId));
        if (source.getBalance().compareTo(r.amount()) < 0) {
            throw new IllegalArgumentException(NO_FUNDS);
        }
        source.setBalance(source.getBalance().subtract(r.amount()));
        recipient.setBalance(recipient.getBalance().add(r.amount()));
        accountRepository.save(source);
        accountRepository.save(recipient);
        String description = r.description() == null || r.description().isBlank()
                ? "Transfer to ORDA client"
                : r.description().trim();
        TransactionResponse response = record(TransactionType.TRANSFER, source, recipient, r.amount(), null, description);
        notifyRecipient(userId, recipient, r.amount());
        return response;
    }

    /** Получатель другого клиента видит входящий перевод в уведомлениях. */
    private void notifyRecipient(Long senderId, Account recipient, BigDecimal amount) {
        if (!recipient.getUser().getId().equals(senderId)) {
            notificationService.add(recipient.getUser().getId(), "IN", "Входящий перевод", "Вам поступил перевод от клиента ORDA.",
                    amount, symbol(recipient.getCurrency()), recipient.getNumber(), "/history.html", null);
        }
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> history(Long userId, Long accountId) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found"));
        checkOwner(account, userId);
        return transactionRepository
                .findByFromAccountIdOrToAccountIdOrderByCreatedAtDesc(accountId, accountId)
                .stream().map(this::toResponse).toList();
    }

    private Account lock(Long id) {
        return accountRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Account not found"));
    }

    private Account lockOwned(Long id, Long userId) {
        Account account = lock(id);
        checkOwner(account, userId);
        return account;
    }

    private void checkOwner(Account account, Long userId) {
        if (!account.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("This account does not belong to you");
        }
    }

    private void checkActive(Account account) {
        if (!account.isActive()) {
            throw new IllegalArgumentException("Account is blocked");
        }
    }

    private TransactionResponse record(TransactionType type, Account from, Account to, BigDecimal amount,
                                       Long categoryId, String description) {
        Transaction t = new Transaction();
        t.setType(type);
        t.setFromAccount(from);
        t.setToAccount(to);
        t.setAmount(amount);
        t.setStatus(TransactionStatus.COMPLETED);
        t.setDescription(description);
        if (categoryId != null) {
            t.setCategory(categoryRepository.findById(categoryId)
                    .orElseThrow(() -> new IllegalArgumentException("Category not found")));
        }
        return toResponse(transactionRepository.save(t));
    }

    private TransactionResponse toResponse(Transaction t) {
        return new TransactionResponse(t.getId(), t.getUuid(), t.getType().name(), t.getAmount(),
                t.getStatus().name(),
                t.getFromAccount() == null ? null : t.getFromAccount().getId(),
                t.getToAccount() == null ? null : t.getToAccount().getId(),
                t.getDescription(), t.getCreatedAt(),
                t.getCategory() == null ? null : t.getCategory().getName(),
                t.getFromAccount() == null ? null : t.getFromAccount().getNumber(),
                t.getToAccount() == null ? null : t.getToAccount().getNumber(),
                t.getFee(), t.getCountry(), t.getForeignCurrency(), t.getForeignAmount(), t.getRail());
    }
}
