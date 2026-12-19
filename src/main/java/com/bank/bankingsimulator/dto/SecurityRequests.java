package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class SecurityRequests {

    private SecurityRequests() {
    }

    public record PinVerify(@NotBlank(message = "Введите PIN-код") String pin) {
    }

    public record PasswordChange(@NotBlank(message = "Введите текущий пароль") String currentPassword,
                                 @NotBlank(message = "Введите новый пароль")
                                 @Size(min = 8, max = 72, message = "Новый пароль — от 8 до 72 символов") String newPassword) {
    }

    public record EventCreate(@NotBlank @Size(max = 32) String type, @NotBlank @Size(max = 160) String title,
                              @Size(max = 300) String details, String level) {
    }

    public record OtpIssued(String code, int expiresInSeconds) {
    }
}
