package com.bank.bankingsimulator.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Сводка админ-панели: показатели, последние операции, клиенты и карты. Все суммы пересчитаны в тенге на сервере. */
public record AdminDashboardResponse(Stats stats, List<Op> operations, List<Client> clients, List<Card> cards,
                                     List<FlowPoint> flow) {

    /** Внешние денежные потоки банка за месяц в тенге: income — пополнения, expenses — снятия, переводы в другие банки и за рубеж, комиссии. */
    public record FlowPoint(String month, BigDecimal income, BigDecimal expenses) {
    }

    public record Stats(BigDecimal totalLiquidityKzt, BigDecimal totalVolumeKzt, long txCount, long clientsCount,
                        long accountsCount, long cardsCount, long frozenCardsCount, long warningEvents,
                        long lockedUsers, long openTickets) {
    }

    public record Op(Long id, String uuid, LocalDateTime createdAt, String type, String status, String accounts,
                     BigDecimal amount, String currency, String description) {
    }

    public record Client(Long id, String fullName, String email, String phone, String role, boolean active,
                         boolean loginLocked, long accountsCount) {
    }

    public record Card(Long id, String last4, String holderName, String accountNumber, String currency,
                       BigDecimal balance, String status, BigDecimal dailyLimit) {
    }

    public record SecurityRow(Long id, LocalDateTime createdAt, String userEmail, String type, String title,
                              String details, String level) {
    }

    public record CardLimitRequest(@jakarta.validation.constraints.NotNull
                                   @jakarta.validation.constraints.DecimalMin(value = "1000.00", message = "Минимальный дневной лимит — 1 000 ₸")
                                   @jakarta.validation.constraints.Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой")
                                   BigDecimal dailyLimit) {
    }
}
