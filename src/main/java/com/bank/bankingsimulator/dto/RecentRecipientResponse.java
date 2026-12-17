package com.bank.bankingsimulator.dto;

/** Недавний получатель: способ, реквизит для подстановки в форму и короткое имя для чипа. */
public record RecentRecipientResponse(String method, String value, String name, String initials) {
}
