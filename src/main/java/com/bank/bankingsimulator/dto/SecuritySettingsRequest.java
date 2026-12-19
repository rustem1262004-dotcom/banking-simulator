package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;

/** Частичное обновление настроек: пустые поля не меняются. PIN приходит открытым 4-значным кодом и хранится хэшем. */
public record SecuritySettingsRequest(Boolean pinEnabled, String pinCode, Boolean twoFactorEnabled,
                                      BigDecimal twoFactorThreshold, Integer autoLockMinutes,
                                      Boolean blockOnlinePayments, Boolean blockInternational) {
}
