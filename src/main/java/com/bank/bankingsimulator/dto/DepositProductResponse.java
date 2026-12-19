package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

public record DepositProductResponse(String id, String name, String description, BigDecimal annualRate,
                                     BigDecimal minAmount, int defaultMonths, boolean flexible) {
}
