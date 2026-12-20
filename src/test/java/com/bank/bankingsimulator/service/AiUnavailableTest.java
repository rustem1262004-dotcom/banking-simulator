package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/** Ключ задан, но OpenRouter недоступен (порт закрыт): то же честное сообщение, а не ошибка и не шаблонный ответ. */
@TestPropertySource(properties = {"ai.openrouter.api-key=test-key", "ai.openrouter.url=http://127.0.0.1:1/chat"})
class AiUnavailableTest extends BankingTestBase {

    @Autowired private AiAssistantService ai;

    @Test
    @DisplayName("Ключ есть, сервис недоступен: «Ассистент не настроен или временно недоступен»")
    void providerDown() {
        User anna = user("Анна");
        account(anna, "KZT", "150000.00");

        AiDtos.Reply reply = ai.answer(anna.getId(), new AiDtos.Request("Сколько я потратил?", "ru", null, null, null, false));

        assertThat(reply.ok()).isTrue();
        assertThat(reply.reply()).isEqualTo(AiAssistantService.UNAVAILABLE);
        assertThat(reply.model()).isNull();
        assertThat(ai.models().models().get(0).configured()).isTrue();
    }
}
