package com.bank.bankingsimulator.entity;

/** Способ перевода. Название на русском используется в истории и сообщениях об ошибках. */
public enum TransferMethod {
    OWN("Между своими счетами"),
    PHONE("По номеру телефона"),
    CARD("По номеру карты"),
    ACCOUNT("По номеру счёта"),
    EXTERNAL("В другой банк");

    private final String label;

    TransferMethod(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
