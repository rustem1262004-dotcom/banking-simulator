package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateGoalRequest(
        @NotBlank(message = "Введите название цели") @Size(max = 120, message = "Название не длиннее 120 символов") String title,
        @Size(max = 64, message = "Категория не длиннее 64 символов") String category,
        @NotNull(message = "Укажите сумму цели")
        @DecimalMin(value = "1000.00", message = "Минимальная цель — 1 000,00")
        @Digits(integer = 17, fraction = 2, message = "В сумме не больше двух знаков после запятой") BigDecimal targetAmount) {
}
