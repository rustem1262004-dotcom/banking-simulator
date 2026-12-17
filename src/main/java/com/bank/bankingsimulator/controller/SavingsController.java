package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.AccountResponse;
import com.bank.bankingsimulator.dto.CreateAccountRequest;
import com.bank.bankingsimulator.dto.TransferRequest;
import com.bank.bankingsimulator.service.AccountService;
import com.bank.bankingsimulator.service.TransactionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Map;

@RestController
@RequestMapping("/api/savings")
public class SavingsController {

    private final AccountService accounts;
    private final TransactionService transactions;

    public SavingsController(AccountService accounts, TransactionService transactions) {
        this.accounts = accounts;
        this.transactions = transactions;
    }

    public record OpenSavings(
            @NotNull Long sourceId,
            @NotNull @DecimalMin("1.00")
            @Digits(integer = 15, fraction = 2) BigDecimal amount
    ) {}

    @PostMapping
    @Transactional
    public Map<String, Long> open(
            @AuthenticationPrincipal Long userId,
            @Valid @RequestBody OpenSavings request) {

        AccountResponse savings = accounts.create(userId,
                new CreateAccountRequest(AccountService.SAVINGS_NAME, "KZT", BigDecimal.ZERO));

        transactions.transfer(userId, new TransferRequest(
                request.sourceId(), savings.id(), request.amount(),
                null, "Перевод на накопительный счёт"));

        return Map.of("accountId", savings.id());
    }
}
