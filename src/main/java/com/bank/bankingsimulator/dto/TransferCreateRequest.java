package com.bank.bankingsimulator.dto;

import com.bank.bankingsimulator.entity.TransferMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * Перевод любым способом. toAccountId нужен только для OWN,
 * recipient — для остальных: телефон, номер карты ORDA, номер счёта или карта другого банка.
 */
public record TransferCreateRequest(
        @NotNull(message = "Выберите способ перевода") TransferMethod method,
        @NotNull(message = "Выберите счёт списания") Long fromAccountId,
        Long toAccountId,
        @Size(max = 64, message = "Реквизит получателя слишком длинный") String recipient,
        @NotNull(message = "Укажите сумму перевода")
        @DecimalMin(value = "0.01", message = "Сумма перевода должна быть больше 0")
        @Digits(integer = 17, fraction = 2, message = "В сумме не больше двух знаков после запятой") BigDecimal amount,
        @Size(max = 140, message = "Комментарий не длиннее 140 символов") String description,
        /** Одноразовый код ORDA Shield (нужен, если у клиента включена 2FA и сумма не меньше порога). */
        String otpCode) {

    public TransferCreateRequest(TransferMethod method, Long fromAccountId, Long toAccountId, String recipient,
                                 BigDecimal amount, String description) {
        this(method, fromAccountId, toAccountId, recipient, amount, description, null);
    }
}
