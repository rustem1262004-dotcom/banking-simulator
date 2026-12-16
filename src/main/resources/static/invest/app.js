"use strict";

const $ = id => document.getElementById(id);
// Ключ и формат хранилища не меняются: балансы, портфель и история прежних пользователей загружаются как раньше.
const KEY = "orda-invest-simulator-v1";
const currencies = ["KZT", "USD", "EUR"];
const companies = [
    { symbol: "AAPL", name: "Apple", price: 195 },
    { symbol: "TSLA", name: "Tesla", price: 245 },
    { symbol: "NVDA", name: "NVIDIA", price: 125 },
    { symbol: "KSPI", name: "Kaspi.kz", price: 102 },
    { symbol: "MSFT", name: "Microsoft", price: 420 },
    { symbol: "GOOGL", name: "Alphabet", price: 165 }
];
const pageIds = ["market", "exchange", "history", "home"];
// Типы операций хранятся по-русски (так их сохраняла прежняя версия), подписи переводятся при показе.
const TYPES = ["Пополнение", "Обмен", "Покупка", "Продажа"];

// ---------- Язык: берём из профиля банковского кабинета ----------
const I18N = {
    RU: {
        brandSub: "Образовательный цифровой банк",
        backToBank: "В банковский кабинет", backToBankShort: "Банковский кабинет",
        navLabel: "Разделы биржи", reset: "Сбросить учебные данные",
        investAccount: "Инвестиционный счёт",
        "page.market": "Биржа и акции", "page.exchange": "Обмен валют",
        "page.history": "История операций", "page.home": "Инвестиционный счёт",
        "sub.market": "Покупайте и продавайте акции компаний по учебным котировкам",
        "sub.exchange": "Конвертация между валютами инвестиционного счёта",
        "sub.history": "Пополнения, обмены и сделки с акциями",
        "sub.home": "Учебные деньги для торговли на бирже",
        kpiCash: "Доступно на инвестиционном счёте", kpiCashNote: "Баланс в USD для покупки акций",
        kpiValue: "Стоимость купленных акций", kpiPnl: "Прибыль / убыток портфеля",
        positions: n => `${n} ${plural(n, ["позиция", "позиции", "позиций"])} в портфеле`,
        noPositions: "Акций пока нет",
        pnlNote: cost => `от вложенных ${cost}`,
        quotesTitle: "Акции компаний", quotesNote: "Учебные котировки · обновление каждые 4 с",
        colCompany: "Компания", colChart: "График (10 тиков)", colPrice: "Цена",
        colChange: "Изменение", colTrade: "Количество и сделка",
        held: n => `В портфеле: ${n} шт.`,
        qtyLabel: name => `Количество акций ${name}`,
        buy: "Купить", sell: "Продать",
        sellDisabled: "Этих акций нет в портфеле",
        chartLabel: name => `График цены ${name} за 10 тиков`,
        tradeSum: sum => `Сумма: ${sum}`,
        portfolioTitle: "Мой портфель",
        thCompany: "Компания", thQty: "Количество", thAvg: "Средняя цена покупки",
        thPrice: "Текущая цена", thValue: "Стоимость", thPnl: "Результат, $", thPct: "Результат, %",
        emptyPortfolio: "Портфель пуст. Купите акции в списке выше — позиция появится здесь.",
        exchangeTitle: "Конвертация между счетами", exchangeFrom: "Отдаю", exchangeTo: "Получаю",
        exchangeAmount: "Сумма списания", exchangeButton: "Обменять",
        rateCard: code => `1 ${code} в тенге`, perTick: v => `${v} ₸ за тик`,
        differentCurrencies: "Выберите разные валюты.",
        exchangePreview: (avail, from, rate, to) => `Доступно ${avail} · 1 ${from} = ${rate} ${to}`,
        exchangeReceive: sum => ` · Получите ${sum}`,
        historyFilter: "Тип операции", historyAll: "Все операции", historyEmpty: "Таких операций пока нет.",
        "type.Пополнение": "Пополнение", "type.Обмен": "Обмен", "type.Покупка": "Покупка", "type.Продажа": "Продажа",
        capitalTitle: "Капитал в пересчёте на тенге",
        capitalNote: "Деньги на инвестиционном счёте и текущая стоимость акций",
        accountsTitle: "Валюты инвестиционного счёта", accountCard: code => `Инвестиционный счёт · ${code}`,
        depositTitle: "Пополнить инвестиционный счёт", depositCurrency: "Валюта", depositAmount: "Сумма",
        depositButton: "Пополнить", depositNote: "Учебные деньги: счёт не связан с балансом банковского кабинета.",
        depositDetail: code => `Инвестиционный счёт ${code}`,
        tradeDetail: (symbol, qty, price) => `${symbol} · ${qty} шт. × ${price}`,
        done: "Операция выполнена.", bought: (q, s) => `Куплено ${q} шт. ${s}.`, sold: (q, s) => `Продано ${q} шт. ${s}.`,
        errAmount: "Введите положительную сумму с точностью до двух знаков.",
        errQty: "Введите целое количество акций от 1.",
        errFunds: avail => `Недостаточно средств. Доступно ${avail}.`,
        errRange: "Сумма вне допустимого диапазона.", errTrade: "Проверьте параметры сделки.",
        errTooBig: "Слишком большой объём сделки.", errPosition: "Превышен допустимый размер позиции.",
        errHeld: (q, s) => `В портфеле ${q} шт. ${s}.`, errSmall: "Сумма слишком мала для обмена.",
        errStorage: "Для операций требуется доступное localStorage.",
        errSave: "Не удалось сохранить операцию.",
        errCorrupt: "Хранилище недоступно или данные повреждены. Для восстановления используйте «Сбросить учебные данные».",
        errQuotes: "Не удалось сохранить котировки. Проверьте доступ к хранилищу.",
        errRead: "Сохранённые данные не удалось прочитать.",
        resetConfirm: "Вернуть стартовые балансы и удалить портфель и историю этого симулятора?",
        resetDone: "Стартовые балансы восстановлены.", resetFail: "Не удалось сохранить данные. Проверьте настройки браузера.",
    },
    KZ: {
        brandSub: "Оқу цифрлық банкі",
        backToBank: "Банк кабинетіне оралу", backToBankShort: "Банк кабинеті",
        navLabel: "Биржа бөлімдері", reset: "Оқу деректерін қалпына келтіру",
        investAccount: "Инвестициялық шот",
        "page.market": "Биржа және акциялар", "page.exchange": "Валюта айырбастау",
        "page.history": "Операциялар тарихы", "page.home": "Инвестициялық шот",
        "sub.market": "Компания акцияларын оқу бағамдары бойынша сатып алыңыз және сатыңыз",
        "sub.exchange": "Инвестициялық шот валюталары арасында айырбастау",
        "sub.history": "Толықтырулар, айырбастаулар және акция мәмілелері",
        "sub.home": "Биржада сауда жасауға арналған оқу ақшасы",
        kpiCash: "Инвестициялық шотта қолжетімді", kpiCashNote: "Акция сатып алуға арналған USD қалдығы",
        kpiValue: "Сатып алынған акциялар құны", kpiPnl: "Портфель пайдасы / шығыны",
        positions: n => `Портфельде ${n} позиция`, noPositions: "Әзірге акция жоқ",
        pnlNote: cost => `салынған ${cost} сомасынан`,
        quotesTitle: "Компания акциялары", quotesNote: "Оқу бағамдары · әр 4 с сайын жаңарады",
        colCompany: "Компания", colChart: "График (10 тик)", colPrice: "Баға",
        colChange: "Өзгеріс", colTrade: "Саны және мәміле",
        held: n => `Портфельде: ${n} дана`,
        qtyLabel: name => `${name} акцияларының саны`,
        buy: "Сатып алу", sell: "Сату",
        sellDisabled: "Бұл акциялар портфельде жоқ",
        chartLabel: name => `${name} бағасының 10 тиктегі графигі`,
        tradeSum: sum => `Сомасы: ${sum}`,
        portfolioTitle: "Менің портфелім",
        thCompany: "Компания", thQty: "Саны", thAvg: "Орташа сатып алу бағасы",
        thPrice: "Ағымдағы баға", thValue: "Құны", thPnl: "Нәтиже, $", thPct: "Нәтиже, %",
        emptyPortfolio: "Портфель бос. Жоғарыдағы тізімнен акция сатып алыңыз — позиция осында көрінеді.",
        exchangeTitle: "Шоттар арасында айырбастау", exchangeFrom: "Беремін", exchangeTo: "Аламын",
        exchangeAmount: "Шегерілетін сома", exchangeButton: "Айырбастау",
        rateCard: code => `1 ${code} теңгемен`, perTick: v => `тикке ${v} ₸`,
        differentCurrencies: "Әртүрлі валюталарды таңдаңыз.",
        exchangePreview: (avail, from, rate, to) => `Қолжетімді ${avail} · 1 ${from} = ${rate} ${to}`,
        exchangeReceive: sum => ` · Аласыз ${sum}`,
        historyFilter: "Операция түрі", historyAll: "Барлық операциялар", historyEmpty: "Мұндай операциялар әлі жоқ.",
        "type.Пополнение": "Толықтыру", "type.Обмен": "Айырбастау", "type.Покупка": "Сатып алу", "type.Продажа": "Сату",
        capitalTitle: "Теңгемен есептелген капитал",
        capitalNote: "Инвестициялық шоттағы ақша және акциялардың ағымдағы құны",
        accountsTitle: "Инвестициялық шот валюталары", accountCard: code => `Инвестициялық шот · ${code}`,
        depositTitle: "Инвестициялық шотты толықтыру", depositCurrency: "Валюта", depositAmount: "Сома",
        depositButton: "Толықтыру", depositNote: "Оқу ақшасы: шот банк кабинетінің қалдығымен байланысты емес.",
        depositDetail: code => `Инвестициялық шот ${code}`,
        tradeDetail: (symbol, qty, price) => `${symbol} · ${qty} дана × ${price}`,
        done: "Операция орындалды.", bought: (q, s) => `${s}: ${q} дана сатып алынды.`, sold: (q, s) => `${s}: ${q} дана сатылды.`,
        errAmount: "Екі таңбаға дейінгі дәлдікпен оң сома енгізіңіз.",
        errQty: "Акциялардың бүтін санын енгізіңіз (1-ден бастап).",
        errFunds: avail => `Қаражат жеткіліксіз. Қолжетімді: ${avail}.`,
        errRange: "Сома рұқсат етілген ауқымнан тыс.", errTrade: "Мәміле параметрлерін тексеріңіз.",
        errTooBig: "Мәміле көлемі тым үлкен.", errPosition: "Позицияның рұқсат етілген көлемі асып кетті.",
        errHeld: (q, s) => `Портфельде ${s}: ${q} дана.`, errSmall: "Айырбастау үшін сома тым аз.",
        errStorage: "Операциялар үшін localStorage қолжетімді болуы керек.",
        errSave: "Операцияны сақтау мүмкін болмады.",
        errCorrupt: "Сақтау орны қолжетімсіз немесе деректер бүлінген. Қалпына келтіру үшін «Оқу деректерін қалпына келтіру» батырмасын басыңыз.",
        errQuotes: "Бағамдарды сақтау мүмкін болмады. Сақтау орнына қолжетімділікті тексеріңіз.",
        errRead: "Сақталған деректерді оқу мүмкін болмады.",
        resetConfirm: "Бастапқы қалдықтарды қайтарып, осы симулятордың портфелі мен тарихын жою керек пе?",
        resetDone: "Бастапқы қалдықтар қалпына келтірілді.", resetFail: "Деректерді сақтау мүмкін болмады. Браузер баптауларын тексеріңіз.",
    },
    EN: {
        brandSub: "Educational digital bank",
        backToBank: "Back to online banking", backToBankShort: "Online banking",
        navLabel: "Exchange sections", reset: "Reset demo data",
        investAccount: "Investment account",
        "page.market": "Stocks & exchange", "page.exchange": "Currency exchange",
        "page.history": "Transaction history", "page.home": "Investment account",
        "sub.market": "Buy and sell company shares at demo prices",
        "sub.exchange": "Convert between investment account currencies",
        "sub.history": "Top-ups, exchanges and share trades",
        "sub.home": "Demo money for trading on the exchange",
        kpiCash: "Available in investment account", kpiCashNote: "USD balance for buying shares",
        kpiValue: "Value of shares held", kpiPnl: "Portfolio profit / loss",
        positions: n => `${n} ${n === 1 ? "position" : "positions"} in portfolio`, noPositions: "No shares yet",
        pnlNote: cost => `on ${cost} invested`,
        quotesTitle: "Company shares", quotesNote: "Demo prices · updated every 4 s",
        colCompany: "Company", colChart: "Chart (10 ticks)", colPrice: "Price",
        colChange: "Change", colTrade: "Quantity and trade",
        held: n => `Held: ${n}`,
        qtyLabel: name => `Number of ${name} shares`,
        buy: "Buy", sell: "Sell",
        sellDisabled: "You hold no shares of this company",
        chartLabel: name => `${name} price chart for 10 ticks`,
        tradeSum: sum => `Total: ${sum}`,
        portfolioTitle: "My portfolio",
        thCompany: "Company", thQty: "Quantity", thAvg: "Average buy price",
        thPrice: "Current price", thValue: "Value", thPnl: "Result, $", thPct: "Result, %",
        emptyPortfolio: "Your portfolio is empty. Buy shares above and the position will appear here.",
        exchangeTitle: "Convert between accounts", exchangeFrom: "I give", exchangeTo: "I get",
        exchangeAmount: "Amount to debit", exchangeButton: "Exchange",
        rateCard: code => `1 ${code} in tenge`, perTick: v => `${v} ₸ per tick`,
        differentCurrencies: "Choose two different currencies.",
        exchangePreview: (avail, from, rate, to) => `Available ${avail} · 1 ${from} = ${rate} ${to}`,
        exchangeReceive: sum => ` · You get ${sum}`,
        historyFilter: "Operation type", historyAll: "All operations", historyEmpty: "No such operations yet.",
        "type.Пополнение": "Top-up", "type.Обмен": "Exchange", "type.Покупка": "Buy", "type.Продажа": "Sell",
        capitalTitle: "Total capital in tenge",
        capitalNote: "Money in the investment account plus current value of shares",
        accountsTitle: "Investment account currencies", accountCard: code => `Investment account · ${code}`,
        depositTitle: "Top up investment account", depositCurrency: "Currency", depositAmount: "Amount",
        depositButton: "Top up", depositNote: "Demo money: this account is separate from your online banking balance.",
        depositDetail: code => `Investment account ${code}`,
        tradeDetail: (symbol, qty, price) => `${symbol} · ${qty} × ${price}`,
        done: "Done.", bought: (q, s) => `Bought ${q} ${s}.`, sold: (q, s) => `Sold ${q} ${s}.`,
        errAmount: "Enter a positive amount with up to two decimals.",
        errQty: "Enter a whole number of shares, 1 or more.",
        errFunds: avail => `Insufficient funds. Available ${avail}.`,
        errRange: "Amount is out of range.", errTrade: "Check the trade parameters.",
        errTooBig: "Trade is too large.", errPosition: "Position size limit exceeded.",
        errHeld: (q, s) => `You hold ${q} ${s}.`, errSmall: "Amount is too small to exchange.",
        errStorage: "localStorage must be available for operations.",
        errSave: "Could not save the operation.",
        errCorrupt: "Storage is unavailable or data is damaged. Use “Reset demo data” to recover.",
        errQuotes: "Could not save prices. Check storage access.",
        errRead: "Could not read saved data.",
        resetConfirm: "Restore starting balances and delete this simulator's portfolio and history?",
        resetDone: "Starting balances restored.", resetFail: "Could not save data. Check browser settings.",
    }
};
let lang = "RU";
const t = (key, ...args) => {
    const v = I18N[lang][key] ?? I18N.RU[key] ?? key;
    return typeof v === "function" ? v(...args) : v;
};
function plural(n, forms) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
}
const numLocale = () => (lang === "EN" ? "en-US" : "ru-RU");

let formats, decimal, dateFormat;
function setupFormats() {
    formats = Object.fromEntries(currencies.map(code => [
        code, new Intl.NumberFormat(numLocale(), { style: "currency", currency: code, minimumFractionDigits: 2 })
    ]));
    decimal = new Intl.NumberFormat(numLocale(), { maximumFractionDigits: 4 });
    dateFormat = new Intl.DateTimeFormat(numLocale(), { dateStyle: "short", timeStyle: "medium" });
}
setupFormats();

// Денежные остатки, себестоимость и цены акций хранятся в сотых долях.
const money = (minor, code) => formats[code].format(minor / 100);
const pct = value => new Intl.NumberFormat(numLocale(), {
    style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero"
}).format(value);
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const nonnegativeInt = value => Number.isSafeInteger(value) && value >= 0;
const signed = value => value > 0 ? "+" : "";
const color = value => value > 0 ? "up" : value < 0 ? "down" : "flat";
const last = values => values[values.length - 1];
let noticeTimer;

function notify(text, isError = false) {
    clearTimeout(noticeTimer);
    $("notice").textContent = text;
    $("notice").classList.toggle("is-error", isError);
    noticeTimer = setTimeout(() => { $("notice").textContent = ""; }, 7000);
}

function nextQuote(current) {
    // Целочисленный шаг гарантирует изменение не более чем на 0,3%.
    const limit = Math.floor(current * 0.003);
    const delta = Math.floor(Math.random() * (limit * 2 + 1)) - limit;
    return Math.max(1, current + delta);
}

function makeSeries(initial) {
    const points = [initial];
    while (points.length < 10) points.push(nextQuote(last(points)));
    return points;
}

function initialState() {
    const stocks = {};
    for (const company of companies) {
        stocks[company.symbol] = makeSeries(company.price * 100);
    }
    const now = Date.now();
    return {
        balances: { KZT: 100000000, USD: 50000, EUR: 0 },
        // Курсы выражены в сотых долях тенге за единицу валюты.
        fx: { KZT: [100, 100], USD: [50000, 50000], EUR: [54500, 54500] },
        stocks,
        holdings: {},
        history: [
            { time: now, type: "Пополнение", detail: t("depositDetail", "USD"), amount: money(50000, "USD") },
            { time: now, type: "Пополнение", detail: t("depositDetail", "KZT"), amount: money(100000000, "KZT") }
        ]
    };
}

function validState(s) {
    if (!s || !s.balances || !s.fx || !s.stocks || !s.holdings ||
        !Array.isArray(s.history)) return false;

    const validSeries = (points, length) =>
        Array.isArray(points) && points.length === length && points.every(positiveInt);

    return currencies.every(c => nonnegativeInt(s.balances[c]) && validSeries(s.fx[c], 2)) &&
        s.fx.KZT.every(v => v === 100) &&
        companies.every(c => validSeries(s.stocks[c.symbol], 10)) &&
        Object.entries(s.holdings).every(([symbol, h]) =>
            companies.some(c => c.symbol === symbol) && h &&
            positiveInt(h.quantity) && nonnegativeInt(h.cost)) &&
        s.history.every(h => h && Number.isFinite(h.time) &&
            Number.isFinite(new Date(h.time).getTime()) &&
            TYPES.includes(h.type) &&
            typeof h.detail === "string" && typeof h.amount === "string");
}

function readState() {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return initialState();
    const data = JSON.parse(raw);
    if (!validState(data)) throw new Error(t("errCorrupt"));
    return data;
}

let state;
let storageReady = true;
let startupError = false;
try {
    state = readState();
    localStorage.setItem(KEY, JSON.stringify(state));
} catch {
    state = initialState();
    storageReady = false;
    startupError = true;
}

function save(next) {
    localStorage.setItem(KEY, JSON.stringify(next));
    state = next;
}

function updateMarket(next) {
    for (const code of ["USD", "EUR"]) {
        const current = last(next.fx[code]);
        next.fx[code] = [current, nextQuote(current)];
    }
    for (const { symbol } of companies) {
        const points = next.stocks[symbol];
        next.stocks[symbol] = [...points.slice(1), nextQuote(last(points))];
    }
}

// Каждое действие меняет остатки, портфель и журнал одним сохранением.
// При работе в нескольких вкладках Web Locks упорядочивает записи.
async function exclusive(action) {
    if (navigator.locks) return navigator.locks.request(KEY, action);
    return action();
}

async function transact(change) {
    if (!storageReady) throw new Error(t("errStorage"));
    await exclusive(() => {
        const next = readState();
        change(next);
        save(next);
    });
}

function log(next, type, detail, amount) {
    next.history.unshift({ time: Date.now(), type, detail, amount });
}

function readMoney(input) {
    const value = input.valueAsNumber;
    const minor = Math.round(value * 100);
    if (!input.validity.valid || !positiveInt(minor)) throw new Error(t("errAmount"));
    return minor;
}

function checkBalance(next, code, amount) {
    if (next.balances[code] < amount) throw new Error(t("errFunds", money(next.balances[code], code)));
}

function credit(next, code, amount) {
    const total = next.balances[code] + amount;
    if (!positiveInt(amount) || !nonnegativeInt(total)) throw new Error(t("errRange"));
    next.balances[code] = total;
}

function convert(next, amount, from, to) {
    return Math.round(amount * (last(next.fx[from]) / last(next.fx[to])));
}

function executeTrade(next, symbol, side, quantity) {
    if (!companies.some(c => c.symbol === symbol) ||
        !["buy", "sell"].includes(side) || !positiveInt(quantity) || quantity > 1000000) {
        throw new Error(t("errTrade"));
    }

    const price = last(next.stocks[symbol]);
    const total = price * quantity;
    if (!positiveInt(total)) throw new Error(t("errTooBig"));

    const h = next.holdings[symbol] || { quantity: 0, cost: 0 };
    if (side === "buy") {
        checkBalance(next, "USD", total);
        if (!nonnegativeInt(h.cost + total) || !positiveInt(h.quantity + quantity)) {
            throw new Error(t("errPosition"));
        }
        next.balances.USD -= total;
        next.holdings[symbol] = { quantity: h.quantity + quantity, cost: h.cost + total };
    } else {
        if (quantity > h.quantity) throw new Error(t("errHeld", h.quantity, symbol));
        credit(next, "USD", total);
        if (quantity === h.quantity) {
            delete next.holdings[symbol];
        } else {
            // При частичной продаже сохраняется средневзвешенная себестоимость остатка.
            const soldCost = Math.round(h.cost * (quantity / h.quantity));
            next.holdings[symbol] = { quantity: h.quantity - quantity, cost: h.cost - soldCost };
        }
    }

    log(next, side === "buy" ? "Покупка" : "Продажа",
        t("tradeDetail", symbol, quantity, money(price, "USD")),
        `${side === "buy" ? "−" : "+"}${money(total, "USD")}`);
}

function submit(form, action) {
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector("button");
        if (button.disabled) return;
        button.disabled = true;
        try {
            await action(form.elements);
            refresh();
            notify(t("done"));
        } catch (error) {
            notify(error.message || t("errSave"), true);
        } finally {
            button.disabled = false;
        }
    });
}

function portfolioValue() {
    return Object.entries(state.holdings).reduce((sum, [symbol, h]) =>
        sum + h.quantity * last(state.stocks[symbol]), 0);
}

function portfolioCost() {
    return Object.values(state.holdings).reduce((sum, h) => sum + h.cost, 0);
}

// ---------- Инвестиционный счёт ----------
function renderAccounts() {
    const cash = currencies.reduce((sum, code) =>
        sum + convert(state, state.balances[code], code, "KZT"), 0);
    $("capital").textContent = money(cash + convert(state, portfolioValue(), "USD", "KZT"), "KZT");

    $("accounts").innerHTML = currencies.map(code => `
    <article class="card">
      <small>${t("accountCard", code)}</small>
      <strong>${money(state.balances[code], code)}</strong>
    </article>`).join("");
}

// ---------- Обмен валют ----------
function renderRates() {
    $("rates").innerHTML = ["USD", "EUR"].map(code => {
        const [previous, current] = state.fx[code];
        const delta = current - previous;
        return `<article class="card">
      <small>${t("rateCard", code)}</small>
      <strong class="${color(delta)} flash">${money(current, "KZT")}</strong>
      <small>${t("perTick", signed(delta) + decimal.format(delta / 100))}</small>
    </article>`;
    }).join("");
    previewExchange();
}

function previewExchange() {
    const f = $("exchangeForm").elements;
    const from = f.from.value;
    const to = f.to.value;
    const rate = last(state.fx[from]) / last(state.fx[to]);
    const amount = Math.round(f.amount.valueAsNumber * 100);
    $("exchangePreview").textContent = from === to
        ? t("differentCurrencies")
        : t("exchangePreview", money(state.balances[from], from), from, decimal.format(rate), to) +
        (positiveInt(amount) ? t("exchangeReceive", money(convert(state, amount, from, to), to)) : "");
}

// ---------- Биржа ----------
function drawChart(canvas, values) {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight || 40);
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(scale, scale);

    const low = Math.min(...values);
    const high = Math.max(...values);
    const up = last(values) >= values[0];
    const line = up ? "#16955c" : "#d0434f";
    const point = (v, i) => [
        2 + i * (width - 4) / (values.length - 1),
        high === low ? height / 2 : 4 + (high - v) / (high - low) * (height - 8)
    ];

    const fill = ctx.createLinearGradient(0, 0, 0, height);
    fill.addColorStop(0, up ? "rgba(22,149,92,.18)" : "rgba(208,67,79,.16)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    values.forEach((v, i) => { const [x, y] = point(v, i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.lineTo(width - 2, height);
    ctx.lineTo(2, height);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    values.forEach((v, i) => { const [x, y] = point(v, i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
}

// Строки создаются один раз: тик котировок обновляет только цену, изменение и график,
// поэтому введённое количество акций не сбрасывается.
function setupStocks() {
    $("stocks").innerHTML = companies.map(({ symbol, name }) => `
    <div class="stock-row" data-symbol="${symbol}">
      <div class="stock-name">
        <span class="ticker-badge t-${symbol}">${symbol.slice(0, 2)}</span>
        <span><b>${name}</b><small><span class="ticker">${symbol}</span> · <span class="held"></span></small></span>
      </div>
      <canvas role="img"></canvas>
      <strong class="price"></strong>
      <span class="change"></span>
      <div class="trade">
        <input class="qty" type="number" min="1" max="1000000" step="1" value="1" inputmode="numeric">
        <button type="button" class="buy" data-side="buy"></button>
        <button type="button" class="sell" data-side="sell"></button>
        <small class="sum"></small>
      </div>
    </div>`).join("");

    $("stocks").addEventListener("click", async event => {
        const button = event.target.closest("button[data-side]");
        if (!button || button.disabled) return;
        const row = button.closest(".stock-row");
        const symbol = row.dataset.symbol;
        const side = button.dataset.side;
        const input = row.querySelector(".qty");
        const quantity = input.valueAsNumber;
        if (!input.validity.valid || !positiveInt(quantity)) {
            notify(t("errQty"), true);
            input.focus();
            return;
        }
        row.querySelectorAll("button").forEach(b => { b.disabled = true; });
        try {
            await transact(next => executeTrade(next, symbol, side, quantity));
            notify(side === "buy" ? t("bought", quantity, symbol) : t("sold", quantity, symbol));
        } catch (error) {
            notify(error.message || t("errSave"), true);
        } finally {
            row.querySelector(".buy").disabled = false;
            refresh();
        }
    });
    $("stocks").addEventListener("input", event => {
        if (event.target.classList.contains("qty")) updateRowSum(event.target.closest(".stock-row"));
    });
}

function updateRowSum(row) {
    const quantity = row.querySelector(".qty").valueAsNumber;
    const price = last(state.stocks[row.dataset.symbol]);
    row.querySelector(".sum").textContent = positiveInt(quantity) ? t("tradeSum", money(price * quantity, "USD")) : "";
}

function labelStocks() {
    for (const row of $("stocks").children) {
        const name = companies.find(c => c.symbol === row.dataset.symbol).name;
        row.querySelector("canvas").setAttribute("aria-label", t("chartLabel", name));
        row.querySelector(".qty").setAttribute("aria-label", t("qtyLabel", name));
        row.querySelector(".buy").textContent = t("buy");
        row.querySelector(".sell").textContent = t("sell");
    }
}

function renderMarket() {
    for (const row of $("stocks").children) {
        const symbol = row.dataset.symbol;
        const points = state.stocks[symbol];
        const price = last(points);
        const delta = price - points[0];
        const priceNode = row.querySelector(".price");
        if (priceNode.textContent !== money(price, "USD") && priceNode.textContent) {
            priceNode.classList.remove("flash");
            void priceNode.offsetWidth;
            priceNode.classList.add("flash");
        }
        priceNode.textContent = money(price, "USD");
        const change = row.querySelector(".change");
        change.className = `change ${color(delta)}`;
        change.textContent = `${signed(delta)}${money(delta, "USD")} (${pct(delta / points[0])})`;
        drawChart(row.querySelector("canvas"), points);

        const held = state.holdings[symbol]?.quantity || 0;
        row.querySelector(".held").textContent = t("held", held);
        const sell = row.querySelector(".sell");
        sell.disabled = held === 0;
        sell.title = held === 0 ? t("sellDisabled") : "";
        updateRowSum(row);
    }

    const value = portfolioValue();
    const cost = portfolioCost();
    const pnl = value - cost;
    const positions = Object.keys(state.holdings).length;
    $("cashUsd").textContent = money(state.balances.USD, "USD");
    $("portfolioTotal").textContent = money(value, "USD");
    $("portfolioCount").textContent = positions ? t("positions", positions) : t("noPositions");
    $("portfolioPnl").textContent = `${signed(pnl)}${money(pnl, "USD")}`;
    $("portfolioPnl").className = color(pnl);
    $("portfolioPnlNote").textContent = cost ? `${pct(pnl / cost)} · ${t("pnlNote", money(cost, "USD"))}` : t("noPositions");

    const rows = Object.entries(state.holdings).map(([symbol, h]) => {
        const company = companies.find(c => c.symbol === symbol);
        const current = last(state.stocks[symbol]);
        const posValue = current * h.quantity;
        const posPnl = posValue - h.cost;
        const percent = h.cost ? posPnl / h.cost : 0;
        return `<tr>
      <th scope="row"><span class="ticker-badge t-${symbol}">${symbol.slice(0, 2)}</span><span><b>${company.name}</b><small>${symbol}</small></span></th>
      <td>${h.quantity}</td>
      <td>${money(Math.round(h.cost / h.quantity), "USD")}</td>
      <td>${money(current, "USD")}</td>
      <td>${money(posValue, "USD")}</td>
      <td class="${color(posPnl)}">${signed(posPnl)}${money(posPnl, "USD")}</td>
      <td class="${color(posPnl)}">${pct(percent)}</td>
    </tr>`;
    }).join("");

    $("portfolio").innerHTML = rows ? `
    <div class="table-wrap"><table>
      <thead><tr><th>${t("thCompany")}</th><th>${t("thQty")}</th><th>${t("thAvg")}</th>
      <th>${t("thPrice")}</th><th>${t("thValue")}</th><th>${t("thPnl")}</th><th>${t("thPct")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>` : `<p class="empty">${t("emptyPortfolio")}</p>`;
}

// ---------- История ----------
function renderHistory() {
    const list = $("historyList");
    const filter = $("historyFilter").value;
    const rows = state.history.filter(h => !filter || h.type === filter);
    list.replaceChildren();
    if (!rows.length) {
        const empty = document.createElement("li");
        empty.className = "empty";
        empty.textContent = t("historyEmpty");
        list.append(empty);
        return;
    }
    const fragment = document.createDocumentFragment();
    for (const h of rows) {
        const li = document.createElement("li");
        const date = document.createElement("time");
        date.dateTime = new Date(h.time).toISOString();
        date.textContent = dateFormat.format(h.time);
        const description = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = t(`type.${h.type}`);
        const detail = document.createElement("small");
        detail.textContent = h.detail;
        description.append(title, detail);
        const amount = document.createElement("b");
        amount.className = `amount ${h.amount.startsWith("−") ? "down" : h.amount.startsWith("+") ? "up" : ""}`;
        amount.textContent = h.amount;
        li.append(date, description, amount);
        fragment.append(li);
    }
    list.append(fragment);
}

// ---------- Навигация ----------
function pageId() {
    const id = location.hash.slice(1);
    return pageIds.includes(id) ? id : "market";
}

function refresh() {
    switch (pageId()) {
        case "home": renderAccounts(); break;
        case "exchange": renderRates(); break;
        case "market": renderMarket(); break;
        case "history": renderHistory(); break;
    }
}

function navigate() {
    const current = pageId();
    document.querySelectorAll(".screen").forEach(section => {
        section.hidden = section.id !== current;
    });
    document.querySelectorAll("nav a").forEach(a => {
        if (a.hash === `#${current}`) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
    });
    $("title").textContent = t(`page.${current}`);
    $("subtitle").textContent = t(`sub.${current}`);
    document.title = `${t(`page.${current}`)} — ORDA Digital`;
    refresh();
}

function applyLanguage() {
    document.documentElement.lang = { RU: "ru", KZ: "kk", EN: "en" }[lang];
    setupFormats();
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
    labelStocks();
    navigate();
}

document.querySelectorAll(".currencies").forEach(select => {
    for (const code of currencies) select.add(new Option(code, code));
});
$("exchangeForm").elements.to.value = "USD";
setupStocks();

submit($("depositForm"), async fields => {
    const code = fields.currency.value;
    const amount = readMoney(fields.amount);
    await transact(next => {
        credit(next, code, amount);
        log(next, "Пополнение", t("depositDetail", code), `+${money(amount, code)}`);
    });
    fields.amount.value = "";
});

submit($("exchangeForm"), async fields => {
    const from = fields.from.value;
    const to = fields.to.value;
    const amount = readMoney(fields.amount);
    if (from === to) throw new Error(t("differentCurrencies"));

    await transact(next => {
        checkBalance(next, from, amount);
        const received = convert(next, amount, from, to);
        if (!positiveInt(received)) throw new Error(t("errSmall"));
        const rate = last(next.fx[from]) / last(next.fx[to]);
        next.balances[from] -= amount;
        credit(next, to, received);
        log(next, "Обмен", `1 ${from} = ${decimal.format(rate)} ${to}`,
            `${money(amount, from)} → ${money(received, to)}`);
    });
    fields.amount.value = "";
});

$("exchangeForm").addEventListener("input", previewExchange);
$("historyFilter").addEventListener("change", renderHistory);
window.addEventListener("hashchange", navigate);
window.addEventListener("resize", () => {
    if (pageId() === "market") renderMarket();
});

$("reset").addEventListener("click", async () => {
    if (!confirm(t("resetConfirm"))) return;
    try {
        await exclusive(() => save(initialState()));
        storageReady = true;
        refresh();
        notify(t("resetDone"));
    } catch {
        notify(t("resetFail"), true);
    }
});

window.addEventListener("storage", event => {
    if (event.key !== KEY) return;
    try {
        state = readState();
        refresh();
    } catch {
        storageReady = false;
        notify(t("errRead"), true);
    }
});

let ticking = false;
setInterval(async () => {
    if (document.hidden || ticking || !storageReady) return;
    ticking = true;
    try {
        await transact(updateMarket);
        if (pageId() !== "history") refresh();
    } catch {
        storageReady = false;
        notify(t("errQuotes"), true);
    } finally {
        ticking = false;
    }
}, 4000);

applyLanguage();
if (startupError) notify(t("errCorrupt"), true);

// Язык интерфейса — как в профиле банковского кабинета (RU по умолчанию).
fetch("/api/auth/me", { credentials: "same-origin" })
    .then(r => (r.ok ? r.json() : null))
    .then(me => {
        const next = { kk: "KZ", ru: "RU", en: "EN" }[String(me?.language || "").toLowerCase()];
        if (next && next !== lang) {
            lang = next;
            applyLanguage();
        }
    })
    .catch(() => {});
