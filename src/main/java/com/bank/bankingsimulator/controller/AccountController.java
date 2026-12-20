package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.AccountResponse;
import com.bank.bankingsimulator.dto.CreateAccountRequest;
import com.bank.bankingsimulator.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountResponse create(@AuthenticationPrincipal Long userId,
                                  @Valid @RequestBody CreateAccountRequest request) {
        return accountService.create(userId, request);
    }

    @GetMapping("/summary")
    public com.bank.bankingsimulator.dto.AccountSummaryResponse summary(@AuthenticationPrincipal Long userId) {
        return accountService.summary(userId);
    }

    @GetMapping
    public List<AccountResponse> list(@AuthenticationPrincipal Long userId) {
        return accountService.findByUser(userId);
    }
}
