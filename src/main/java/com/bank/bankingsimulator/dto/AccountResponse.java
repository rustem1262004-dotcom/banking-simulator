package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/**
 * Счёт клиента. cardLast4 и cardExpiry — данные его виртуальной карты (полный номер карты наружу не отдаётся),
 * kind — SAVINGS для накопительного счёта, иначе CURRENT.
 */
public record AccountResponse(Long id, String number, String name, String currency, BigDecimal balance, String status,
                              String cardLast4, String cardExpiry, String kind) {
}
