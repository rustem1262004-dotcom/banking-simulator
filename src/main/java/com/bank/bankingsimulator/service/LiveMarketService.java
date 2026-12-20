package com.bank.bankingsimulator.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Живые курсы валют к тенге с публичных источников без ключей:
 * 1) Нацбанк РК (официальный курс, RSS) — основной, оттуда же дневное изменение и история за 7 дней;
 * 2) ExchangeRate (open.er-api.com) — запасной, если Нацбанк недоступен.
 * Если недоступны оба или данные выглядят неправдоподобно — {@link #current()} возвращает empty,
 * и MarketService показывает учебные курсы. Результат кэшируется на несколько секунд (market.live.cache-seconds),
 * поэтому внешние сервисы не нагружаются, а браузер никогда не ходит к ним напрямую.
 */
@Service
public class LiveMarketService {

    private static final Logger log = LoggerFactory.getLogger(LiveMarketService.class);
    private static final String NBK_URL = "https://nationalbank.kz/rss/get_rates.cfm?fdate=";
    private static final String ER_URL = "https://open.er-api.com/v6/latest/USD";
    private static final DateTimeFormatter NBK_DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy");
    private static final Pattern ITEM = Pattern.compile("<item>(.*?)</item>", Pattern.DOTALL);

    /** source: NBK или EXCHANGERATE; history* — 7 значений (последнее — сегодня) либо null, если история недоступна. */
    public record LiveRates(BigDecimal usdKzt, BigDecimal eurKzt, BigDecimal rubKzt,
                            BigDecimal usdDelta, BigDecimal eurDelta, BigDecimal rubDelta,
                            String source, String sourceLabel, Instant fetchedAt,
                            List<BigDecimal> usdHistory, List<BigDecimal> eurHistory) {
    }

    private record Cached(Optional<LiveRates> value, long expiresAtMs) {
    }

    private final RatesFetcher fetcher;
    private final boolean enabled;
    private final long ttlMs;
    private final Clock clock;
    private final ObjectMapper mapper = new ObjectMapper();
    private final Map<LocalDate, Map<String, BigDecimal>> nbkByDate = new ConcurrentHashMap<>();
    private volatile Cached cached;

    @Autowired
    public LiveMarketService(RatesFetcher fetcher,
                             @Value("${market.live.enabled:true}") boolean enabled,
                             @Value("${market.live.cache-seconds:10}") long cacheSeconds) {
        this(fetcher, enabled, cacheSeconds, Clock.systemDefaultZone());
    }

    LiveMarketService(RatesFetcher fetcher, boolean enabled, long cacheSeconds, Clock clock) {
        this.fetcher = fetcher;
        this.enabled = enabled;
        this.ttlMs = Math.max(1, cacheSeconds) * 1000;
        this.clock = clock;
    }

    public boolean enabled() {
        return enabled;
    }

    /** Актуальные живые курсы или empty (тогда используется запасной вариант). */
    public Optional<LiveRates> current() {
        if (!enabled) {
            return Optional.empty();
        }
        Cached c = cached;
        long now = clock.millis();
        if (c != null && now < c.expiresAtMs()) {
            return c.value();
        }
        synchronized (this) {
            c = cached;
            if (c != null && clock.millis() < c.expiresAtMs()) {
                return c.value();
            }
            Optional<LiveRates> fresh = load();
            cached = new Cached(fresh, clock.millis() + ttlMs);
            return fresh;
        }
    }

    private Optional<LiveRates> load() {
        try {
            return Optional.of(fromNationalBank());
        } catch (Exception e) {
            log.warn("Нацбанк РК недоступен ({}), пробуем ExchangeRate", e.getMessage());
        }
        try {
            return Optional.of(fromExchangeRate());
        } catch (Exception e) {
            log.warn("ExchangeRate недоступен ({}), используются учебные курсы", e.getMessage());
            return Optional.empty();
        }
    }

    // ---------- Нацбанк РК ----------

    private LiveRates fromNationalBank() throws Exception {
        LocalDate today = LocalDate.now(clock);
        String xml = fetcher.get(NBK_URL + today.format(NBK_DATE));
        Map<String, BigDecimal> rate = new java.util.HashMap<>();
        Map<String, BigDecimal> delta = new java.util.HashMap<>();
        Matcher m = ITEM.matcher(xml);
        while (m.find()) {
            String item = m.group(1);
            String code = tag(item, "title");
            String value = tag(item, "description");
            if (code == null || value == null || !List.of("USD", "EUR", "RUB").contains(code)) {
                continue;
            }
            BigDecimal quant = parse(tag(item, "quant"), BigDecimal.ONE);
            BigDecimal perUnit = new BigDecimal(value.trim()).divide(quant, 4, RoundingMode.HALF_UP);
            rate.put(code, perUnit);
            delta.put(code, parse(tag(item, "change"), BigDecimal.ZERO).divide(quant, 2, RoundingMode.HALF_UP));
        }
        for (String code : List.of("USD", "EUR", "RUB")) {
            check(code, rate.get(code));
        }
        nbkByDate.put(today, Map.of("USD", rate.get("USD"), "EUR", rate.get("EUR")));
        List<BigDecimal> usdHistory = new ArrayList<>();
        List<BigDecimal> eurHistory = new ArrayList<>();
        boolean historyOk = true;
        for (int back = 6; back >= 0; back--) {
            Map<String, BigDecimal> day = back == 0 ? nbkByDate.get(today) : historicalDay(today.minusDays(back));
            if (day == null) {
                historyOk = false;
                break;
            }
            usdHistory.add(day.get("USD").setScale(2, RoundingMode.HALF_UP));
            eurHistory.add(day.get("EUR").setScale(2, RoundingMode.HALF_UP));
        }
        return new LiveRates(scale(rate.get("USD")), scale(rate.get("EUR")), scale(rate.get("RUB")),
                delta.get("USD"), delta.get("EUR"), delta.get("RUB"), "NBK",
                "Нацбанк РК · официальный курс на " + today.format(NBK_DATE), Instant.now(clock),
                historyOk ? usdHistory : null, historyOk ? eurHistory : null);
    }

    /** Курс за прошедшую дату не меняется, поэтому кэшируется навсегда; при ошибке — null (история будет учебной). */
    private Map<String, BigDecimal> historicalDay(LocalDate date) {
        Map<String, BigDecimal> known = nbkByDate.get(date);
        if (known != null) {
            return known;
        }
        try {
            String xml = fetcher.get(NBK_URL + date.format(NBK_DATE));
            Map<String, BigDecimal> day = new java.util.HashMap<>();
            Matcher m = ITEM.matcher(xml);
            while (m.find()) {
                String code = tag(m.group(1), "title");
                String value = tag(m.group(1), "description");
                if (("USD".equals(code) || "EUR".equals(code)) && value != null) {
                    BigDecimal quant = parse(tag(m.group(1), "quant"), BigDecimal.ONE);
                    day.put(code, new BigDecimal(value.trim()).divide(quant, 4, RoundingMode.HALF_UP));
                }
            }
            if (day.size() == 2) {
                check("USD", day.get("USD"));
                check("EUR", day.get("EUR"));
                nbkByDate.put(date, day);
                return day;
            }
        } catch (Exception e) {
            log.debug("История курса НБ РК за {} недоступна: {}", date, e.getMessage());
        }
        return null;
    }

    // ---------- ExchangeRate (запасной) ----------

    private LiveRates fromExchangeRate() throws Exception {
        JsonNode root = mapper.readTree(fetcher.get(ER_URL));
        if (!"success".equals(root.path("result").asText())) {
            throw new IllegalStateException("result != success");
        }
        BigDecimal kzt = root.path("rates").path("KZT").decimalValue();
        BigDecimal eur = root.path("rates").path("EUR").decimalValue();
        BigDecimal rub = root.path("rates").path("RUB").decimalValue();
        if (kzt.signum() <= 0 || eur.signum() <= 0 || rub.signum() <= 0) {
            throw new IllegalStateException("нет нужных валют");
        }
        BigDecimal usdKzt = scale(kzt);
        BigDecimal eurKzt = kzt.divide(eur, 2, RoundingMode.HALF_UP);
        BigDecimal rubKzt = kzt.divide(rub, 4, RoundingMode.HALF_UP).setScale(2, RoundingMode.HALF_UP);
        check("USD", usdKzt);
        check("EUR", eurKzt);
        check("RUB", rubKzt);
        BigDecimal zero = BigDecimal.ZERO.setScale(2);
        return new LiveRates(usdKzt, eurKzt, rubKzt, zero, zero, zero, "EXCHANGERATE",
                "ExchangeRate · рыночный курс (Нацбанк РК недоступен)", Instant.now(clock), null, null);
    }

    // ---------- вспомогательное ----------

    /** Защита от мусора во внешних данных: курс должен быть в разумных пределах. */
    private static void check(String code, BigDecimal value) {
        if (value == null) {
            throw new IllegalStateException("нет курса " + code);
        }
        BigDecimal min = "RUB".equals(code) ? new BigDecimal("0.5") : new BigDecimal("100");
        BigDecimal max = "RUB".equals(code) ? new BigDecimal("50") : new BigDecimal("2000");
        if (value.compareTo(min) < 0 || value.compareTo(max) > 0) {
            throw new IllegalStateException("неправдоподобный курс " + code + ": " + value);
        }
    }

    private static BigDecimal scale(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal parse(String v, BigDecimal fallback) {
        try {
            return v == null || v.isBlank() ? fallback : new BigDecimal(v.trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String tag(String xml, String name) {
        Matcher m = Pattern.compile("<" + name + ">(.*?)</" + name + ">", Pattern.DOTALL).matcher(xml);
        return m.find() ? m.group(1).trim() : null;
    }
}
