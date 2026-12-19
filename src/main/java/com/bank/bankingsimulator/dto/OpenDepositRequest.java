package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record OpenDepositRequest(
        @NotBlank(message = "Выберите продукт") String productId,
        @NotNull(message = "Выберите счёт списания") Long sourceAccountId,
        @NotNull(message = "Укажите сумму")
        @DecimalMin(value = "0.01", message = "Сумма должна быть больше 0")
        @Digits(integer = 17, fraction = 2, message = "В сумме не больше двух знаков после запятой") BigDecimal amount,
        Integer termMonths) {
}
