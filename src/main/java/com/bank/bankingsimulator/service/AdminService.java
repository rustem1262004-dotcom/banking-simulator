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

    public AdminService(UserRepository userRepository, AccountRepository accountRepository,
                        TransactionRepository transactionRepository) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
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
