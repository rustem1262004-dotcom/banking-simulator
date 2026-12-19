package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InvestServiceTest extends BankingTestBase {

    @Autowired private InvestService investService;
    @Autowired private MarketService marketService;
    @Autowired private CardService cardService;

    private InvestDtos.State deposit(User u, Account from, String currency, String amount) {
        return investService.deposit(u.getId(), new InvestDtos.DepositRequest(currency, money(amount), from.getId()));
    }

    private BigDecimal price(String symbol) {
        return marketService.quote(symbol).orElseThrow().getPrice();
    }

    @Test
    @DisplayName("Пополнение: тенге списываются со счёта по серверному курсу, на инвестсчёте появляются доллары, есть запись в истории")
    void depositConvertsAtServerRate() {
        User u = user("Анна");
        Account kzt = account(u, "KZT", "500000.00");

        InvestDtos.State s = deposit(u, kzt, "USD", "250.00"); // 250 × 463,02 = 115 755,00 ₸

        assertThat(balance(kzt)).isEqualByComparingTo("384245.00");
        assertThat(s.balances().get("USD")).isEqualByComparingTo("250.00");
        assertThat(s.investTransactions()).extracting(InvestDtos.Operation::type).containsExactly("DEPOSIT");
        assertThat(transactionRepository.findAll()).singleElement().satisfies(t -> {
            assertThat(t.getType()).isEqualTo(TransactionType.INVEST);
            assertThat(t.getAmount()).isEqualByComparingTo("115755.00");
        });
    }

    @Test
    @DisplayName("Пополнение: нехватка средств, чужой счёт, замороженная карта и неверная валюта не меняют балансы")
    void depositRejections() {
        User anna = user("Анна");
        User boris = user("Борис");
        Account small = account(anna, "KZT", "1000.00");
        Account foreign = account(boris, "KZT", "900000.00");

        assertThatThrownBy(() -> deposit(anna, small, "USD", "100.00")).hasMessageContaining("Недостаточно");
        assertThatThrownBy(() -> deposit(anna, foreign, "USD", "10.00")).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> deposit(anna, small, "GBP", "10.00")).hasMessageContaining("KZT, USD или EUR");
        cardService.setStatus(anna.getId(), cardOf(small).getId(), "FROZEN");
        assertThatThrownBy(() -> deposit(anna, small, "KZT", "10.00")).hasMessageContaining("заморожена");

        assertThat(balance(small)).isEqualByComparingTo("1000.00");
        assertThat(balance(foreign)).isEqualByComparingTo("900000.00");
        assertThat(transactionRepository.count()).isZero();
        assertThat(investService.state(anna.getId()).balances().get("USD")).isEqualByComparingTo("0.00");
    }

    @Test
    @DisplayName("Обмен валют: сумма получения считается сервером, при нехватке остатка ничего не меняется")
    void exchange() {
        User u = user("Анна");
        Account kzt = account(u, "KZT", "2000000.00");
        deposit(u, kzt, "KZT", "463020.00");

        InvestDtos.ExchangeResult r = investService.exchange(u.getId(), new InvestDtos.ExchangeRequest("KZT", "USD", money("463020.00")));

        assertThat(r.received()).isEqualByComparingTo("1000.00"); // 463 020 / 463,02
        assertThat(r.invest().balances().get("KZT")).isEqualByComparingTo("0.00");
        assertThat(r.invest().balances().get("USD")).isEqualByComparingTo("1000.00");
        assertThatThrownBy(() -> investService.exchange(u.getId(), new InvestDtos.ExchangeRequest("KZT", "EUR", money("500.00"))))
                .hasMessageContaining("Недостаточно");
        assertThatThrownBy(() -> investService.exchange(u.getId(), new InvestDtos.ExchangeRequest("USD", "USD", money("1.00"))))
                .hasMessageContaining("разные валюты");
        assertThat(investService.state(u.getId()).balances().get("USD")).isEqualByComparingTo("1000.00");
    }

    @Test
    @DisplayName("Покупка и продажа акций: баланс, средняя цена позиции и история считаются точно")
    void buyAndSell() {
        User u = user("Анна");
        Account kzt = account(u, "KZT", "5000000.00");
        deposit(u, kzt, "USD", "2000.00");
        BigDecimal aapl = price("AAPL");

        InvestDtos.State s = investService.trade(u.getId(), new InvestDtos.TradeRequest("AAPL", "BUY", 3));
        BigDecimal spent = aapl.multiply(BigDecimal.valueOf(3));
        assertThat(s.balances().get("USD")).isEqualByComparingTo(new BigDecimal("2000.00").subtract(spent));
        assertThat(s.holdings()).singleElement().satisfies(h -> {
            assertThat(h.symbol()).isEqualTo("AAPL");
            assertThat(h.quantity()).isEqualTo(3);
            assertThat(h.avgBuyPrice()).isEqualByComparingTo(aapl);
        });

        s = investService.trade(u.getId(), new InvestDtos.TradeRequest("AAPL", "SELL", 2));
        assertThat(s.holdings().get(0).quantity()).isEqualTo(1);
        assertThat(s.balances().get("USD")).isEqualByComparingTo(new BigDecimal("2000.00").subtract(aapl));
        s = investService.trade(u.getId(), new InvestDtos.TradeRequest("AAPL", "SELL", 1));
        assertThat(s.holdings()).isEmpty();
        assertThat(s.balances().get("USD")).isEqualByComparingTo("2000.00");
        assertThat(s.investTransactions()).extracting(InvestDtos.Operation::type).containsExactly("SELL", "SELL", "BUY", "DEPOSIT");
    }

    @Test
    @DisplayName("Сделки: нехватка USD, продажа лишнего и неизвестный тикер отклоняются без изменений")
    void tradeRejections() {
        User u = user("Анна");
        Account kzt = account(u, "KZT", "5000000.00");
        deposit(u, kzt, "USD", "100.00");

        assertThatThrownBy(() -> investService.trade(u.getId(), new InvestDtos.TradeRequest("TSLA", "BUY", 1)))
                .hasMessageContaining("Недостаточно USD");
        assertThatThrownBy(() -> investService.trade(u.getId(), new InvestDtos.TradeRequest("AAPL", "SELL", 1)))
                .hasMessageContaining("Недостаточно акций");
        assertThatThrownBy(() -> investService.trade(u.getId(), new InvestDtos.TradeRequest("ZZZZ", "BUY", 1)))
                .hasMessageContaining("Тикер не найден");
        assertThatThrownBy(() -> investService.trade(u.getId(), new InvestDtos.TradeRequest("KSPI", "HOLD", 1)))
                .hasMessageContaining("BUY или SELL");

        InvestDtos.State s = investService.state(u.getId());
        assertThat(s.balances().get("USD")).isEqualByComparingTo("100.00");
        assertThat(s.holdings()).isEmpty();
        assertThat(s.investTransactions()).hasSize(1);
    }

    @Test
    @DisplayName("Рынок: шаг котировок меняет цену не больше чем на 0,6 %, история ограничена, курсы приходят с сервера")
    void marketTick() {
        BigDecimal before = price("MSFT");
        marketService.tick();
        BigDecimal after = price("MSFT");
        assertThat(after.subtract(before).abs()).isLessThanOrEqualTo(before.multiply(new BigDecimal("0.0061")));

        InvestDtos.Rates rates = marketService.rates();
        assertThat(rates.usdKzt()).isEqualByComparingTo("463.02");
        assertThat(rates.usdHistory()).hasSize(7);
        assertThat(rates.usdHistory().get(6)).isEqualByComparingTo(rates.usdKzt());
        assertThat(marketService.stocks()).hasSize(6).allSatisfy(st -> assertThat(st.history().size()).isLessThanOrEqualTo(8));
    }
}
