package com.bank.bankingsimulator.service;

import com.bank.bankingsimulator.dto.AccountResponse;
import com.bank.bankingsimulator.dto.AiDtos;
import com.bank.bankingsimulator.dto.BudgetResponse;
import com.bank.bankingsimulator.dto.CardResponse;
import com.bank.bankingsimulator.dto.CategoryAmountResponse;
import com.bank.bankingsimulator.dto.DepositResponse;
import com.bank.bankingsimulator.dto.InvestDtos;
import com.bank.bankingsimulator.dto.MonthlyReportResponse;
import com.bank.bankingsimulator.dto.SavingsGoalResponse;
import com.bank.bankingsimulator.repository.SecuritySettingsRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * ORDA AI — помощник по финансам клиента. Вопрос уходит во внешнюю модель (OpenRouter) вместе с обезличенной сводкой
 * данных текущего клиента из БД. Контекст от браузера не используется, чужие данные получить невозможно.
 * Если ключ не задан или модель недоступна, возвращается честное сообщение, а не ответ «под ИИ».
 */
@Service
public class AiAssistantService {

    public static final String MODEL_ID = "claude-haiku";

    private final AccountService accountService;
    private final ReportService reportService;
    private final BudgetService budgetService;
    private final CardService cardService;
    private final SavingsService savingsService;
    private final InvestService investService;
    private final InternationalCatalog catalog;
    private final SecuritySettingsRepository securityRepository;
    private final OpenRouterClient openRouter;

    public AiAssistantService(AccountService accountService, ReportService reportService, BudgetService budgetService,
                              CardService cardService, SavingsService savingsService, InvestService investService,
                              InternationalCatalog catalog, SecuritySettingsRepository securityRepository,
                              OpenRouterClient openRouter) {
        this.openRouter = openRouter;
        this.accountService = accountService;
        this.reportService = reportService;
        this.budgetService = budgetService;
        this.cardService = cardService;
        this.savingsService = savingsService;
        this.investService = investService;
        this.catalog = catalog;
        this.securityRepository = securityRepository;
    }

    public AiDtos.Models models() {
        return new AiDtos.Models(true, List.of(new AiDtos.Model(MODEL_ID, openRouter.configured() ? "ORDA AI · " + openRouter.model() : "ORDA AI · не настроен", openRouter.configured(), false)));
    }

    /** Снимок финансов клиента, собранный на сервере. */
    private record Snapshot(List<AccountResponse> accounts, BigDecimal totalKzt, BigDecimal income, BigDecimal expenses,
                            Map<String, BigDecimal> byCategory, List<BudgetResponse> budgets, List<CardResponse> cards,
                            List<DepositResponse> deposits, List<SavingsGoalResponse> goals, InvestDtos.State invest,
                            BigDecimal portfolioUsd, BigDecimal pnlUsd, boolean twoFactor, boolean pin) {
    }

    /** Ответ клиенту, когда ключа нет или модель не ответила. Локальный движок вместо ИИ не подставляется. */
    public static final String UNAVAILABLE = "Ассистент не настроен или временно недоступен";

    @Transactional(readOnly = true)
    public AiDtos.Reply answer(Long userId, AiDtos.Request request) {
        if (!openRouter.configured()) {
            return new AiDtos.Reply(true, UNAVAILABLE, null);
        }
        boolean en = "en".equalsIgnoreCase(request.lang());
        // Внешней модели уходят только обезличенные суммы и категории (без ФИО, email, паролей, номеров счетов и карт).
        var llm = openRouter.chat(systemPrompt(en), "Данные клиента:\n" + facts(snapshot(userId)) + "\n\nВопрос: " + request.message());
        return llm.map(text -> new AiDtos.Reply(true, text, openRouter.model()))
                .orElseGet(() -> new AiDtos.Reply(true, UNAVAILABLE, null));
    }

    private static String systemPrompt(boolean en) {
        return "Ты ORDA AI — помощник банка ORDA Digital (учебный проект). Отвечай кратко, по делу и только по данным клиента из сообщения; "
                + "не выдумывай цифры, не давай обещаний банка, не называй себя человеком. "
                + (en ? "Answer in English." : "Отвечай на русском языке.");
    }

    /** Обезличенная сводка для внешней модели. */
    private static String facts(Snapshot s) {
        StringBuilder sb = new StringBuilder();
        s.accounts().forEach(a -> sb.append("Счёт ").append(a.name() == null ? "" : a.name()).append(": ")
                .append(money(a.balance(), a.currency())).append("\n"));
        sb.append("Всего в тенге: ").append(money(s.totalKzt(), "KZT")).append("\n");
        sb.append("Месяц: поступления ").append(money(s.income(), "KZT")).append(", расходы ").append(money(s.expenses(), "KZT")).append("\n");
        top(s).forEach(e -> sb.append("Категория ").append(e.getKey()).append(": ").append(money(e.getValue(), "KZT")).append("\n"));
        s.budgets().stream().filter(b -> b.limit() != null && b.limit().signum() > 0).forEach(b ->
                sb.append("Лимит ").append(b.categoryName()).append(": ").append(b.percent()).append("% из ").append(money(b.limit(), "KZT")).append("\n"));
        s.deposits().forEach(d -> sb.append("Вклад ").append(money(d.balance(), "KZT")).append(", ").append(d.annualRate().toPlainString()).append("% годовых\n"));
        s.goals().forEach(g -> sb.append("Цель ").append(g.title()).append(": ").append(money(g.savedAmount(), "KZT")).append(" из ").append(money(g.targetAmount(), "KZT")).append("\n"));
        sb.append("Портфель акций: ").append(money(s.portfolioUsd(), "USD")).append(", результат ").append(money(s.pnlUsd(), "USD")).append("\n");
        sb.append("2FA: ").append(s.twoFactor() ? "включена" : "выключена").append(", PIN: ").append(s.pin() ? "задан" : "не задан");
        return sb.toString();
    }

    // ---------- снимок ----------

    private Snapshot snapshot(Long userId) {
        List<AccountResponse> accounts = accountService.findByUser(userId);
        BigDecimal total = accounts.stream().map(a -> catalog.toKzt(a.currency(), a.balance())).reduce(BigDecimal.ZERO, BigDecimal::add);
        String month = YearMonth.now().toString();
        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expenses = BigDecimal.ZERO;
        Map<String, BigDecimal> byCategory = new LinkedHashMap<>();
        for (AccountResponse a : accounts) {
            if (!"KZT".equals(a.currency()) || "SAVINGS".equals(a.kind())) {
                continue;
            }
            MonthlyReportResponse r = reportService.monthly(userId, a.id(), month);
            income = income.add(r.income());
            expenses = expenses.add(r.expenses());
            for (CategoryAmountResponse c : r.byCategory()) {
                byCategory.merge(c.category() == null ? "Без категории" : c.category(), c.amount(), BigDecimal::add);
            }
        }
        InvestDtos.State invest = investService.state(userId);
        BigDecimal portfolio = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        Map<String, BigDecimal> prices = new LinkedHashMap<>();
        invest.stocks().forEach(st -> prices.put(st.symbol(), st.price()));
        for (InvestDtos.Holding h : invest.holdings()) {
            portfolio = portfolio.add(prices.getOrDefault(h.symbol(), h.avgBuyPrice()).multiply(BigDecimal.valueOf(h.quantity())));
            cost = cost.add(h.avgBuyPrice().multiply(BigDecimal.valueOf(h.quantity())));
        }
        var sec = securityRepository.findById(userId).orElse(null);
        return new Snapshot(accounts, total, income, expenses, byCategory, budgetService.get(userId, month),
                cardService.list(userId), savingsService.deposits(userId), savingsService.goals(userId), invest,
                portfolio, portfolio.subtract(cost), sec != null && sec.isTwoFactorEnabled(), sec != null && sec.isPinEnabled());
    }

    // ---------- вспомогательное ----------

    private static List<Map.Entry<String, BigDecimal>> top(Snapshot s) {
        return s.byCategory().entrySet().stream().filter(e -> e.getValue().signum() > 0)
                .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed()).limit(3).toList();
    }

    static String money(BigDecimal value, String currency) {
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(Locale.ROOT);
        symbols.setGroupingSeparator(' ');
        symbols.setDecimalSeparator(',');
        String text = new DecimalFormat("#,##0.00", symbols).format(value == null ? BigDecimal.ZERO : value);
        return text + " " + switch (currency) {
            case "KZT" -> "₸";
            case "USD" -> "$";
            case "EUR" -> "€";
            default -> currency;
        };
    }
}
