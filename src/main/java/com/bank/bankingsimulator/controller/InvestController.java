package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.service.InvestService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/invest")
public class InvestController {

    private final InvestService investService;

    public InvestController(InvestService investService) {
        this.investService = investService;
    }

    @GetMapping
    public InvestDtos.State state(@AuthenticationPrincipal Long userId) {
        return investService.state(userId);
    }

    /** Свежие котировки и курсы (то же состояние; фронтенд опрашивает его для «живого» табло). */
    @GetMapping("/quotes")
    public InvestDtos.State quotes(@AuthenticationPrincipal Long userId) {
        return investService.state(userId);
    }

    @PostMapping("/deposit")
    public InvestDtos.State deposit(@AuthenticationPrincipal Long userId, @Valid @RequestBody InvestDtos.DepositRequest body) {
        return investService.deposit(userId, body);
    }

    @PostMapping("/exchange")
    public InvestDtos.ExchangeResult exchange(@AuthenticationPrincipal Long userId, @Valid @RequestBody InvestDtos.ExchangeRequest body) {
        return investService.exchange(userId, body);
    }

    @PostMapping("/trade")
    public InvestDtos.State trade(@AuthenticationPrincipal Long userId, @Valid @RequestBody InvestDtos.TradeRequest body) {
        return investService.trade(userId, body);
    }
}
