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
    private final UserRepository userRepository;

    public SupportService(SupportTicketRepository ticketRepository, UserRepository userRepository) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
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
        return toResponse(ticketRepository.save(t));
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.TicketResponse> mine(Long userId) {
        return ticketRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.TicketResponse> all() {
        return ticketRepository.findAllByOrderByCreatedAtDescIdDesc().stream().map(this::toResponse).toList();
    }

    @Transactional
    public SupportDtos.TicketResponse reply(Long ticketId, String answer) {
        SupportTicket t = find(ticketId);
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

    private SupportDtos.TicketResponse toResponse(SupportTicket t) {
        return new SupportDtos.TicketResponse(t.getId(), t.getCode(), t.getTopic(), t.getMessage(), t.getStatus(),
                t.getAnswer(), t.getAnsweredAt(), t.getCreatedAt(), t.getUser().getEmail(), t.getUser().getFullName());
    }
}
