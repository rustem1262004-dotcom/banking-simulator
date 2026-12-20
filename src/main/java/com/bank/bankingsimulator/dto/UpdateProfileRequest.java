package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(@NotBlank(message = "Укажите имя") @Size(min = 2, max = 100, message = "Имя — от 2 до 100 символов") String fullName) {
}
