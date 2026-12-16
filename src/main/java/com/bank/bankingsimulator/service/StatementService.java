package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.StatementOperationResponse;
import com.bank.bankingsimulator.dto.StatementResponse;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class StatementService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public StatementService(AccountRepository accountRepository, TransactionRepository transactionRepository) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public StatementResponse statement(Long userId, Long accountId, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("Invalid statement period");
        }
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found"));
        checkOwner(account, userId);

        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.plusDays(1).atStartOfDay();
        List<Transaction> transactions = transactionRepository.findCompletedForAccount(
                accountId, TransactionStatus.COMPLETED);

        // РљРѕРЅРµС‡РЅС‹Р№ РѕСЃС‚Р°С‚РѕРє РїРµСЂРёРѕРґР° = С‚РµРєСѓС‰РёР№ РѕСЃС‚Р°С‚РѕРє РјРёРЅСѓСЃ РѕРїРµСЂР°С†РёРё РїРѕСЃР»Рµ РґР°С‚С‹ to.
        BigDecimal afterPeriod = BigDecimal.ZERO;
        BigDecimal inPeriod = BigDecimal.ZERO;
        for (Transaction transaction : transactions) {
            BigDecimal amount = TransactionAmounts.signed(transaction, accountId);
            LocalDateTime date = transaction.getCreatedAt();
            if (!date.isBefore(end)) {
                afterPeriod = afterPeriod.add(amount);
            } else if (!date.isBefore(start)) {
                inPeriod = inPeriod.add(amount);
            }
        }
        BigDecimal closing = account.getBalance().subtract(afterPeriod);
        BigDecimal opening = closing.subtract(inPeriod);

        BigDecimal running = opening;
        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expenses = BigDecimal.ZERO;
        List<StatementOperationResponse> operations = new ArrayList<>();
        for (Transaction transaction : transactions) {
            LocalDateTime date = transaction.getCreatedAt();
            if (date.isBefore(start) || !date.isBefore(end)) {
                continue;
            }
            BigDecimal amount = TransactionAmounts.signed(transaction, accountId);
            running = running.add(amount);
            if (amount.signum() >= 0) {
                income = income.add(amount);
            } else {
                expenses = expenses.add(amount.abs());
            }
            String category = transaction.getCategory() == null ? null : transaction.getCategory().getName();
            operations.add(new StatementOperationResponse(transaction.getId(), date, transaction.getDescription(),
                    category, amount, running));
        }
        return new StatementResponse(opening, income, expenses, closing, operations);
    }

    private void checkOwner(Account account, Long userId) {
        if (!account.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("This account does not belong to you");
        }
    }
}
