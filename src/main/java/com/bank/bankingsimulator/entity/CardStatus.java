package com.bank.bankingsimulator.entity;

/** Состояние карты: замороженная карта не может тратить деньги (списания, переводы, платежи). */
public enum CardStatus {
    ACTIVE, FROZEN,
    /** Заблокирована администратором: клиент сам снять блокировку не может. */
    BLOCKED
}
