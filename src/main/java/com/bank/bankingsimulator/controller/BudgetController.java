package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.BudgetResponse;
import com.bank.bankingsimulator.dto.BudgetUpdateRequest;
import com.bank.bankingsimulator.service.BudgetService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/budget")
public class BudgetController {

    private final BudgetService budgetService;

    public BudgetController(BudgetService budgetService) {
        this.budgetService = budgetService;
    }

    @GetMapping
    public List<BudgetResponse> get(@AuthenticationPrincipal Long userId, @RequestParam String month) {
        return budgetService.get(userId, month);
    }

    @PutMapping
    public List<BudgetResponse> save(@AuthenticationPrincipal Long userId,
                                     @Valid @RequestBody BudgetUpdateRequest request) {
        return budgetService.save(userId, request);
    }
}
