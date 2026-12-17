package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Итог перевода: сумма, комиссия и общее списание со счёта отправителя. */
public record TransferResultResponse(Long transactionId, String uuid, String method, BigDecimal amount,
                                     BigDecimal fee, BigDecimal total, String currency, String recipientName) {
}
