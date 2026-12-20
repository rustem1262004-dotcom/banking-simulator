package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

/** Без ключа ассистент честно сообщает, что не настроен, и не подменяет ИИ локальными шаблонами. */
class AiAssistantServiceTest extends BankingTestBase {

    @Autowired private AiAssistantService ai;

    @Test
    @DisplayName("Ключ не задан: «Ассистент не настроен или временно недоступен», модель не указана, в списке моделей — не настроена")
    void notConfigured() {
        User anna = user("Анна");
        account(anna, "KZT", "150000.00");

        AiDtos.Reply reply = ai.answer(anna.getId(), new AiDtos.Request("Какой у меня баланс?", "ru", null, null, null, false));

        assertThat(reply.ok()).isTrue();
        assertThat(reply.reply()).isEqualTo("Ассистент не настроен или временно недоступен");
        assertThat(reply.model()).isNull();
        assertThat(reply.reply()).doesNotContain("150");
        assertThat(ai.models().models()).hasSize(1);
        assertThat(ai.models().models().get(0).configured()).isFalse();
    }
}
