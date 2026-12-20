package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.SupportDtos;
import com.bank.bankingsimulator.service.SupportService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class SupportController {

    private final SupportService supportService;

    public SupportController(SupportService supportService) {
        this.supportService = supportService;
    }

    @PostMapping("/api/support/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportDtos.TicketResponse create(@AuthenticationPrincipal Long userId,
                                             @Valid @RequestBody SupportDtos.CreateRequest request) {
        return supportService.create(userId, request);
    }

    @GetMapping("/api/support/tickets")
    public List<SupportDtos.TicketResponse> mine(@AuthenticationPrincipal Long userId) {
        return supportService.mine(userId);
    }

    @PostMapping("/api/support/tickets/{id}/messages")
    public SupportDtos.TicketResponse addMessage(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                                                 @Valid @RequestBody SupportDtos.MessageRequest request) {
        return supportService.addClientMessage(userId, id, request.text());
    }

    // ---- администратор (доступ только роли ADMIN, см. SecurityConfig) ----

    @GetMapping("/api/admin/support/tickets")
    public List<SupportDtos.TicketResponse> all() {
        return supportService.all();
    }

    @PostMapping("/api/admin/support/tickets/{id}/reply")
    public SupportDtos.TicketResponse reply(@PathVariable Long id, @Valid @RequestBody SupportDtos.ReplyRequest request) {
        return supportService.reply(id, request.answer());
    }

    @PostMapping("/api/admin/support/tickets/{id}/close")
    public SupportDtos.TicketResponse close(@PathVariable Long id) {
        return supportService.close(id);
    }
}
