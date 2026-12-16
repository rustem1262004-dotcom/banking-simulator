package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

public record BudgetResponse(Long categoryId, String categoryName, BigDecimal limit, BigDecimal spent, int percent) {
}
