package com.bank.bankingsimulator.controller;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.service.MarketService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Публичное табло рынка (без входа): курсы валют и котировки без персональных данных. */
@RestController
public class MarketController {

    private final MarketService marketService;

    public MarketController(MarketService marketService) {
        this.marketService = marketService;
    }

    /**
     * Курсы валют — живые (Нацбанк РК, запасной ExchangeRate, кэш несколько секунд; при недоступности — учебные),
     * акции — всегда учебные. Браузер к внешним источникам не обращается, ключей нет.
     */
    @GetMapping("/api/live-market")
    public LiveMarketResponse liveMarket() {
        InvestDtos.Rates rates = marketService.rates();
        return new LiveMarketResponse(rates.live(), rates.sourceLabel(), false, MarketService.STOCKS_NOTE, rates, marketService.stocks());
    }

    /** Прежний путь (страница входа и вкладка «Курсы») — та же сводка в форме состояния инвестсчёта без личных данных. */
    @GetMapping("/api/market")
    public InvestDtos.State market() {
        return new InvestDtos.State(Map.of(), marketService.rates(), marketService.stocks(), List.of(), List.of());
    }

    public record LiveMarketResponse(boolean ratesLive, String ratesSource, boolean stocksLive, String stocksNote,
                                     InvestDtos.Rates rates, List<InvestDtos.Stock> stocks) {
    }
}
