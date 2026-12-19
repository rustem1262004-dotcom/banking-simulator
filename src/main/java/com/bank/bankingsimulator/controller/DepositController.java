package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.DepositProductResponse;
import com.bank.bankingsimulator.dto.DepositResponse;
import com.bank.bankingsimulator.dto.OpenDepositRequest;
import com.bank.bankingsimulator.dto.SavingsMoveRequest;
import com.bank.bankingsimulator.service.SavingsService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Вклады: каталог продуктов, открытие, пополнение со счёта и вывод на счёт. */
@RestController
@RequestMapping("/api/deposits")
public class DepositController {

    private final SavingsService savingsService;

    public DepositController(SavingsService savingsService) {
        this.savingsService = savingsService;
    }

    @GetMapping("/products")
    public List<DepositProductResponse> products() {
        return savingsService.products();
    }

    @GetMapping
    public List<DepositResponse> list(@AuthenticationPrincipal Long userId) {
        return savingsService.deposits(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DepositResponse open(@AuthenticationPrincipal Long userId, @Valid @RequestBody OpenDepositRequest request) {
        return savingsService.openDeposit(userId, request);
    }

    @PostMapping("/{id}/top-up")
    public DepositResponse topUp(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                 @Valid @RequestBody SavingsMoveRequest request) {
        return savingsService.topUpDeposit(userId, id, request.accountId(), request.amount());
    }

    @PostMapping("/{id}/withdraw")
    public DepositResponse withdraw(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                    @Valid @RequestBody SavingsMoveRequest request) {
        return savingsService.withdrawFromDeposit(userId, id, request.accountId(), request.amount());
    }
}
