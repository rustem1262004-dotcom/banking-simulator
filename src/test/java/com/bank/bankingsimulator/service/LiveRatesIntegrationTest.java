package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InternationalQuoteResponse;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Живые курсы в международных переводах и в пересчёте общего баланса. Внешний источник подменён заглушкой:
 * сначала он отдаёт курс Нацбанка, потом «падает», и после истечения кэша (1 с) в силу снова вступает справочник.
 */
@TestPropertySource(properties = {"market.live.enabled=true", "market.live.cache-seconds=1"})
class LiveRatesIntegrationTest extends BankingTestBase {

    @MockitoBean private RatesFetcher fetcher;
    @Autowired private TransferService transferService;
    @Autowired private AccountService accountService;

    private static String nbk(String usd, String eur) {
        return "<rates><item><title>USD</title><description>" + usd + "</description><quant>1</quant><change>0.00</change></item>"
                + "<item><title>EUR</title><description>" + eur + "</description><quant>1</quant><change>0.00</change></item>"
                + "<item><title>RUB</title><description>5.50</description><quant>1</quant><change>0.00</change></item></rates>";
    }

    @Test
    @DisplayName("Курс из живого источника попадает в расчёт международного перевода и в общий баланс; при отказе источника — справочник")
    void liveRateThenFallback() throws Exception {
        Mockito.when(fetcher.get(Mockito.anyString())).thenReturn(nbk("500.00", "600.00"));
        User anna = user("Анна");
        account(anna, "KZT", "1000.00");
        account(anna, "USD", "10.00");
        account(anna, "EUR", "1.00");

        InternationalQuoteResponse live = transferService.quoteInternational("TR", "SWIFT", "USD", money("100000.00"));
        assertThat(live.rate()).isEqualByComparingTo("500.00");
        assertThat(live.foreignAmount()).isEqualByComparingTo("200.00"); // 100 000 ₸ / 500
        var summary = accountService.summary(anna.getId());
        assertThat(summary.ratesLive()).isTrue();
        assertThat(summary.usdKzt()).isEqualByComparingTo("500.00");
        assertThat(summary.totalKzt()).isEqualByComparingTo("6600.00"); // 1 000 + 10 × 500 + 1 × 600
        assertThat(summary.ratesSource()).contains("Нацбанк");

        // источник недоступен: после истечения кэша используются справочные курсы 463,02 / 496,17
        Mockito.when(fetcher.get(Mockito.anyString())).thenThrow(new java.io.IOException("недоступен"));
        Thread.sleep(1200);
        InternationalQuoteResponse fallback = transferService.quoteInternational("TR", "SWIFT", "USD", money("100000.00"));
        assertThat(fallback.rate()).isEqualByComparingTo("463.02");
        var summary2 = accountService.summary(anna.getId());
        assertThat(summary2.ratesLive()).isFalse();
        assertThat(summary2.totalKzt()).isEqualByComparingTo("6126.37"); // 1 000 + 4 630,20 + 496,17
        assertThat(summary2.ratesSource()).contains("Учебные");
    }
}
