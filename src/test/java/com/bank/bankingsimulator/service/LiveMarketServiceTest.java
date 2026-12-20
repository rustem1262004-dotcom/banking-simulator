package com.bank.bankingsimulator.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

/** Живые курсы: источники подменяются заглушкой, в интернет тесты не ходят. */
class LiveMarketServiceTest extends BankingTestBase {

    @Autowired private MarketService marketService;

    private static String nbk(String usd, String eur, String rub) {
        return "<rates><item><title>USD</title><description>" + usd + "</description><quant>1</quant><change>1.50</change></item>"
                + "<item><title>EUR</title><description>" + eur + "</description><quant>1</quant><change>-0.40</change></item>"
                + "<item><title>RUB</title><description>" + rub + "</description><quant>1</quant><change>0.02</change></item></rates>";
    }

    private static final String ER = "{\"result\":\"success\",\"rates\":{\"USD\":1,\"KZT\":470.5,\"EUR\":0.94,\"RUB\":85.0}}";

    private static class Ticking extends Clock {
        final AtomicLong now = new AtomicLong(Instant.parse("2026-12-20T10:00:00Z").toEpochMilli());
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(now.get()); }
    }

    @Test
    @DisplayName("Нацбанк РК: курсы и дневное изменение разобраны, история за 7 дней собрана, результат кэшируется на TTL")
    void nationalBankAndCache() {
        List<String> calls = new ArrayList<>();
        Ticking clock = new Ticking();
        LiveMarketService service = new LiveMarketService(url -> { calls.add(url); return nbk("470.10", "500.25", "5.40"); }, true, 10, clock);

        var rates = service.current().orElseThrow();
        assertThat(rates.source()).isEqualTo("NBK");
        assertThat(rates.usdKzt()).isEqualByComparingTo("470.10");
        assertThat(rates.eurKzt()).isEqualByComparingTo("500.25");
        assertThat(rates.rubKzt()).isEqualByComparingTo("5.40");
        assertThat(rates.usdDelta()).isEqualByComparingTo("1.50");
        assertThat(rates.usdHistory()).hasSize(7);
        assertThat(rates.sourceLabel()).contains("Нацбанк РК");

        int afterFirst = calls.size();
        service.current();
        service.current();
        assertThat(calls).hasSize(afterFirst); // внутри TTL внешний источник не вызывается

        clock.now.addAndGet(11_000);
        service.current();
        assertThat(calls.size()).isGreaterThan(afterFirst); // после TTL курс запрошен заново
    }

    @Test
    @DisplayName("Если Нацбанк недоступен, курс берётся с ExchangeRate; история в этом случае недоступна")
    void exchangeRateFallback() {
        LiveMarketService service = new LiveMarketService(url -> {
            if (url.contains("nationalbank")) {
                throw new java.io.IOException("timeout");
            }
            return ER;
        }, true, 10, new Ticking());

        var rates = service.current().orElseThrow();
        assertThat(rates.source()).isEqualTo("EXCHANGERATE");
        assertThat(rates.usdKzt()).isEqualByComparingTo("470.50");
        assertThat(rates.eurKzt()).isEqualByComparingTo(new BigDecimal("470.5").divide(new BigDecimal("0.94"), 2, java.math.RoundingMode.HALF_UP));
        assertThat(rates.usdHistory()).isNull();
    }

    @Test
    @DisplayName("Недоступны оба источника или данные неправдоподобны — живых курсов нет (останутся учебные)")
    void bothDownOrGarbage() {
        assertThat(new LiveMarketService(url -> { throw new java.io.IOException("down"); }, true, 10, new Ticking()).current()).isEmpty();
        // мусор в обоих источниках: USD = 5 тенге и «result: error»
        LiveMarketService garbage = new LiveMarketService(url -> url.contains("nationalbank") ? nbk("5.00", "500", "5") : "{\"result\":\"error\"}", true, 10, new Ticking());
        assertThat(garbage.current()).isEmpty();
        assertThat(new LiveMarketService(url -> nbk("470", "500", "5"), false, 10, new Ticking()).current()).isEmpty();
    }

    @Test
    @DisplayName("MarketService без живых данных показывает учебные курсы и честную подпись, акции подписаны как учебные")
    void marketServiceFallback() {
        var rates = marketService.rates();
        assertThat(rates.live()).isFalse();
        assertThat(rates.sourceLabel()).contains("Учебные");
        assertThat(rates.usdKzt()).isEqualByComparingTo("463.02");
        assertThat(MarketService.STOCKS_NOTE).contains("учебные");
    }
}
