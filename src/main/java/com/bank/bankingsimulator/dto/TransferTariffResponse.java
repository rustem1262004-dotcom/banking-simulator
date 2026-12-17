package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Тариф способа перевода для бейджей «Без комиссии» / «Комиссия 0,5%». */
public record TransferTariffResponse(String method, String label, BigDecimal percent, BigDecimal minimum) {
}
