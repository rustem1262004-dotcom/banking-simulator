package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateLanguageRequest(@NotBlank(message = "Language is required") String language) {
}
