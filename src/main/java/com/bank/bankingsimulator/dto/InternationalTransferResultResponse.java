package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

public record InternationalTransferResultResponse(Long transactionId, String uuid, String status,
                                                  BigDecimal amount, BigDecimal fee, BigDecimal total,
                                                  String currency, String country, String foreignCurrency,
                                                  BigDecimal foreignAmount, BigDecimal rate, String rail,
                                                  String recipientName, String eta) {
}
