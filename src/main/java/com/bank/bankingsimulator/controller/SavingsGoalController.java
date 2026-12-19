package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.CreateGoalRequest;
import com.bank.bankingsimulator.dto.SavingsGoalResponse;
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

/** Копилки с целью: создание, пополнение со счёта и вывод на счёт. */
@RestController
@RequestMapping("/api/savings/goals")
public class SavingsGoalController {

    private final SavingsService savingsService;

    public SavingsGoalController(SavingsService savingsService) {
        this.savingsService = savingsService;
    }

    @GetMapping
    public List<SavingsGoalResponse> list(@AuthenticationPrincipal Long userId) {
        return savingsService.goals(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SavingsGoalResponse create(@AuthenticationPrincipal Long userId, @Valid @RequestBody CreateGoalRequest request) {
        return savingsService.createGoal(userId, request);
    }

    @PostMapping("/{id}/top-up")
    public SavingsGoalResponse topUp(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                     @Valid @RequestBody SavingsMoveRequest request) {
        return savingsService.topUpGoal(userId, id, request.accountId(), request.amount());
    }

    @PostMapping("/{id}/withdraw")
    public SavingsGoalResponse withdraw(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                        @Valid @RequestBody SavingsMoveRequest request) {
        return savingsService.withdrawFromGoal(userId, id, request.accountId(), request.amount());
    }
}
