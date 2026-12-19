package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/** Международный перевод. Курс, комиссию и статус клиент не присылает — их считает сервер. */
public record InternationalTransferRequest(
        @NotNull(message = "Выберите счёт списания") Long fromAccountId,
        @NotBlank(message = "Выберите страну получателя") String country,
        String currency,
        @NotBlank(message = "Выберите канал: SWIFT или VISA_DIRECT") String rail,
        @NotBlank(message = "Укажите имя получателя латиницей") @Size(max = 64, message = "Имя получателя слишком длинное") String recipientName,
        @NotBlank(message = "Укажите счёт, IBAN или карту получателя") @Size(max = 40, message = "Реквизит получателя слишком длинный") String recipient,
        @Size(max = 11, message = "SWIFT/BIC — 8 или 11 символов") String swiftBic,
        @NotNull(message = "Укажите сумму перевода")
        @DecimalMin(value = "0.01", message = "Сумма перевода должна быть больше 0")
        @Digits(integer = 17, fraction = 2, message = "В сумме не больше двух знаков после запятой") BigDecimal amount,
        @Size(max = 140, message = "Назначение платежа не длиннее 140 символов") String description,
        String otpCode) {

    public InternationalTransferRequest(Long fromAccountId, String country, String currency, String rail,
                                        String recipientName, String recipient, String swiftBic,
                                        BigDecimal amount, String description) {
        this(fromAccountId, country, currency, rail, recipientName, recipient, swiftBic, amount, description, null);
    }
}
