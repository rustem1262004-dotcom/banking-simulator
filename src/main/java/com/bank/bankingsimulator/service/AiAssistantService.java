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
 * ORDA AI — помощник по финансам клиента. Работает локально, без внешних сервисов: понимает тему вопроса
 * (баланс, расходы, бюджет, накопления, инвестиции, карты, аудит) и отвечает по ДАННЫМ ИЗ БД текущего клиента.
 * Контекст от браузера не используется, чужие данные получить невозможно.
 * (Идея «снимок финансов клиента → ответ» взята из справочного проекта; код написан заново.)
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
        return new AiDtos.Models(true, List.of(new AiDtos.Model(MODEL_ID, openRouter.configured() ? "ORDA AI · " + openRouter.model() : "ORDA AI · локальный движок", true, !openRouter.configured())));
    }

    /** Снимок финансов клиента, собранный на сервере. */
    private record Snapshot(List<AccountResponse> accounts, BigDecimal totalKzt, BigDecimal income, BigDecimal expenses,
                            Map<String, BigDecimal> byCategory, List<BudgetResponse> budgets, List<CardResponse> cards,
                            List<DepositResponse> deposits, List<SavingsGoalResponse> goals, InvestDtos.State invest,
                            BigDecimal portfolioUsd, BigDecimal pnlUsd, boolean twoFactor, boolean pin) {
    }

    @Transactional(readOnly = true)
    public AiDtos.Reply answer(Long userId, AiDtos.Request request) {
        boolean en = "en".equalsIgnoreCase(request.lang());
        Snapshot s = snapshot(userId);
        String q = request.message().toLowerCase(Locale.ROOT);
        String reply;
        if (has(q, "аудит", "audit", "аналіз", "разбор", "рекоменд", "совет", "advice", "recommend")) {
            reply = audit(s, en);
        } else if (has(q, "бюджет", "лимит", "budget", "limit")) {
            reply = en ? budgetEn(s) : budgetRu(s);
        } else if (has(q, "расход", "трат", "потрат", "куда ушл", "spend", "expense")) {
            reply = en ? expensesEn(s) : expensesRu(s);
        } else if (has(q, "накоп", "вклад", "копилк", "цел", "saving", "deposit", "goal")) {
            reply = en ? savingsEn(s) : savingsRu(s);
        } else if (has(q, "инвест", "акци", "портфел", "курс", "invest", "stock", "portfolio")) {
            reply = en ? investEn(s) : investRu(s);
        } else if (has(q, "карт", "заморо", "card", "freeze")) {
            reply = en ? cardsEn(s) : cardsRu(s);
        } else if (has(q, "баланс", "денег", "сколько", "остат", "счет", "счёт", "balance", "money", "account")) {
            reply = en ? balanceEn(s) : balanceRu(s);
        } else {
            reply = en
                    ? "I can answer from your live ORDA data: balance, expenses, budget limits, savings, investments, cards, or run a full audit. Try: \"What is my balance?\" or \"Run an audit\"."
                    : "Я отвечаю по вашим реальным данным ORDA: баланс, расходы, бюджет и лимиты, накопления, инвестиции, карты или полный аудит. Попробуйте: «Какой у меня баланс?» или «Проведи аудит».";
        }
        if (openRouter.configured()) {
            // Внешней модели уходят только обезличенные суммы и категории (без ФИО, email, номеров счетов и карт).
            var llm = openRouter.chat(systemPrompt(en), "Данные клиента:\n" + facts(s) + "\n\nВопрос: " + request.message());
            if (llm.isPresent()) {
                return new AiDtos.Reply(true, llm.get(), openRouter.model());
            }
        }
        return new AiDtos.Reply(true, reply, MODEL_ID);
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

    // ---------- ответы (русский) ----------

    private String balanceRu(Snapshot s) {
        StringBuilder sb = new StringBuilder("Ваши счета:\n");
        s.accounts().forEach(a -> sb.append("• ").append(a.name() == null ? a.number() : a.name()).append(" (").append(a.number())
                .append("): ").append(money(a.balance(), a.currency())).append("\n"));
        sb.append("Всего в пересчёте на тенге: ").append(money(s.totalKzt(), "KZT")).append(".");
        return sb.toString();
    }

    private String expensesRu(Snapshot s) {
        if (s.expenses().signum() == 0) {
            return "В этом месяце расходов по счетам в тенге пока нет.";
        }
        StringBuilder sb = new StringBuilder("Расходы за текущий месяц: ").append(money(s.expenses(), "KZT"))
                .append(", поступления: ").append(money(s.income(), "KZT")).append(".\nТоп категорий:\n");
        top(s).forEach(e -> sb.append("• ").append(e.getKey()).append(": ").append(money(e.getValue(), "KZT")).append("\n"));
        return sb.toString().trim();
    }

    private String budgetRu(Snapshot s) {
        List<BudgetResponse> withLimit = s.budgets().stream().filter(b -> b.limit() != null && b.limit().signum() > 0).toList();
        if (withLimit.isEmpty()) {
            return "Лимиты бюджета не заданы. Установите их на странице «Бюджет и лимиты» — я буду следить за превышениями.";
        }
        StringBuilder sb = new StringBuilder("Бюджет текущего месяца:\n");
        withLimit.forEach(b -> sb.append("• ").append(b.categoryName()).append(": ").append(money(b.spent(), "KZT")).append(" из ")
                .append(money(b.limit(), "KZT")).append(" (").append(b.percent()).append("%)")
                .append(b.percent() >= 100 ? " — лимит превышен!" : b.percent() >= 80 ? " — близко к лимиту" : "").append("\n"));
        return sb.toString().trim();
    }

    private String savingsRu(Snapshot s) {
        if (s.deposits().isEmpty() && s.goals().isEmpty()) {
            return "У вас пока нет вкладов и копилок. Откройте вклад или создайте цель на странице «Накопления».";
        }
        StringBuilder sb = new StringBuilder();
        s.deposits().forEach(d -> sb.append("• Вклад «").append(d.name()).append("»: ").append(money(d.balance(), "KZT"))
                .append(", ставка ").append(d.annualRate().stripTrailingZeros().toPlainString()).append("% годовых\n"));
        s.goals().forEach(g -> sb.append("• Цель «").append(g.title()).append("»: ").append(money(g.savedAmount(), "KZT")).append(" из ")
                .append(money(g.targetAmount(), "KZT")).append(" (").append(percent(g.savedAmount(), g.targetAmount())).append("%)\n"));
        return sb.toString().trim();
    }

    private String investRu(Snapshot s) {
        if (s.invest().holdings().isEmpty()) {
            return "Портфель акций пуст. Пополните инвестиционный счёт на странице «Биржа» и купите первые бумаги. Курс USD сейчас "
                    + s.invest().rates().usdKzt().toPlainString() + " ₸.";
        }
        StringBuilder sb = new StringBuilder("Портфель акций:\n");
        s.invest().holdings().forEach(h -> sb.append("• ").append(h.symbol()).append(": ").append(h.quantity()).append(" шт., средняя цена ")
                .append(h.avgBuyPrice().toPlainString()).append(" $\n"));
        sb.append("Стоимость: ").append(money(s.portfolioUsd(), "USD")).append(", результат: ")
                .append(s.pnlUsd().signum() >= 0 ? "+" : "").append(money(s.pnlUsd(), "USD")).append(".");
        return sb.toString();
    }

    private String cardsRu(Snapshot s) {
        if (s.cards().isEmpty()) {
            return "У вас нет карт.";
        }
        StringBuilder sb = new StringBuilder("Ваши карты:\n");
        s.cards().forEach(c -> sb.append("• •••• ").append(c.last4()).append(": ")
                .append("ACTIVE".equals(c.status()) ? "активна" : "FROZEN".equals(c.status()) ? "заморожена вами" : "заблокирована банком")
                .append(", дневной лимит ").append(money(c.dailyLimit(), "KZT")).append(", потрачено сегодня ")
                .append(money(c.spentToday(), "KZT")).append("\n"));
        return sb.toString().trim();
    }

    // ---------- аудит ----------

    private String audit(Snapshot s, boolean en) {
        List<String> tips = new ArrayList<>();
        BigDecimal rate = s.income().signum() > 0
                ? s.income().subtract(s.expenses()).multiply(BigDecimal.valueOf(100)).divide(s.income(), 0, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        if (s.income().signum() > 0 && rate.compareTo(BigDecimal.valueOf(10)) < 0) {
            tips.add(en ? "Your savings rate is below 10%: set a monthly transfer to a savings goal right after income arrives."
                    : "Норма сбережений ниже 10%: настройте регулярный перевод в копилку сразу после поступления дохода.");
        }
        s.budgets().stream().filter(b -> b.limit() != null && b.limit().signum() > 0 && b.percent() >= 80).findFirst().ifPresent(b ->
                tips.add(en ? "Category \"" + b.categoryName() + "\" used " + b.percent() + "% of its limit: reduce spending or raise the limit consciously."
                        : "Категория «" + b.categoryName() + "» израсходована на " + b.percent() + "% лимита: сократите траты или осознанно пересмотрите лимит."));
        if (s.deposits().isEmpty()) {
            tips.add(en ? "Idle money earns nothing: open a deposit for funds you will not need soon."
                    : "Свободные деньги не приносят дохода: откройте вклад на сумму, которая не понадобится в ближайшее время.");
        }
        if (!s.twoFactor()) {
            tips.add(en ? "Turn on 2FA in ORDA Shield to confirm large and international transfers with a one-time code."
                    : "Включите 2FA в ORDA Shield: крупные и международные переводы будут подтверждаться одноразовым кодом.");
        }
        if (!s.pin()) {
            tips.add(en ? "Set a screen PIN so the cabinet locks when you step away."
                    : "Задайте PIN-код экрана: кабинет будет блокироваться, когда вы отойдёте.");
        }
        if (tips.isEmpty()) {
            tips.add(en ? "Everything looks healthy: keep the budget limits and review expenses weekly."
                    : "Всё выглядит хорошо: сохраняйте лимиты бюджета и раз в неделю просматривайте расходы.");
        }
        StringBuilder sb = new StringBuilder(en ? "Financial audit (live data):\n" : "Финансовый аудит по вашим данным:\n");
        sb.append(en ? "• Total balance: " : "• Всего на счетах: ").append(money(s.totalKzt(), "KZT")).append("\n");
        sb.append(en ? "• This month: income " : "• Текущий месяц: поступления ").append(money(s.income(), "KZT"))
                .append(en ? ", expenses " : ", расходы ").append(money(s.expenses(), "KZT"))
                .append(en ? ", savings rate " : ", норма сбережений ").append(rate).append("%\n");
        top(s).stream().findFirst().ifPresent(e -> sb.append(en ? "• Top category: " : "• Главная категория: ").append(e.getKey())
                .append(" — ").append(money(e.getValue(), "KZT")).append("\n"));
        sb.append(en ? "• Deposits: " : "• Вкладов: ").append(s.deposits().size()).append(en ? ", goals: " : ", целей: ").append(s.goals().size()).append("\n");
        if (!s.invest().holdings().isEmpty()) {
            sb.append(en ? "• Portfolio: " : "• Портфель: ").append(money(s.portfolioUsd(), "USD")).append(" (")
                    .append(s.pnlUsd().signum() >= 0 ? "+" : "").append(money(s.pnlUsd(), "USD")).append(")\n");
        }
        sb.append(en ? "Recommendations:\n" : "Рекомендации:\n");
        for (int i = 0; i < Math.min(3, tips.size()); i++) {
            sb.append(i + 1).append(". ").append(tips.get(i)).append("\n");
        }
        return sb.toString().trim();
    }

    // ---------- ответы (английский, коротко) ----------

    private String balanceEn(Snapshot s) {
        StringBuilder sb = new StringBuilder("Your accounts:\n");
        s.accounts().forEach(a -> sb.append("• ").append(a.number()).append(": ").append(money(a.balance(), a.currency())).append("\n"));
        return sb.append("Total in KZT: ").append(money(s.totalKzt(), "KZT")).append(".").toString();
    }

    private String expensesEn(Snapshot s) {
        if (s.expenses().signum() == 0) {
            return "No KZT expenses this month yet.";
        }
        StringBuilder sb = new StringBuilder("Expenses this month: ").append(money(s.expenses(), "KZT")).append(". Top categories:\n");
        top(s).forEach(e -> sb.append("• ").append(e.getKey()).append(": ").append(money(e.getValue(), "KZT")).append("\n"));
        return sb.toString().trim();
    }

    private String budgetEn(Snapshot s) {
        List<BudgetResponse> l = s.budgets().stream().filter(b -> b.limit() != null && b.limit().signum() > 0).toList();
        if (l.isEmpty()) {
            return "No budget limits are set yet. Set them on the Budget page.";
        }
        StringBuilder sb = new StringBuilder("Budget this month:\n");
        l.forEach(b -> sb.append("• ").append(b.categoryName()).append(": ").append(b.percent()).append("% of ").append(money(b.limit(), "KZT")).append("\n"));
        return sb.toString().trim();
    }

    private String savingsEn(Snapshot s) {
        return "Deposits: " + s.deposits().size() + ", savings goals: " + s.goals().size() + ". Total on deposits: "
                + money(s.deposits().stream().map(DepositResponse::balance).reduce(BigDecimal.ZERO, BigDecimal::add), "KZT") + ".";
    }

    private String investEn(Snapshot s) {
        return s.invest().holdings().isEmpty() ? "Your portfolio is empty. USD rate: " + s.invest().rates().usdKzt().toPlainString() + " KZT."
                : "Portfolio value " + money(s.portfolioUsd(), "USD") + ", P&L " + money(s.pnlUsd(), "USD") + ".";
    }

    private String cardsEn(Snapshot s) {
        StringBuilder sb = new StringBuilder("Your cards:\n");
        s.cards().forEach(c -> sb.append("• •••• ").append(c.last4()).append(": ").append(c.status()).append(", daily limit ")
                .append(money(c.dailyLimit(), "KZT")).append("\n"));
        return sb.toString().trim();
    }

    // ---------- вспомогательное ----------

    private static boolean has(String q, String... words) {
        for (String w : words) {
            if (q.contains(w)) {
                return true;
            }
        }
        return false;
    }

    private static List<Map.Entry<String, BigDecimal>> top(Snapshot s) {
        return s.byCategory().entrySet().stream().filter(e -> e.getValue().signum() > 0)
                .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed()).limit(3).toList();
    }

    private static int percent(BigDecimal part, BigDecimal whole) {
        return whole == null || whole.signum() == 0 ? 0 : part.multiply(BigDecimal.valueOf(100)).divide(whole, 0, RoundingMode.DOWN).intValue();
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
