package com.bank.bankingsimulator.controller;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/bank-pages")
public class BankPageController {

    private record Text(String ru, String kk, String en) {
        String get(String lang) {
            return switch (lang.toUpperCase(Locale.ROOT)) {
                case "KZ", "KK" -> kk;
                case "EN" -> en;
                default -> ru;
            };
        }
    }

    private record Service(String route, Text title, Text keywords) {
        boolean matches(String query) {
            String searchable = String.join(" ",
                    title.ru(), title.kk(), title.en(),
                    keywords.ru(), keywords.kk(), keywords.en());

            return searchable.toLowerCase(Locale.ROOT).contains(query);
        }
    }

    private record Rate(String currency, String buy, String sell) {}

    private static final List<Service> SERVICES = List.of(
            new Service("mybank",
                    new Text("Карты и счета", "Карталар мен шоттар", "Cards and accounts"),
                    new Text("карта баланс реквизиты", "карта қалдық", "card balance details")),
            new Service("transfer",
                    new Text("Переводы", "Аударымдар", "Transfers"),
                    new Text("перевод отправить деньги", "ақша аудару", "send money")),
            new Service("payments",
                    new Text("Платежи", "Төлемдер", "Payments"),
                    new Text("оплата телефон интернет", "телефон төлеу", "pay phone internet")),
            new Service("savings",
                    new Text("Депозит", "Депозит", "Savings"),
                    new Text("накопления вклад депозит", "жинақ салым", "savings deposit")),
            new Service("lending",
                    new Text("Кредитование", "Несиелер", "Loans"),
                    new Text("ипотека автокредит рефинансирование", "ипотека автонесие", "mortgage car loan")),
            new Service("stocks",
                    new Text("Биржа и акции", "Биржа және акциялар", "Stocks & exchange"),
                    new Text("биржа ценные бумаги apple tesla nvidia kaspi",
                            "биржа бағалы қағаздар apple tesla nvidia kaspi",
                            "stock exchange shares apple tesla nvidia kaspi")),
            new Service("offers",
                    new Text("Спецпредложения", "Науқандар", "Offers"),
                    new Text("выгодные предложения рефинансирование", "ұсыныстар", "promotions")),
            new Service("rates",
                    new Text("Курсы валют", "Валюта бағамдары", "Exchange rates"),
                    new Text("доллар евро обмен", "доллар еуро айырбас", "dollar euro exchange")),
            new Service("reports",
                    new Text("Аналитика", "Талдау", "Analytics"),
                    new Text("расходы доходы отчёт", "шығыстар кірістер", "expenses income report")),
            new Service("history",
                    new Text("История операций", "Операциялар тарихы", "History"),
                    new Text("история выписка", "тарих үзінді", "history statement")),
            new Service("branches",
                    new Text("Филиалы", "Филиалдар", "Branches"),
                    new Text("Актау адрес контакты поддержка", "Ақтау мекенжай байланыс", "Aktau address support"))
    );

    // Фиксированные значения для демонстрации в учебном проекте.
    private static final List<Rate> DEMO_RATES = List.of(
            new Rate("USD", "500,00 ₸", "505,00 ₸"),
            new Rate("EUR", "540,00 ₸", "548,00 ₸")
    );

    @GetMapping(value = "/services", produces = MediaType.TEXT_HTML_VALUE)
    public String services(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "RU") String lang) {

        String query = q.strip().toLowerCase(Locale.ROOT);
        StringBuilder html = new StringBuilder();

        for (Service service : SERVICES) {
            if (service.matches(query)) {
                html.append(routeButton(service.route(), service.title().get(lang)));
            }
        }

        if (html.isEmpty()) {
            return "<p>" + new Text(
                    "Услуга не найдена. Попробуйте другое слово.",
                    "Қызмет табылмады. Басқа сөз енгізіңіз.",
                    "No service found. Try another word."
            ).get(lang) + "</p>";
        }

        return html.toString();
    }

    @GetMapping(value = "/about", produces = MediaType.TEXT_HTML_VALUE)
    public String about(@RequestParam(defaultValue = "RU") String lang) {
        return """
                <main class="page orda-public">
                  <section class="orda-hero">
                    <h1>ORDA Bank</h1>
                    <p>%s</p>
                  </section>

                  <section class="card">
                    <h2>%s</h2>
                    <div class="orda-service-list">%s</div>
                  </section>

                  <section class="card">
                    <h2>%s</h2>
                    <h3>%s</h3>
                    <p>%s</p>
                    %s
                  </section>
                </main>
                """.formatted(
                new Text("Учебный цифровой банк в Актау",
                        "Ақтаудағы оқу цифрлық банкі",
                        "An educational digital bank in Aktau").get(lang),
                new Text("Наши услуги", "Біздің қызметтер", "Our services").get(lang),
                services("", lang),
                new Text("Новости банка", "Банк жаңалықтары", "Bank news").get(lang),
                new Text("Каталог кредитов доступен на трёх языках",
                        "Несие каталогы үш тілде қолжетімді",
                        "The loan catalogue is available in three languages").get(lang),
                new Text("В каталоге можно сравнить 12 программ и рассчитать платёж по учебному автокредиту.",
                        "Каталогта 12 бағдарламаны салыстырып, оқу автонесиесінің төлемін есептеуге болады.",
                        "Compare 12 programmes and estimate the monthly payment on a demo car loan.").get(lang),
                routeButton("lending", new Text("Посмотреть программы",
                        "Бағдарламаларды көру", "View programmes").get(lang))
        );
    }

    @GetMapping(value = "/offers", produces = MediaType.TEXT_HTML_VALUE)
    public String offers(@RequestParam(defaultValue = "RU") String lang) {
        String title = new Text("Спецпредложения", "Науқандар", "Offers").get(lang);
        String category = new Text(
                "Рефинансирование", "Қайта қаржыландыру", "Refinancing"
        ).get(lang);
        String headline = new Text(
                "Сниженная ставка по рефинансированию",
                "Қайта қаржыландыруға төмендетілген мөлшерлеме",
                "Reduced-rate refinancing"
        ).get(lang);
        String description = new Text(
                "Учебная программа ORDA Bank для замены действующего кредита.",
                "Қолданыстағы несиені қайта қаржыландыруға арналған ORDA Bank оқу бағдарламасы.",
                "An ORDA Bank demo programme for refinancing an existing loan."
        ).get(lang);

        return """
                <main class="page orda-public">
                  <h1>%s</h1>
                  <article class="card">
                    <header class="offers-banner">
                      <p>%s</p>
                      <h2>%s</h2>
                    </header>

                    <div class="offers-body">
                      <p>%s</p>
                      <dl class="offers-facts">
                        <div><dt>%s</dt><dd>9 500 000 ₸</dd></div>
                        <div><dt>%s</dt><dd>15–23%%</dd></div>
                        <div><dt>%s</dt><dd>%s</dd></div>
                      </dl>
                      <p>%s</p>
                      %s
                    </div>
                  </article>
                </main>
                """.formatted(
                title, category, headline, description,
                new Text("Максимальная сумма", "Ең жоғары сома", "Maximum amount").get(lang),
                new Text("Годовая ставка", "Жылдық мөлшерлеме", "Annual rate").get(lang),
                new Text("Максимальный срок", "Ең ұзақ мерзім", "Maximum term").get(lang),
                new Text("5 лет", "5 жыл", "5 years").get(lang),
                new Text("ГЭСВ: 25,6–35,6%.",
                        "ЖТСМ: 25,6–35,6%.",
                        "Effective annual rate: 25.6–35.6%.").get(lang),
                routeButton("lending", new Text("Перейти к условиям кредитования",
                        "Несие шарттарына өту", "View loan terms").get(lang))
        );
    }

    @GetMapping(value = "/rates", produces = MediaType.TEXT_HTML_VALUE)
    public String rates(@RequestParam(defaultValue = "RU") String lang) {
        StringBuilder rows = new StringBuilder();
        for (Rate rate : DEMO_RATES) {
            rows.append("<tr><th scope=\"row\">").append(rate.currency())
                    .append("</th><td>").append(rate.buy())
                    .append("</td><td>").append(rate.sell()).append("</td></tr>");
        }

        return """
                <main class="page orda-public">
                  <h1>%s</h1>
                  <section class="card">
                    <p>%s</p>
                    <table class="orda-rates">
                      <thead><tr><th>%s</th><th>%s</th><th>%s</th></tr></thead>
                      <tbody>%s</tbody>
                    </table>
                  </section>
                </main>
                """.formatted(
                new Text("Курсы валют", "Валюта бағамдары", "Exchange rates").get(lang),
                new Text("Учебные курсы. Цена за одну единицу валюты в тенге.",
                        "Оқу бағамдары. Бір валюта бірлігінің теңгедегі бағасы.",
                        "Illustrative rates in tenge per unit of currency.").get(lang),
                new Text("Валюта", "Валюта", "Currency").get(lang),
                new Text("Покупка", "Сатып алу", "Buy").get(lang),
                new Text("Продажа", "Сату", "Sell").get(lang),
                rows
        );
    }

    private static String routeButton(String route, String label) {
        return "<button type=\"button\" data-route=\"" + HtmlUtils.htmlEscape(route)
                + "\">" + HtmlUtils.htmlEscape(label) + " <span aria-hidden=\"true\">→</span></button>";
    }
}
