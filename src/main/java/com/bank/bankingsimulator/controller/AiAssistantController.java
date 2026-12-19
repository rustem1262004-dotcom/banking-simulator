package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.service.AiAssistantService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AiAssistantController {

    private final AiAssistantService aiAssistantService;

    public AiAssistantController(AiAssistantService aiAssistantService) {
        this.aiAssistantService = aiAssistantService;
    }

    @GetMapping("/ai-models")
    public AiDtos.Models models() {
        return aiAssistantService.models();
    }

    @PostMapping("/ai-assistant")
    public AiDtos.Reply ask(@AuthenticationPrincipal Long userId, @Valid @RequestBody AiDtos.Request request) {
        return aiAssistantService.answer(userId, request);
    }
}
