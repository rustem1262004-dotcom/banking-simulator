package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.ColumnDefault;

import java.math.BigDecimal;

/** Виртуальная карта ORDA, привязанная к счёту. По её номеру ищется получатель перевода «По номеру карты». */
@Entity
@Table(name = "cards")
public class Card {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(optional = false)
    @JoinColumn(name = "account_id", nullable = false, unique = true)
    private Account account;

    /** 16 цифр без пробелов. */
    @Column(nullable = false, unique = true, length = 16)
    private String number;

    /** Срок действия в виде MM/YY, как на лицевой стороне карты. */
    @Column(length = 5)
    private String expiry;

    public Long getId() {
        return id;
    }

    public Account getAccount() {
        return account;
    }

    public void setAccount(Account account) {
        this.account = account;
    }

    public String getNumber() {
        return number;
    }

    public void setNumber(String number) {
        this.number = number;
    }

    public String getExpiry() {
        return expiry;
    }

    public void setExpiry(String expiry) {
        this.expiry = expiry;
    }

    /** ACTIVE или FROZEN; замороженная карта не тратит деньги. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @ColumnDefault("'ACTIVE'")
    private CardStatus status = CardStatus.ACTIVE;

    /** Дневной лимит расходов по карте (DECIMAL(19,2)); переводы между своими счетами в него не входят. */
    @Column(name = "daily_limit", nullable = false, precision = 19, scale = 2)
    @ColumnDefault("250000.00")
    private BigDecimal dailyLimit = new BigDecimal("250000.00");

    public CardStatus getStatus() {
        return status;
    }

    public void setStatus(CardStatus status) {
        this.status = status;
    }

    public BigDecimal getDailyLimit() {
        return dailyLimit;
    }

    public void setDailyLimit(BigDecimal dailyLimit) {
        this.dailyLimit = dailyLimit;
    }
}
