package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Расчёт сервера для сводки «Детали операции»: комиссия, итог списания, курс и сумма получателя. */
public record InternationalQuoteResponse(String country, String rail, String currency, BigDecimal amount,
                                         BigDecimal fee, BigDecimal total, BigDecimal rate,
                                         BigDecimal foreignAmount, boolean instant, String eta,
                                         BigDecimal minAmount, BigDecimal maxAmount) {
}
