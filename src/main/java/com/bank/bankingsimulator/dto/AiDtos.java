package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class AiDtos {

    private AiDtos() {
    }

    /** Контекст и история от клиента принимаются для совместимости, но сервер им не доверяет: данные берутся из БД. */
    public record Request(@NotBlank(message = "Введите вопрос") @Size(max = 1500, message = "Вопрос не длиннее 1500 символов") String message,
                          String lang, Object history, Object context, String modelPreference, Boolean stream) {
    }

    public record Reply(boolean ok, String reply, String model) {
    }

    public record Model(String id, String label, boolean configured, boolean fallbackActive) {
    }

    public record Models(boolean ok, List<Model> models) {
    }
}
