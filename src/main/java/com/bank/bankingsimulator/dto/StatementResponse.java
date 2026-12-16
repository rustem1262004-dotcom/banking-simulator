package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.util.List;

public record StatementResponse(BigDecimal opening, BigDecimal income, BigDecimal expenses, BigDecimal closing,
                                 List<StatementOperationResponse> operations) {
}
