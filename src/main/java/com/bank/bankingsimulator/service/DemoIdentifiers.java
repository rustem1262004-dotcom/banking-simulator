package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.entity.Account;

/**
 * Учебные реквизиты, которые симулятор выдаёт сам: телефон клиента и номер виртуальной карты.
 * Значения выводятся из id и номера счёта, поэтому уникальны и одинаковы при каждом запуске.
 */
public final class DemoIdentifiers {

    private DemoIdentifiers() {
    }

    /** +7 700 000 00 12 для клиента с id 12, хранится как +77000000012. */
    public static String phoneFor(Long userId) {
        return "+7700" + String.format("%07d", userId);
    }

    /** 4400 4300 7503 8135 для счёта ACC75038135: последние 4 цифры совпадают с картой на главной. */
    public static String cardNumberFor(Account account) {
        String digits = account.getNumber() == null ? "" : account.getNumber().replaceAll("\\D", "");
        if (digits.length() == 8) {
            return "44004300" + digits;
        }
        return "4400" + String.format("%012d", account.getId());
    }

    /** Срок действия учебной карты: 4 года от выпуска, формат MM/YY. */
    public static String expiryFrom(java.time.LocalDate issued) {
        return issued.plusYears(4).format(java.time.format.DateTimeFormatter.ofPattern("MM/yy"));
    }

    /** Телефон из ввода «+7 (700) 000-00-12», «87000000012» или «7000000012» → +77000000012. */
    public static String normalizePhone(String raw) {
        String digits = raw == null ? "" : raw.replaceAll("\\D", "");
        if (digits.length() == 11 && digits.startsWith("8")) {
            digits = "7" + digits.substring(1);
        } else if (digits.length() == 10) {
            digits = "7" + digits;
        }
        return digits.length() == 11 && digits.startsWith("7") ? "+" + digits : null;
    }

    /** 16 цифр карты без пробелов или null, если ввод не похож на номер карты. */
    public static String normalizeCard(String raw) {
        String digits = raw == null ? "" : raw.replaceAll("[\\s-]", "");
        return digits.matches("\\d{16}") ? digits : null;
    }
}
