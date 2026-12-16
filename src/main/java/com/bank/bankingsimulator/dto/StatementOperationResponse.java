package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record StatementOperationResponse(Long id, LocalDateTime date, String description, String category,
                                         BigDecimal amount, BigDecimal balance) {
}
