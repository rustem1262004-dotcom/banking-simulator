package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Учебная котировка акции (stock_quotes). Цену двигает планировщик MarketService; внешних сервисов нет. */
@Entity
@Table(name = "stock_quotes")
public class StockQuote {

    @Id
    @Column(length = 12)
    private String symbol;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal price;

    /** Цена на начало учебной сессии: от неё считается изменение за день. */
    @Column(name = "prev_close", nullable = false, precision = 19, scale = 2)
    private BigDecimal prevClose;

    /** Последние цены через запятую (для мини-графика). */
    @Column(nullable = false, length = 400)
    private String history;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public String getSymbol() { return symbol; }
    public void setSymbol(String symbol) { this.symbol = symbol; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public BigDecimal getPrevClose() { return prevClose; }
    public void setPrevClose(BigDecimal prevClose) { this.prevClose = prevClose; }
    public String getHistory() { return history; }
    public void setHistory(String history) { this.history = history; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
