package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record CardLimitRequest(
        @NotNull(message = "Укажите дневной лимит")
        @DecimalMin(value = "1000.00", message = "Минимальный дневной лимит — 1 000,00")
        @Digits(integer = 17, fraction = 2, message = "В лимите не больше двух знаков после запятой") BigDecimal dailyLimit) {
}
