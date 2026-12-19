package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Состояние страницы «Защита»: настройки ORDA Shield, журнал событий и активные сессии. */
public record SecurityStateResponse(boolean pinEnabled, boolean pinSet, boolean twoFactorEnabled,
                                    BigDecimal twoFactorThreshold, int autoLockMinutes,
                                    boolean blockOnlinePayments, boolean blockInternational,
                                    LocalDateTime passwordChangedAt,
                                    List<Event> auditLog, List<Session> sessions) {

    public record Event(Long id, LocalDateTime createdAt, String type, String title, String details, String level) {
    }

    public record Session(String id, String device, String location, LocalDateTime lastActive, boolean current) {
    }
}
