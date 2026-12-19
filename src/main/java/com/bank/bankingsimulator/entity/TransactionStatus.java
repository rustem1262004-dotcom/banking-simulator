package com.bank.bankingsimulator.entity;

public enum TransactionStatus {
    COMPLETED, FAILED,
    /** Деньги списаны, зачисление за границей ещё не подтверждено (международный перевод). */
    PENDING;

    /** Статусы, при которых деньги реально ушли со счёта: попадают в отчёты, выписки и лимиты. */
    public static final java.util.List<TransactionStatus> EFFECTIVE = java.util.List.of(COMPLETED, PENDING);
}
