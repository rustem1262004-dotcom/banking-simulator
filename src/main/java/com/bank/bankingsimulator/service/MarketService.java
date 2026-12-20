package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.entity.StockQuote;
import com.bank.bankingsimulator.repository.StockQuoteRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Учебный рынок: котировки акций хранятся в БД и двигаются случайным блужданием по расписанию,
 * курсы валют берутся из серверного справочника. Внешние сервисы не вызываются, поэтому всё воспроизводимо.
 * (Структура «котировки + курсы + история» подсказана справочным проектом; код написан заново.)
 */
@Service
public class MarketService {

    public static final String SOURCE_LABEL = "Учебные курсы ORDA (внешний источник недоступен)";
    public static final String STOCKS_NOTE = "Котировки акций учебные: симулятор ORDA, не реальные биржевые цены.";
    private static final int HISTORY_POINTS = 8;

    private record Seed(String symbol, String name, String price, String prevClose) {
    }

    private static final List<Seed> SEEDS = List.of(
            new Seed("AAPL", "Apple", "334.99", "328.73"),
            new Seed("TSLA", "Tesla", "386.94", "376.03"),
            new Seed("NVDA", "NVIDIA", "135.63", "137.77"),
            new Seed("KSPI", "Kaspi.kz", "88.16", "86.61"),
            new Seed("MSFT", "Microsoft", "447.88", "439.20"),
            new Seed("GOOGL", "Alphabet", "278.48", "279.92"));

    private final StockQuoteRepository quoteRepository;
    private final InternationalCatalog catalog;
    private final LiveMarketService live;
    private final BigDecimal rubKzt;
    private final BigDecimal maxMovePercent;

    public MarketService(StockQuoteRepository quoteRepository, InternationalCatalog catalog, LiveMarketService live,
                         @Value("${fx.rub-kzt:5.58}") BigDecimal rubKzt,
                         @Value("${market.max-move-percent:0.6}") BigDecimal maxMovePercent) {
        this.quoteRepository = quoteRepository;
        this.catalog = catalog;
        this.live = live;
        this.rubKzt = rubKzt;
        this.maxMovePercent = maxMovePercent;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void seedQuotes() {
        for (Seed s : SEEDS) {
            if (quoteRepository.existsById(s.symbol())) {
                continue;
            }
            StockQuote q = new StockQuote();
            q.setSymbol(s.symbol());
            q.setName(s.name());
            q.setPrice(new BigDecimal(s.price()));
            q.setPrevClose(new BigDecimal(s.prevClose()));
            q.setHistory(s.prevClose() + "," + s.price());
            q.setUpdatedAt(LocalDateTime.now());
            quoteRepository.save(q);
        }
    }

    /** Один шаг рынка: каждая цена меняется не больше чем на max-move-percent %. */
    @Scheduled(fixedDelayString = "${market.tick-ms:15000}", initialDelayString = "${market.tick-ms:15000}")
    @Transactional
    public void tick() {
        for (StockQuote q : quoteRepository.findAll()) {
            double move = ThreadLocalRandom.current().nextDouble(-1, 1) * maxMovePercent.doubleValue() / 100.0;
            BigDecimal next = q.getPrice().multiply(BigDecimal.valueOf(1 + move)).setScale(2, RoundingMode.HALF_UP)
                    .max(new BigDecimal("0.01"));
            q.setPrice(next);
            List<String> history = new ArrayList<>(Arrays.asList(q.getHistory().split(",")));
            history.add(next.toPlainString());
            while (history.size() > HISTORY_POINTS) {
                history.remove(0);
            }
            q.setHistory(String.join(",", history));
            q.setUpdatedAt(LocalDateTime.now());
            quoteRepository.save(q);
        }
    }

    @Transactional(readOnly = true)
    public List<InvestDtos.Stock> stocks() {
        return quoteRepository.findAll().stream()
                .sorted((a, b) -> Integer.compare(order(a.getSymbol()), order(b.getSymbol())))
                .map(q -> {
                    BigDecimal change = q.getPrice().subtract(q.getPrevClose());
                    BigDecimal pct = q.getPrevClose().signum() == 0 ? BigDecimal.ZERO
                            : change.multiply(BigDecimal.valueOf(100)).divide(q.getPrevClose(), 2, RoundingMode.HALF_UP);
                    return new InvestDtos.Stock(q.getSymbol(), q.getName(), q.getPrice(), change, pct,
                            Arrays.stream(q.getHistory().split(",")).map(BigDecimal::new).toList());
                }).toList();
    }

    @Transactional(readOnly = true)
    public Optional<StockQuote> quote(String symbol) {
        return symbol == null ? Optional.empty() : quoteRepository.findById(symbol.trim().toUpperCase());
    }

    /** Курс к тенге: живой (Нацбанк РК / ExchangeRate), а если источники недоступны — учебный из справочника. */
    public BigDecimal rate(String currency) {
        var liveRates = live.current();
        return switch (currency) {
            case "KZT" -> BigDecimal.ONE;
            case "RUB" -> liveRates.map(LiveMarketService.LiveRates::rubKzt).orElse(rubKzt);
            case "USD" -> liveRates.map(LiveMarketService.LiveRates::usdKzt).orElseGet(() -> catalog.rate(currency));
            case "EUR" -> liveRates.map(LiveMarketService.LiveRates::eurKzt).orElseGet(() -> catalog.rate(currency));
            default -> catalog.rate(currency);
        };
    }

    /** Курсы к тенге, дельта и история за 7 дней (детерминированная по датам, последняя точка — текущий курс). */
    public InvestDtos.Rates rates() {
        BigDecimal usd = rate("USD");
        BigDecimal eur = rate("EUR");
        List<String> labels = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            labels.add(LocalDate.now().minusDays(i).format(DateTimeFormatter.ofPattern("dd.MM")));
        }
        var liveRates = live.current();
        // История: настоящая (Нацбанк РК за 7 дней), если источник её отдал; иначе учебная кривая.
        List<BigDecimal> usdHistory = liveRates.map(LiveMarketService.LiveRates::usdHistory).orElseGet(() -> series(usd, 1));
        List<BigDecimal> eurHistory = liveRates.map(LiveMarketService.LiveRates::eurHistory).orElseGet(() -> series(eur, 2));
        BigDecimal usdDelta = liveRates.map(LiveMarketService.LiveRates::usdDelta).orElseGet(() -> usdHistory.get(6).subtract(usdHistory.get(5)));
        BigDecimal eurDelta = liveRates.map(LiveMarketService.LiveRates::eurDelta).orElseGet(() -> eurHistory.get(6).subtract(eurHistory.get(5)));
        BigDecimal rubDelta = liveRates.map(LiveMarketService.LiveRates::rubDelta).orElse(BigDecimal.ZERO.setScale(2));
        String label = liveRates.map(LiveMarketService.LiveRates::sourceLabel).orElse(SOURCE_LABEL);
        return new InvestDtos.Rates(usd, usdDelta, eur, eurDelta, rate("RUB"), rubDelta,
                eur.divide(usd, 4, RoundingMode.HALF_UP), labels, usdHistory, eurHistory, label, LocalDateTime.now(),
                liveRates.isPresent());
    }

    private static List<BigDecimal> series(BigDecimal current, int salt) {
        List<BigDecimal> out = new ArrayList<>();
        long day = LocalDate.now().toEpochDay();
        for (int i = 6; i >= 0; i--) {
            double wave = Math.sin((day - i) * 1.7 + salt) * 0.004; // до ±0,4 %
            out.add(i == 0 ? current : current.multiply(BigDecimal.valueOf(1 + wave)).setScale(2, RoundingMode.HALF_UP));
        }
        return out;
    }

    private static int order(String symbol) {
        for (int i = 0; i < SEEDS.size(); i++) {
            if (SEEDS.get(i).symbol().equals(symbol)) {
                return i;
            }
        }
        return 99;
    }
}
