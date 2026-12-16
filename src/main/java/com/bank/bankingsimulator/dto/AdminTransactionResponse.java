package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record AdminTransactionResponse(Long id, String uuid, LocalDateTime date, String type, String accounts,
                                        BigDecimal amount, String currency, String status, String category) {
}
