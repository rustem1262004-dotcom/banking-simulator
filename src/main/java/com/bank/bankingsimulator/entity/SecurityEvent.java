package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

/** Журнал входов и событий безопасности (security_events). */
@Entity
@Table(name = "security_events", indexes = @Index(name = "idx_security_events_user", columnList = "user_id, created_at"))
public class SecurityEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    /** LOGIN_SUCCESS, LOGIN_FAILED, ACCOUNT_LOCKED, PWD_CHANGED, PIN_CHANGED, PIN_FAILED, 2FA_*, SHIELD_* ... */
    @Column(nullable = false, length = 32)
    private String type;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(length = 300)
    private String details;

    /** INFO, OK или WARN. */
    @Column(nullable = false, length = 8)
    private String level = "INFO";

    @Column(length = 64)
    private String ip;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }
    public String getLevel() { return level; }
    public void setLevel(String level) { this.level = level; }
    public String getIp() { return ip; }
    public void setIp(String ip) { this.ip = ip; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
