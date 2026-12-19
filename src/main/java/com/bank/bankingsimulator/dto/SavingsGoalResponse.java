package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record SavingsGoalResponse(Long id, String title, String category, String number,
                                  BigDecimal targetAmount, BigDecimal savedAmount, LocalDateTime createdAt) {
}
