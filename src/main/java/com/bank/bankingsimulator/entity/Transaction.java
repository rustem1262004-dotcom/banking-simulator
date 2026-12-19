package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "transactions")
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String uuid;

    @ManyToOne
    @JoinColumn(name = "from_account_id")
    private Account fromAccount;

    @ManyToOne
    @JoinColumn(name = "to_account_id")
    private Account toAccount;

    @ManyToOne
    @JoinColumn(name = "category_id")
    private Category category;

    // varchar, а не MySQL enum: новые типы операций не требуют менять схему (см. SchemaUpgrade).
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32, columnDefinition = "varchar(32)")
    private TransactionType type;

    /** Способ перевода; null у пополнений, снятий и старых переводов. */
    @Enumerated(EnumType.STRING)
    @Column(length = 16, columnDefinition = "varchar(16)")
    private TransferMethod channel;

    /** Реквизит получателя, который ввёл клиент: телефон, номер карты или счёта. */
    @Column(length = 64)
    private String counterparty;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TransactionStatus status;

    private String description;

    /** Комиссия за эту операцию (для международных переводов; в истории она ещё и отдельной строкой FEE). */
    @Column(precision = 19, scale = 2)
    private BigDecimal fee;

    /** Страна получателя, ISO-3166 alpha-2 (международный перевод). */
    @Column(length = 2)
    private String country;

    @Column(name = "foreign_currency", length = 3)
    private String foreignCurrency;

    @Column(name = "foreign_amount", precision = 19, scale = 2)
    private BigDecimal foreignAmount;

    /** Курс: тенге за единицу иностранной валюты, зафиксированный на момент перевода. */
    @Column(name = "fx_rate", precision = 19, scale = 6)
    private BigDecimal fxRate;

    /** SWIFT или VISA_DIRECT. */
    @Column(length = 16)
    private String rail;

    @Column(name = "swift_bic", length = 11)
    private String swiftBic;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (uuid == null) {
            uuid = UUID.randomUUID().toString();
        }
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }

    public Account getFromAccount() {
        return fromAccount;
    }

    public void setFromAccount(Account fromAccount) {
        this.fromAccount = fromAccount;
    }

    public Account getToAccount() {
        return toAccount;
    }

    public void setToAccount(Account toAccount) {
        this.toAccount = toAccount;
    }

    public Category getCategory() {
        return category;
    }

    public void setCategory(Category category) {
        this.category = category;
    }

    public TransactionType getType() {
        return type;
    }

    public void setType(TransactionType type) {
        this.type = type;
    }

    public TransferMethod getChannel() {
        return channel;
    }

    public void setChannel(TransferMethod channel) {
        this.channel = channel;
    }

    public String getCounterparty() {
        return counterparty;
    }

    public void setCounterparty(String counterparty) {
        this.counterparty = counterparty;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public TransactionStatus getStatus() {
        return status;
    }

    public void setStatus(TransactionStatus status) {
        this.status = status;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public BigDecimal getFee() { return fee; }
    public void setFee(BigDecimal fee) { this.fee = fee; }
    public String getCountry() { return country; }
    public void setCountry(String country) { this.country = country; }
    public String getForeignCurrency() { return foreignCurrency; }
    public void setForeignCurrency(String foreignCurrency) { this.foreignCurrency = foreignCurrency; }
    public BigDecimal getForeignAmount() { return foreignAmount; }
    public void setForeignAmount(BigDecimal foreignAmount) { this.foreignAmount = foreignAmount; }
    public BigDecimal getFxRate() { return fxRate; }
    public void setFxRate(BigDecimal fxRate) { this.fxRate = fxRate; }
    public String getRail() { return rail; }
    public void setRail(String rail) { this.rail = rail; }
    public String getSwiftBic() { return swiftBic; }
    public void setSwiftBic(String swiftBic) { this.swiftBic = swiftBic; }
}
