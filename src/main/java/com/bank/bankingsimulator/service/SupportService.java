package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.SupportDtos;
import com.bank.bankingsimulator.entity.SupportTicket;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.SupportTicketRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/** Обращения в поддержку: клиент создаёт и читает свои, администратор отвечает и закрывает. */
@Service
public class SupportService {

    /** Не больше 10 обращений в час от одного клиента — защита от спама. */
    private static final int MAX_PER_HOUR = 10;

    private final SupportTicketRepository ticketRepository;
    /** Не больше 20 сообщений клиента в час (включая первые сообщения обращений). */
    private static final int MAX_MESSAGES_PER_HOUR = 20;

    private final UserRepository userRepository;
    private final com.bank.bankingsimulator.repository.TicketMessageRepository messageRepository;

    public SupportService(SupportTicketRepository ticketRepository, UserRepository userRepository,
                          com.bank.bankingsimulator.repository.TicketMessageRepository messageRepository) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.messageRepository = messageRepository;
    }

    private void addMessage(SupportTicket ticket, String role, String text) {
        com.bank.bankingsimulator.entity.TicketMessage m = new com.bank.bankingsimulator.entity.TicketMessage();
        m.setTicket(ticket);
        m.setAuthorRole(role);
        m.setText(text);
        messageRepository.save(m);
    }

    @Transactional
    public SupportDtos.TicketResponse create(Long userId, SupportDtos.CreateRequest request) {
        String message = request.message().trim();
        if (message.length() < 5) {
            throw new IllegalArgumentException("Опишите ваш вопрос (минимум 5 символов).");
        }
        if (ticketRepository.countByUserIdAndCreatedAtAfter(userId, LocalDateTime.now().minusHours(1)) >= MAX_PER_HOUR) {
            throw new IllegalArgumentException("Слишком много обращений за час. Попробуйте позже.");
        }
        User user = userRepository.findById(userId).orElseThrow(() -> new IllegalArgumentException("User not found"));
        SupportTicket t = new SupportTicket();
        t.setUser(user);
        t.setTopic(request.topic().trim());
        t.setMessage(message);
        t.setCode("TMP-" + System.nanoTime() % 100000000L); // номер зависит от id: задаём после сохранения
        t = ticketRepository.saveAndFlush(t);
        t.setCode(String.format("SUP-%06d", t.getId()));
        t = ticketRepository.save(t);
        addMessage(t, "CLIENT", message);
        return toResponse(t);
    }

    /** Клиент дописывает сообщение в своё незакрытое обращение; статус возвращается в OPEN. */
    @Transactional
    public SupportDtos.TicketResponse addClientMessage(Long userId, Long ticketId, String text) {
        SupportTicket t = find(ticketId);
        if (!t.getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Обращение не найдено");
        }
        if ("CLOSED".equals(t.getStatus())) {
            throw new IllegalArgumentException("Обращение закрыто. Создайте новое.");
        }
        String clean = text.trim();
        if (clean.length() < 2) {
            throw new IllegalArgumentException("Введите сообщение.");
        }
        if (messageRepository.countByTicketUserIdAndAuthorRoleAndCreatedAtAfter(userId, "CLIENT", LocalDateTime.now().minusHours(1)) >= MAX_MESSAGES_PER_HOUR) {
            throw new IllegalArgumentException("Слишком много сообщений за час. Попробуйте позже.");
        }
        addMessage(t, "CLIENT", clean);
        t.setStatus("OPEN");
        return toResponse(ticketRepository.save(t));
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.TicketResponse> mine(Long userId) {
        return toResponses(ticketRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId));
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.TicketResponse> all() {
        return toResponses(ticketRepository.findAllByOrderByCreatedAtDescIdDesc());
    }

    @Transactional
    public SupportDtos.TicketResponse reply(Long ticketId, String answer) {
        SupportTicket t = find(ticketId);
        if ("CLOSED".equals(t.getStatus())) {
            throw new IllegalArgumentException("Обращение закрыто");
        }
        addMessage(t, "ADMIN", answer.trim());
        t.setAnswer(answer.trim());
        t.setAnsweredAt(LocalDateTime.now());
        t.setStatus("ANSWERED");
        return toResponse(ticketRepository.save(t));
    }

    @Transactional
    public SupportDtos.TicketResponse close(Long ticketId) {
        SupportTicket t = find(ticketId);
        t.setStatus("CLOSED");
        return toResponse(ticketRepository.save(t));
    }

    private SupportTicket find(Long id) {
        return ticketRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Обращение не найдено"));
    }

    private List<SupportDtos.TicketResponse> toResponses(List<SupportTicket> tickets) {
        if (tickets.isEmpty()) {
            return List.of();
        }
        java.util.Map<Long, List<SupportDtos.MessageResponse>> byTicket = new java.util.HashMap<>();
        messageRepository.findByTicketIdInOrderByCreatedAtAscIdAsc(tickets.stream().map(SupportTicket::getId).toList())
                .forEach(m -> byTicket.computeIfAbsent(m.getTicket().getId(), k -> new java.util.ArrayList<>())
                        .add(new SupportDtos.MessageResponse(m.getId(), m.getAuthorRole(), m.getText(), m.getCreatedAt())));
        return tickets.stream().map(t -> toResponse(t, byTicket.getOrDefault(t.getId(), List.of()))).toList();
    }

    private SupportDtos.TicketResponse toResponse(SupportTicket t) {
        return toResponse(t, messageRepository.findByTicketIdOrderByCreatedAtAscIdAsc(t.getId()).stream()
                .map(m -> new SupportDtos.MessageResponse(m.getId(), m.getAuthorRole(), m.getText(), m.getCreatedAt())).toList());
    }

    private SupportDtos.TicketResponse toResponse(SupportTicket t, List<SupportDtos.MessageResponse> messages) {
        return new SupportDtos.TicketResponse(t.getId(), t.getCode(), t.getTopic(), t.getMessage(), t.getStatus(),
                t.getAnswer(), t.getAnsweredAt(), t.getCreatedAt(), t.getUser().getEmail(), t.getUser().getFullName(), messages);
    }
}
