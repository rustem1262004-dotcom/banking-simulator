package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InternationalCountryResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Справочник направлений международных переводов, курсов и тарифов. Все цифры считает только сервер;
 * фронтенд лишь показывает ответ /api/transfers/international/quote. Деньги — BigDecimal, два знака.
 * (Идея коридоров «страна → процент комиссии → минимум» взята из справочного проекта AI Studio, код написан заново.)
 */
@Component
public class InternationalCatalog {

    public static final String SWIFT = "SWIFT";
    public static final String VISA_DIRECT = "VISA_DIRECT";

    public record Corridor(String code, String nameRu, String nameKk, String nameEn, String defaultCurrency,
                           String sampleSwift, BigDecimal swiftPercent, BigDecimal visaPercent,
                           boolean instant, String eta) {
    }

    public record Quote(Corridor corridor, String rail, String currency, BigDecimal amount, BigDecimal fee,
                        BigDecimal total, BigDecimal rate, BigDecimal foreignAmount) {
    }

    private static Corridor c(String code, String ru, String kk, String en, String cur, String swift,
                              String swiftPct, String visaPct, boolean instant, String eta) {
        return new Corridor(code, ru, kk, en, cur, swift, new BigDecimal(swiftPct), new BigDecimal(visaPct), instant, eta);
    }

    private static final List<Corridor> CORRIDORS = List.of(
            c("UZ", "Узбекистан", "Өзбекстан", "Uzbekistan", "USD", "NBFAUZ2X", "1.00", "0.80", true, "Мгновенно"),
            c("KG", "Кыргызстан", "Қырғызстан", "Kyrgyzstan", "USD", "DEMIKG22", "1.00", "0.80", true, "Мгновенно"),
            c("RU", "Россия", "Ресей", "Russia", "USD", "SABRRUMM", "1.50", "1.20", false, "1–2 раб. дня"),
            c("AZ", "Азербайджан", "Әзірбайжан", "Azerbaijan", "USD", "IBAZAZ2X", "1.20", "1.00", false, "1 раб. день"),
            c("GE", "Грузия", "Грузия", "Georgia", "USD", "TBCBGE22", "1.20", "1.00", false, "1 раб. день"),
            c("TR", "Турция", "Түркия", "Turkey", "USD", "TCZBTR2A", "1.50", "1.20", false, "1–2 раб. дня"),
            c("AE", "ОАЭ", "БАӘ", "UAE", "USD", "EBILAEAD", "1.50", "1.20", false, "1–2 раб. дня"),
            c("US", "США", "АҚШ", "United States", "USD", "CHASUS33", "1.50", "1.20", false, "1–3 раб. дня"),
            c("CA", "Канада", "Канада", "Canada", "USD", "ROYCCAT2", "1.50", "1.20", false, "1–3 раб. дня"),
            c("DE", "Германия / SEPA", "Германия / SEPA", "Germany / SEPA", "EUR", "DEUTDEFF", "1.30", "1.10", false, "1–2 раб. дня"),
            c("GB", "Великобритания", "Ұлыбритания", "United Kingdom", "EUR", "BARCGB22", "1.50", "1.20", false, "1–2 раб. дня"),
            c("FR", "Франция", "Франция", "France", "EUR", "BNPAFRPP", "1.30", "1.10", false, "1–2 раб. дня"),
            c("IT", "Италия", "Италия", "Italy", "EUR", "UNCRITMM", "1.30", "1.10", false, "1–2 раб. дня"),
            c("ES", "Испания", "Испания", "Spain", "EUR", "BSCHESMM", "1.30", "1.10", false, "1–2 раб. дня"),
            c("PL", "Польша", "Польша", "Poland", "EUR", "BPKOPLPW", "1.30", "1.10", false, "1–2 раб. дня"),
            c("NL", "Нидерланды", "Нидерланды", "Netherlands", "EUR", "INGBNL2A", "1.30", "1.10", false, "1–2 раб. дня"),
            c("CH", "Швейцария", "Швейцария", "Switzerland", "EUR", "UBSWCHZH", "1.50", "1.20", false, "1–3 раб. дня"),
            c("KR", "Южная Корея", "Оңтүстік Корея", "South Korea", "USD", "KOEXKRSE", "1.50", "1.20", false, "1–3 раб. дня"),
            c("CN", "Китай", "Қытай", "China", "USD", "BKCHCNBJ", "1.50", "1.20", false, "1–3 раб. дня"),
            c("JP", "Япония", "Жапония", "Japan", "USD", "BOTKJPJT", "1.50", "1.20", false, "1–3 раб. дня"),
            c("IN", "Индия", "Үндістан", "India", "USD", "SBININBB", "1.50", "1.20", false, "1–3 раб. дня"),
            c("SG", "Сингапур", "Сингапур", "Singapore", "USD", "DBSSSGSG", "1.50", "1.20", false, "1–2 раб. дня"));

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    /** Справочные курсы: используются, когда живой источник (LiveMarketService) недоступен. */
    private final Map<String, BigDecimal> rates = new LinkedHashMap<>();
    private final LiveMarketService live;
    private final BigDecimal swiftMin;
    private final BigDecimal visaMin;
    private final BigDecimal minAmount;
    private final BigDecimal maxAmount;

    public InternationalCatalog(LiveMarketService live,
                                @Value("${fx.usd-kzt:463.02}") BigDecimal usd,
                                @Value("${fx.eur-kzt:496.17}") BigDecimal eur,
                                @Value("${fee.international.swift.min:3500}") BigDecimal swiftMin,
                                @Value("${fee.international.visa.min:1500}") BigDecimal visaMin,
                                @Value("${transfer.international.min:5000}") BigDecimal minAmount,
                                @Value("${transfer.international.max:10000000}") BigDecimal maxAmount) {
        this.live = live;
        rates.put("USD", usd);
        rates.put("EUR", eur);
        this.swiftMin = swiftMin;
        this.visaMin = visaMin;
        this.minAmount = minAmount.setScale(2, RoundingMode.HALF_UP);
        this.maxAmount = maxAmount.setScale(2, RoundingMode.HALF_UP);
    }

    public List<InternationalCountryResponse> countries() {
        return CORRIDORS.stream()
                .map(x -> new InternationalCountryResponse(x.code(), x.nameRu(), x.nameKk(), x.nameEn(),
                        x.defaultCurrency(), x.sampleSwift(), x.swiftPercent(), x.visaPercent(), x.instant(), x.eta()))
                .toList();
    }

    public Optional<Corridor> find(String code) {
        if (code == null) {
            return Optional.empty();
        }
        String normalized = code.trim().toUpperCase();
        return CORRIDORS.stream().filter(x -> x.code().equals(normalized)).findFirst();
    }

    /**
     * Курс USD или EUR к тенге: живой (Нацбанк РК, запасной ExchangeRate), а если источники недоступны —
     * справочный из настроек (fx.usd-kzt / fx.eur-kzt). Другая валюта — ошибка.
     */
    public BigDecimal rate(String currency) {
        BigDecimal fallback = rates.get(currency);
        if (fallback == null) {
            throw new IllegalArgumentException("Валюта не поддерживается: " + currency);
        }
        return live.current()
                .map(l -> "USD".equals(currency) ? l.usdKzt() : l.eurKzt())
                .orElse(fallback);
    }

    public boolean ratesLive() {
        return live.current().isPresent();
    }

    public String ratesSource() {
        return live.current().map(LiveMarketService.LiveRates::sourceLabel).orElse(MarketService.SOURCE_LABEL);
    }

    /** Пересчёт суммы в тенге по серверному курсу (для админ-сводок); неизвестная валюта даёт 0. */
    public BigDecimal toKzt(String currency, BigDecimal amount) {
        if (amount == null) {
            return BigDecimal.ZERO;
        }
        if ("KZT".equals(currency)) {
            return amount;
        }
        return rates.containsKey(currency) ? amount.multiply(rate(currency)).setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
    }

    public BigDecimal minAmount() {
        return minAmount;
    }

    public BigDecimal maxAmount() {
        return maxAmount;
    }

    public Quote quote(String countryCode, String rail, String currency, BigDecimal amount) {
        Corridor corridor = find(countryCode)
                .orElseThrow(() -> new IllegalArgumentException("Страна получателя не поддерживается"));
        String normalizedRail = rail == null ? "" : rail.trim().toUpperCase();
        if (!SWIFT.equals(normalizedRail) && !VISA_DIRECT.equals(normalizedRail)) {
            throw new IllegalArgumentException("Канал перевода: SWIFT или VISA_DIRECT");
        }
        String cur = currency == null ? corridor.defaultCurrency() : currency.trim().toUpperCase();
        if (!rates.containsKey(cur)) {
            throw new IllegalArgumentException("Валюта получения не поддерживается: USD или EUR");
        }
        BigDecimal rate = rate(cur);
        if (amount == null || amount.signum() <= 0) {
            throw new IllegalArgumentException("Сумма перевода должна быть больше 0");
        }
        BigDecimal sum = amount.setScale(2, RoundingMode.HALF_UP);
        BigDecimal percent = SWIFT.equals(normalizedRail) ? corridor.swiftPercent() : corridor.visaPercent();
        BigDecimal minimum = SWIFT.equals(normalizedRail) ? swiftMin : visaMin;
        BigDecimal fee = sum.multiply(percent).divide(HUNDRED, 2, RoundingMode.HALF_UP)
                .max(minimum).setScale(2, RoundingMode.HALF_UP);
        BigDecimal foreign = sum.divide(rate, 2, RoundingMode.HALF_UP);
        return new Quote(corridor, normalizedRail, cur, sum, fee, sum.add(fee), rate, foreign);
    }
}
