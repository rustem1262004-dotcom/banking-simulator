package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record BudgetLimitRequest(
        @NotNull(message = "Category id is required") Long categoryId,
        @NotNull(message = "Limit is required")
        @DecimalMin(value = "0", message = "Limit cannot be negative") BigDecimal limit) {
}
