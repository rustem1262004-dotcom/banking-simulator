package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Предварительный расчёт для сводки «Детали операции»; считает тот же calculateFee, что и сам перевод. */
public record TransferQuoteResponse(String method, BigDecimal amount, BigDecimal fee, BigDecimal total) {
}
