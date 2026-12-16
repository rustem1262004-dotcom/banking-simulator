package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

public record CategoryAmountResponse(String category, BigDecimal amount) {
}
