package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class InvestDtos {

    private InvestDtos() {
    }

    public record Rates(BigDecimal usdKzt, BigDecimal usdDelta, BigDecimal eurKzt, BigDecimal eurDelta,
                        BigDecimal rubKzt, BigDecimal rubDelta, BigDecimal eurUsd, List<String> historyLabels,
                        List<BigDecimal> usdHistory, List<BigDecimal> eurHistory, String sourceLabel,
                        LocalDateTime lastSyncedAt, boolean live) {
    }

    public record Stock(String symbol, String name, BigDecimal price, BigDecimal change, BigDecimal changePct,
                        List<BigDecimal> history) {
    }

    public record Holding(String symbol, String name, int quantity, BigDecimal avgBuyPrice) {
    }

    public record Operation(Long id, LocalDateTime createdAt, String type, String title, String subtitle,
                            BigDecimal amount, String currency) {
    }

    public record State(Map<String, BigDecimal> balances, Rates rates, List<Stock> stocks, List<Holding> holdings,
                        List<Operation> investTransactions) {
    }

    public record ExchangeResult(State invest, BigDecimal received) {
    }

    public record TradeRequest(@NotBlank(message = "Укажите тикер") String symbol,
                               @NotBlank(message = "Укажите сторону сделки: BUY или SELL") String side,
                               @NotNull(message = "Укажите количество") @Min(value = 1, message = "Минимум 1 акция")
                               @Max(value = 100000, message = "Максимум 100 000 акций за сделку") Integer quantity) {
    }

    public record ExchangeRequest(@NotBlank String fromCurrency, @NotBlank String toCurrency,
                                  @NotNull(message = "Укажите сумму обмена")
                                  @DecimalMin(value = "0.01", message = "Сумма обмена должна быть больше 0")
                                  @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount) {
    }

    public record DepositRequest(@NotBlank String currency,
                                 @NotNull(message = "Укажите сумму пополнения")
                                 @DecimalMin(value = "0.01", message = "Сумма пополнения должна быть больше 0")
                                 @Digits(integer = 17, fraction = 2, message = "Не больше двух знаков после запятой") BigDecimal amount,
                                 @NotNull(message = "Выберите банковский счёт для списания") Long sourceAccountId) {
    }
}
