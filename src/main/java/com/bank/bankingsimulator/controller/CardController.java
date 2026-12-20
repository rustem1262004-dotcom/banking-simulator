package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.CardLimitRequest;
import com.bank.bankingsimulator.dto.CardResponse;
import com.bank.bankingsimulator.dto.CardStatusRequest;
import com.bank.bankingsimulator.service.CardService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/cards")
public class CardController {

    private final CardService cardService;

    public CardController(CardService cardService) {
        this.cardService = cardService;
    }

    @GetMapping
    public List<CardResponse> list(@AuthenticationPrincipal Long userId) {
        return cardService.list(userId);
    }

    /** Полный номер карты владельца. Запрашивается только в момент показа и не кэшируется. */
    @GetMapping("/{id}/number")
    public ResponseEntity<Map<String, String>> number(@AuthenticationPrincipal Long userId, @PathVariable Long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("number", cardService.fullNumber(userId, id)));
    }

    /** Заморозка и разморозка: {"status":"FROZEN"} или {"status":"ACTIVE"}. */
    @PutMapping("/{id}/status")
    public CardResponse status(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                               @Valid @RequestBody CardStatusRequest request) {
        return cardService.setStatus(userId, id, request.status());
    }

    @PutMapping("/{id}/limit")
    public CardResponse limit(@AuthenticationPrincipal Long userId, @PathVariable Long id,
                              @Valid @RequestBody CardLimitRequest request) {
        return cardService.setDailyLimit(userId, id, request.dailyLimit());
    }
}
