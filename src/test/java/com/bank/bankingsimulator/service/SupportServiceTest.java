package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.SupportDtos;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SupportServiceTest extends BankingTestBase {

    @Autowired private SupportService supportService;

    private SupportDtos.CreateRequest req(String message) {
        return new SupportDtos.CreateRequest("Карты и платежи", message);
    }

    @Test
    @DisplayName("Обращение сохраняется в БД с номером SUP-…, клиент видит только свои")
    void createAndListOwn() {
        User anna = user("Анна");
        User boris = user("Борис");
        SupportDtos.TicketResponse t = supportService.create(anna.getId(), req("Не проходит платёж картой"));
        supportService.create(boris.getId(), req("Вопрос по вкладу"));

        assertThat(t.id()).matches("SUP-\\d{6}");
        assertThat(t.status()).isEqualTo("OPEN");
        assertThat(supportService.mine(anna.getId())).extracting(SupportDtos.TicketResponse::id).containsExactly(t.id());
        assertThat(supportService.all()).hasSize(2);
    }

    @Test
    @DisplayName("Ответ администратора меняет статус на ANSWERED, закрытие — на CLOSED")
    void adminReplyAndClose() {
        User anna = user("Анна");
        SupportDtos.TicketResponse t = supportService.create(anna.getId(), req("Как поднять лимит карты?"));

        SupportDtos.TicketResponse answered = supportService.reply(t.dbId(), "Лимит меняется на странице «Карты».");
        assertThat(answered.status()).isEqualTo("ANSWERED");
        assertThat(answered.answer()).contains("Карты");
        assertThat(answered.answeredAt()).isNotNull();
        assertThat(supportService.close(t.dbId()).status()).isEqualTo("CLOSED");
        assertThat(supportService.mine(anna.getId()).get(0).answer()).isNotBlank();
    }

    @Test
    @DisplayName("Короткий текст и спам (больше 10 обращений в час) отклоняются сервером")
    void validationAndRateLimit() {
        User anna = user("Анна");
        assertThatThrownBy(() -> supportService.create(anna.getId(), req("  hi "))).hasMessageContaining("минимум 5");
        for (int i = 0; i < 10; i++) {
            supportService.create(anna.getId(), req("Обращение номер " + i));
        }
        assertThatThrownBy(() -> supportService.create(anna.getId(), req("Ещё одно обращение")))
                .hasMessageContaining("Слишком много");
        assertThatThrownBy(() -> supportService.reply(999999L, "x")).hasMessageContaining("не найдено");
    }
}
