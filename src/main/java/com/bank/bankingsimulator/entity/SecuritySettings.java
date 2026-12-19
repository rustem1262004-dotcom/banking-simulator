package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Настройки ORDA Shield одного клиента: PIN, 2FA, порог подтверждения, запреты. Одна строка на пользователя. */
@Entity
@Table(name = "security_settings")
public class SecuritySettings {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @OneToOne(optional = false)
    @MapsId
    @JoinColumn(name = "user_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Column(name = "pin_hash")
    private String pinHash;

    @ColumnDefault("false")
    @Column(name = "pin_enabled", nullable = false)
    private boolean pinEnabled;

    @ColumnDefault("0")
    @Column(name = "pin_failed_attempts", nullable = false)
    private int pinFailedAttempts;

    @Column(name = "pin_locked_until")
    private LocalDateTime pinLockedUntil;

    @ColumnDefault("false")
    @Column(name = "two_factor_enabled", nullable = false)
    private boolean twoFactorEnabled;

    /** Переводы на сумму от порога (и все международные) требуют одноразовый код, если 2FA включена. */
    @Column(name = "two_factor_threshold", nullable = false, precision = 19, scale = 2)
    private BigDecimal twoFactorThreshold = new BigDecimal("20000.00");

    @ColumnDefault("5")
    @Column(name = "auto_lock_minutes", nullable = false)
    private int autoLockMinutes = 5;

    @ColumnDefault("false")
    @Column(name = "block_international", nullable = false)
    private boolean blockInternational;

    @ColumnDefault("false")
    @Column(name = "block_online_payments", nullable = false)
    private boolean blockOnlinePayments;

    @Column(name = "password_changed_at")
    private LocalDateTime passwordChangedAt;

    @Column(name = "otp_hash")
    private String otpHash;

    @Column(name = "otp_expires_at")
    private LocalDateTime otpExpiresAt;

    @ColumnDefault("0")
    @Column(name = "otp_attempts", nullable = false)
    private int otpAttempts;

    public Long getUserId() { return userId; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getPinHash() { return pinHash; }
    public void setPinHash(String pinHash) { this.pinHash = pinHash; }
    public boolean isPinEnabled() { return pinEnabled; }
    public void setPinEnabled(boolean pinEnabled) { this.pinEnabled = pinEnabled; }
    public int getPinFailedAttempts() { return pinFailedAttempts; }
    public void setPinFailedAttempts(int v) { this.pinFailedAttempts = v; }
    public LocalDateTime getPinLockedUntil() { return pinLockedUntil; }
    public void setPinLockedUntil(LocalDateTime v) { this.pinLockedUntil = v; }
    public boolean isTwoFactorEnabled() { return twoFactorEnabled; }
    public void setTwoFactorEnabled(boolean v) { this.twoFactorEnabled = v; }
    public BigDecimal getTwoFactorThreshold() { return twoFactorThreshold; }
    public void setTwoFactorThreshold(BigDecimal v) { this.twoFactorThreshold = v; }
    public int getAutoLockMinutes() { return autoLockMinutes; }
    public void setAutoLockMinutes(int v) { this.autoLockMinutes = v; }
    public boolean isBlockInternational() { return blockInternational; }
    public void setBlockInternational(boolean v) { this.blockInternational = v; }
    public boolean isBlockOnlinePayments() { return blockOnlinePayments; }
    public void setBlockOnlinePayments(boolean v) { this.blockOnlinePayments = v; }
    public LocalDateTime getPasswordChangedAt() { return passwordChangedAt; }
    public void setPasswordChangedAt(LocalDateTime v) { this.passwordChangedAt = v; }
    public String getOtpHash() { return otpHash; }
    public void setOtpHash(String v) { this.otpHash = v; }
    public LocalDateTime getOtpExpiresAt() { return otpExpiresAt; }
    public void setOtpExpiresAt(LocalDateTime v) { this.otpExpiresAt = v; }
    public int getOtpAttempts() { return otpAttempts; }
    public void setOtpAttempts(int v) { this.otpAttempts = v; }
}
