package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.service.MarketService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Публичное табло рынка для страницы входа: курсы и котировки без персональных данных. */
@RestController
@RequestMapping("/api/market")
public class MarketController {

    private final MarketService marketService;

    public MarketController(MarketService marketService) {
        this.marketService = marketService;
    }

    @GetMapping
    public InvestDtos.State market() {
        return new InvestDtos.State(Map.of(), marketService.rates(), marketService.stocks(), List.of(), List.of());
    }
}
