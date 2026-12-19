package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record DepositResponse(Long id, String productId, String name, String number, BigDecimal balance,
                              BigDecimal accruedInterest, BigDecimal annualRate, Integer termMonths,
                              LocalDateTime openedAt, boolean canWithdraw, String status) {
}
