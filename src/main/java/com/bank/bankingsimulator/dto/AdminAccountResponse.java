package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

public record AdminAccountResponse(Long id, String number, String name, String owner, String currency,
                                    BigDecimal balance, String status) {
}
