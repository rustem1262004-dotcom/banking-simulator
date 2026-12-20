package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "Email is required") @Email(message = "Invalid email") String email,
        @NotBlank(message = "Password is required")
        @Size(min = 8, message = "Password must be at least 8 characters")
        // короткие пароли отсекает @Size (одно сообщение); от 8 символов обязательны заглавная буква, цифра и специальный символ
        @Pattern(regexp = "^(?:.{0,7}|(?=.*\\p{Lu})(?=.*\\d)(?=.*[^\\p{L}\\p{N}\\s]).*)$", message = "Пароль должен содержать заглавную букву, цифру и специальный символ") String password,
        @NotBlank(message = "Подтвердите пароль") String confirmPassword,
        @NotBlank(message = "Full name is required") String fullName,
        String language) {
}
