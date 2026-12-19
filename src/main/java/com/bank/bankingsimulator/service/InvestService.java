package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.entity.Account;
import com.bank.bankingsimulator.entity.InvestBalance;
import com.bank.bankingsimulator.entity.InvestOperation;
import com.bank.bankingsimulator.entity.StockHolding;
import com.bank.bankingsimulator.entity.StockQuote;
import com.bank.bankingsimulator.entity.Transaction;
import com.bank.bankingsimulator.entity.TransactionStatus;
import com.bank.bankingsimulator.entity.TransactionType;
import com.bank.bankingsimulator.entity.User;
import com.bank.bankingsimulator.repository.AccountRepository;
import com.bank.bankingsimulator.repository.InvestBalanceRepository;
import com.bank.bankingsimulator.repository.InvestOperationRepository;
import com.bank.bankingsimulator.repository.StockHoldingRepository;
import com.bank.bankingsimulator.repository.TransactionRepository;
import com.bank.bankingsimulator.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Инвестиционный счёт: пополнение с банковского счёта, обмен валют, покупка и продажа акций.
 * Каждая операция — одна транзакция БД; суммы BigDecimal (DECIMAL(19,2)), курсы и цены берёт сервер.
 */
@Service
public class InvestService {

    private static final Set<String> CURRENCIES = Set.of("KZT", "USD", "EUR");
    private static final String NO_FUNDS = "Недостаточно средств на инвестиционном счёте";

    private final InvestBalanceRepository balanceRepository;
    private final StockHoldingRepository holdingRepository;
    private final InvestOperationRepository operationRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final MarketService market;
    private final CardService cardService;

    public InvestService(InvestBalanceRepository balanceRepository, StockHoldingRepository holdingRepository,
                         InvestOperationRepository operationRepository, AccountRepository accountRepository,
                         TransactionRepository transactionRepository, UserRepository userRepository,
                         MarketService market, CardService cardService) {
        this.balanceRepository = balanceRepository;
        this.holdingRepository = holdingRepository;
        this.operationRepository = operationRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
        this.market = market;
        this.cardService = cardService;
    }

    // ---------- состояние ----------

    @Transactional(readOnly = true)
    public InvestDtos.State state(Long userId) {
        Map<String, BigDecimal> balances = new LinkedHashMap<>();
        CURRENCIES.stream().sorted().forEach(c -> balances.put(c, BigDecimal.ZERO.setScale(2)));
        balanceRepository.findByUserId(userId).forEach(b -> balances.put(b.getCurrency(), b.getBalance()));
        Map<String, String> names = new LinkedHashMap<>();
        List<InvestDtos.Stock> stocks = market.stocks();
        stocks.forEach(s -> names.put(s.symbol(), s.name()));
        List<InvestDtos.Holding> holdings = holdingRepository.findByUserIdOrderBySymbol(userId).stream()
                .map(h -> new InvestDtos.Holding(h.getSymbol(), names.getOrDefault(h.getSymbol(), h.getSymbol()),
                        h.getQuantity(), h.getAvgPrice())).toList();
        List<InvestDtos.Operation> ops = operationRepository.findTop100ByUserIdOrderByCreatedAtDescIdDesc(userId).stream()
                .map(o -> new InvestDtos.Operation(o.getId(), o.getCreatedAt(), o.getType(), o.getTitle(),
                        o.getSubtitle(), o.getAmount(), o.getCurrency())).toList();
        return new InvestDtos.State(balances, market.rates(), stocks, holdings, ops);
    }

    // ---------- пополнение со счёта банка ----------

    @Transactional
    public InvestDtos.State deposit(Long userId, InvestDtos.DepositRequest r) {
        String currency = currency(r.currency());
        BigDecimal amount = r.amount().setScale(2, RoundingMode.HALF_UP);
        if (amount.signum() <= 0) {
            throw new IllegalArgumentException("Сумма пополнения должна быть больше 0");
        }
        Account source = accountRepository.findById(r.sourceAccountId())
                .orElseThrow(() -> new IllegalArgumentException("Банковский счёт не найден"));
        if (!source.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Этот счёт вам не принадлежит");
        }
        Account from = accountRepository.findByIdForUpdate(source.getId())
                .orElseThrow(() -> new IllegalArgumentException("Банковский счёт не найден"));
        if (!from.isActive()) {
            throw new IllegalArgumentException("Счёт списания заблокирован");
        }
        // Сколько списать в валюте счёта: сумма пополнения → тенге → валюта счёта (с округлением вверх, в пользу банка).
        BigDecimal kzt = amount.multiply(market.rate(currency));
        BigDecimal debit = kzt.divide(market.rate(from.getCurrency()), 2, RoundingMode.UP);
        cardService.assertCanSpend(from, debit, false); // перевод на свой инвестсчёт, дневной лимит не расходуется
        if (from.getBalance().compareTo(debit) < 0) {
            throw new IllegalArgumentException("Недостаточно средств на счёте " + from.getNumber());
        }
        from.setBalance(from.getBalance().subtract(debit));
        accountRepository.save(from);

        Transaction t = new Transaction();
        t.setType(TransactionType.INVEST);
        t.setFromAccount(from);
        t.setAmount(debit);
        t.setStatus(TransactionStatus.COMPLETED);
        t.setDescription("Перевод на инвест-счёт (" + currency + ")");
        transactionRepository.save(t);

        credit(userId, currency, amount);
        operation(userId, "DEPOSIT", "Пополнение", "Инвестиционный счёт " + currency, amount, currency);
        return state(userId);
    }

    // ---------- обмен валют ----------

    @Transactional
    public InvestDtos.ExchangeResult exchange(Long userId, InvestDtos.ExchangeRequest r) {
        String from = currency(r.fromCurrency());
        String to = currency(r.toCurrency());
        if (from.equals(to)) {
            throw new IllegalArgumentException("Выберите разные валюты для обмена");
        }
        BigDecimal amount = r.amount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal received = amount.multiply(market.rate(from)).divide(market.rate(to), 2, RoundingMode.DOWN);
        if (received.signum() <= 0) {
            throw new IllegalArgumentException("Слишком маленькая сумма для конвертации");
        }
        debit(userId, from, amount);
        credit(userId, to, received);
        operation(userId, "EXCHANGE", "Обмен валют", amount.toPlainString() + " " + from + " → " + received.toPlainString() + " " + to,
                received, to);
        return new InvestDtos.ExchangeResult(state(userId), received);
    }

    // ---------- акции ----------

    @Transactional
    public InvestDtos.State trade(Long userId, InvestDtos.TradeRequest r) {
        StockQuote quote = market.quote(r.symbol()).orElseThrow(() -> new IllegalArgumentException("Тикер не найден"));
        int qty = r.quantity();
        String side = r.side().trim().toUpperCase();
        BigDecimal total = quote.getPrice().multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
        lockBalance(userId, "USD"); // блокировка баланса сериализует сделки клиента
        StockHolding holding = holdingRepository.findByUserIdAndSymbol(userId, quote.getSymbol()).orElse(null);
        String subtitle = quote.getSymbol() + " · " + qty + " шт. × " + quote.getPrice().toPlainString() + " $";

        if ("BUY".equals(side)) {
            BigDecimal usd = lockBalance(userId, "USD").getBalance();
            if (usd.compareTo(total) < 0) {
                throw new IllegalArgumentException("Недостаточно USD на инвест-счёте (доступно " + usd.toPlainString() + " $)");
            }
            debit(userId, "USD", total);
            if (holding == null) {
                holding = new StockHolding();
                holding.setUser(userRepository.getReferenceById(userId));
                holding.setSymbol(quote.getSymbol());
                holding.setQuantity(qty);
                holding.setAvgPrice(quote.getPrice());
            } else {
                int newQty = holding.getQuantity() + qty;
                BigDecimal avg = holding.getAvgPrice().multiply(BigDecimal.valueOf(holding.getQuantity())).add(total)
                        .divide(BigDecimal.valueOf(newQty), 2, RoundingMode.HALF_UP);
                holding.setQuantity(newQty);
                holding.setAvgPrice(avg);
            }
            holdingRepository.save(holding);
            operation(userId, "BUY", "Покупка", subtitle, total.negate(), "USD");
        } else if ("SELL".equals(side)) {
            if (holding == null || holding.getQuantity() < qty) {
                throw new IllegalArgumentException("Недостаточно акций " + quote.getSymbol() + " в портфеле");
            }
            credit(userId, "USD", total);
            if (holding.getQuantity() == qty) {
                holdingRepository.delete(holding);
            } else {
                holding.setQuantity(holding.getQuantity() - qty);
                holdingRepository.save(holding);
            }
            operation(userId, "SELL", "Продажа", subtitle, total, "USD");
        } else {
            throw new IllegalArgumentException("Сторона сделки: BUY или SELL");
        }
        return state(userId);
    }

    // ---------- вспомогательное ----------

    private String currency(String value) {
        String c = value == null ? "" : value.trim().toUpperCase();
        if (!CURRENCIES.contains(c)) {
            throw new IllegalArgumentException("Валюта инвестиционного счёта: KZT, USD или EUR");
        }
        return c;
    }

    private InvestBalance lockBalance(Long userId, String currency) {
        return balanceRepository.lock(userId, currency).orElseGet(() -> {
            InvestBalance b = new InvestBalance();
            b.setUser(userRepository.getReferenceById(userId));
            b.setCurrency(currency);
            balanceRepository.saveAndFlush(b);
            return balanceRepository.lock(userId, currency).orElseThrow();
        });
    }

    private void credit(Long userId, String currency, BigDecimal amount) {
        InvestBalance b = lockBalance(userId, currency);
        b.setBalance(b.getBalance().add(amount));
        balanceRepository.save(b);
    }

    private void debit(Long userId, String currency, BigDecimal amount) {
        InvestBalance b = lockBalance(userId, currency);
        if (b.getBalance().compareTo(amount) < 0) {
            throw new IllegalArgumentException(NO_FUNDS + " " + currency + " (доступно " + b.getBalance().toPlainString() + ")");
        }
        b.setBalance(b.getBalance().subtract(amount));
        balanceRepository.save(b);
    }

    private void operation(Long userId, String type, String title, String subtitle, BigDecimal amount, String currency) {
        InvestOperation o = new InvestOperation();
        o.setUser(userRepository.getReferenceById(userId));
        o.setType(type);
        o.setTitle(title);
        o.setSubtitle(subtitle);
        o.setAmount(amount);
        o.setCurrency(currency);
        operationRepository.save(o);
    }
}
