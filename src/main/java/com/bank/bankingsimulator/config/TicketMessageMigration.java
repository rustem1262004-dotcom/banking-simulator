package com.bank.bankingsimulator.config;

import com.bank.bankingsimulator.entity.SupportTicket;
import com.bank.bankingsimulator.entity.TicketMessage;
import com.bank.bankingsimulator.repository.SupportTicketRepository;
import com.bank.bankingsimulator.repository.TicketMessageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Разовый перенос: обращения, созданные до таблицы ticket_messages, хранили вопрос в support_tickets.message
 * и ответ в support_tickets.answer. Для каждого обращения без сообщений создаются CLIENT- и (если был ответ) ADMIN-сообщение.
 * Повторный запуск ничего не делает (идемпотентно), старые колонки не удаляются.
 */
@Component
@Order(1)
public class TicketMessageMigration implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(TicketMessageMigration.class);

    private final SupportTicketRepository tickets;
    private final TicketMessageRepository messages;

    public TicketMessageMigration(SupportTicketRepository tickets, TicketMessageRepository messages) {
        this.tickets = tickets;
        this.messages = messages;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        migrate();
    }

    public int migrate() {
        int moved = 0;
        for (SupportTicket t : tickets.findAll()) {
            if (messages.existsByTicketId(t.getId())) {
                continue;
            }
            messages.save(message(t, "CLIENT", t.getMessage(), t.getCreatedAt()));
            if (t.getAnswer() != null && !t.getAnswer().isBlank()) {
                // ответ не может быть раньше вопроса: берём не меньшее из времён, порядок сообщений детерминирован
                java.time.LocalDateTime answeredAt = t.getAnsweredAt() != null ? t.getAnsweredAt() : t.getCreatedAt();
                if (t.getCreatedAt() != null && answeredAt != null && answeredAt.isBefore(t.getCreatedAt())) {
                    answeredAt = t.getCreatedAt();
                }
                messages.save(message(t, "ADMIN", t.getAnswer(), answeredAt));
            }
            moved++;
        }
        if (moved > 0) {
            log.info("ticket_messages: перенесено обращений: {}", moved);
        }
        return moved;
    }

    private static TicketMessage message(SupportTicket t, String role, String text, java.time.LocalDateTime at) {
        TicketMessage m = new TicketMessage();
        m.setTicket(t);
        m.setAuthorRole(role);
        m.setText(text);
        m.setCreatedAt(at);
        return m;
    }
}
