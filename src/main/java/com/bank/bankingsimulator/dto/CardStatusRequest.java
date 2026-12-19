package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;

public record CardStatusRequest(@NotBlank(message = "Укажите статус карты") String status) {
}
