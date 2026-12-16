package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record BudgetUpdateRequest(
        @NotBlank(message = "Month is required") String month,
        List<BudgetLimitRequest> limits) {
}
