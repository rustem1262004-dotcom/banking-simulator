package com.bank.bankingsimulator.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

public final class SupportDtos {

    private SupportDtos() {
    }

    public record CreateRequest(@NotBlank(message = "Выберите тему обращения") @Size(max = 120, message = "Тема слишком длинная") String topic,
                                @NotBlank(message = "Опишите ваш вопрос") @Size(max = 1000, message = "Сообщение не длиннее 1000 символов") String message) {
    }

    public record ReplyRequest(@NotBlank(message = "Введите ответ") @Size(max = 1000, message = "Ответ не длиннее 1000 символов") String answer) {
    }

    public record MessageRequest(@NotBlank(message = "Введите сообщение") @Size(max = 1000, message = "Сообщение не длиннее 1000 символов") String text) {
    }

    public record MessageResponse(Long id, String author, String text, LocalDateTime createdAt) {
    }

    /** message — первое сообщение клиента, answer — последний ответ банка (для совместимости); вся переписка — в messages. */
    public record TicketResponse(Long dbId, String id, String topic, String message, String status, String answer,
                                 LocalDateTime answeredAt, LocalDateTime createdAt, String userEmail, String userName,
                                 List<MessageResponse> messages) {
    }
}
