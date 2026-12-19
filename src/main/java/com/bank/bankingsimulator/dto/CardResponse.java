package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Карта клиента: полный номер наружу не отдаётся, только последние 4 цифры. */
public record CardResponse(Long id, Long accountId, String accountNumber, String last4, String expiry,
                           String status, BigDecimal dailyLimit, BigDecimal spentToday) {
}
