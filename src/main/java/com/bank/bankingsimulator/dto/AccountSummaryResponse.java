package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Итог по счетам клиента в тенге. Курсы — живые (Нацбанк РК / ExchangeRate) или справочные, если источник недоступен. */
public record AccountSummaryResponse(BigDecimal totalKzt, BigDecimal usdKzt, BigDecimal eurKzt, boolean ratesLive,
                                     String ratesSource) {
}
