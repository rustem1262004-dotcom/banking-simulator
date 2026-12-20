package com.bank.bankingsimulator.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Выбранная клиентом категория повышенного кэшбэка (bonus_choices). */
@Entity
@Table(name = "bonus_choices", uniqueConstraints = @UniqueConstraint(name = "uk_bonus_choice", columnNames = {"user_id", "category_code"}))
public class BonusChoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Column(name = "category_code", nullable = false, length = 32)
    private String categoryCode;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getCategoryCode() { return categoryCode; }
    public void setCategoryCode(String categoryCode) { this.categoryCode = categoryCode; }
}
