package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.util.List;

public record MonthlyReportResponse(BigDecimal income, BigDecimal expenses, BigDecimal net,
                                     List<CategoryAmountResponse> byCategory,
                                     List<ReportTransactionResponse> transactions) {
}
