package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/** Перевод между счётом и вкладом/копилкой. */
public record SavingsMoveRequest(
        @NotNull(message = "Выберите счёт") Long accountId,
        @NotNull(message = "Укажите сумму")
        @DecimalMin(value = "0.01", message = "Сумма должна быть больше 0")
        @Digits(integer = 17, fraction = 2, message = "В сумме не больше двух знаков после запятой") BigDecimal amount) {
}
