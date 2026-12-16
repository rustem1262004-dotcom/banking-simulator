package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ReportTransactionResponse(Long id, LocalDateTime date, String description, String category, String type,
                                        BigDecimal amount) {
}
