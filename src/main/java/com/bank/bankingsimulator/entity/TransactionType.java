package com.bank.bankingsimulator.entity;

public enum TransactionType {
    DEPOSIT, WITHDRAWAL, TRANSFER,
    /** Перевод на карту стороннего банка: деньги уходят из системы, зачисления внутри ORDA нет. */
    EXTERNAL_TRANSFER,
    /** Комиссия за перевод — отдельная операция списания, чтобы сумма перевода и комиссия были видны раздельно. */
    FEE,
    /** Перевод за границу: деньги уходят из системы, зачисления внутри ORDA нет. */
    INTERNATIONAL_TRANSFER,
    /** Движение денег между счётом и вкладом/копилкой клиента: ровно один из счетов (from или to) задан. */
    SAVINGS
}
