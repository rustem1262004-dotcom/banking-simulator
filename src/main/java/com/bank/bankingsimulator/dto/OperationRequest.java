package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record OperationRequest(
        @NotNull(message = "Account id is required") Long accountId,
        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
        @Digits(integer = 17, fraction = 2, message = "Amount must have at most 2 decimal places") BigDecimal amount,
        Long categoryId,
        String description,
        /** Платёж за услуги (интернет-платёж): его можно запретить настройкой ORDA Shield. */
        Boolean onlinePayment) {

    public OperationRequest(Long accountId, BigDecimal amount, Long categoryId, String description) {
        this(accountId, amount, categoryId, description, null);
    }
}
