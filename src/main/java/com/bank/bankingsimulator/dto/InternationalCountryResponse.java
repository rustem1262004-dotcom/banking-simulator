package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Направление международного перевода и его тариф (проценты по каналам, срок). */
public record InternationalCountryResponse(String code, String nameRu, String nameKk, String nameEn,
                                           String defaultCurrency, String sampleSwift,
                                           BigDecimal swiftPercent, BigDecimal visaPercent,
                                           boolean instant, String eta) {
}
