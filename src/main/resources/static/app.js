(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // Единый формат денег во всём кабинете: «1 234,50 ₸». Счёт в другой валюте показывается своим знаком
  // («120,00 $»), чтобы доллары не выглядели как тенге. Меняет только отображение, данные не трогает.
  const MONEY_FORMATS = {};
  const formatMoney = (amount, currency = "KZT", { whole = false } = {}) => {
    const code = String(currency || "KZT").toUpperCase();
    const value = Number(amount) || 0;
    const key = whole ? code + ":whole" : code;
    try {
      MONEY_FORMATS[key] ||= new Intl.NumberFormat("ru-RU", {
        style: "currency", currency: code, currencyDisplay: "narrowSymbol",
        ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
      });
      return MONEY_FORMATS[key].format(value);
    } catch {
      // Неизвестный код валюты: число в том же формате и буквенный код.
      return MONEY_FORMATS.KZT ? MONEY_FORMATS.KZT.format(value).replace("₸", code.replace(/[^A-Z]/g, "")) : String(value);
    }
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const EYE_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const PENCIL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';

  const state = {
    session: null,
    route: "accounts",
    lang: "EN",
    accounts: [],
    transactions: [],
    categories: [],
    report: null,
    reportAccountId: "",
    budget: [],
    statement: null,
    admin: {
      summary: { users: 0, accounts: 0, transactions: 0 },
      users: [],
      accounts: [],
      transactions: [],
      search: "",
    },
    fromId: "",
  };

  let authMode = "login";
  let transferMode = "own";
  const BALANCE_KEY = "orda.balanceHidden";
  let balanceVisible = (() => { try { return localStorage.getItem(BALANCE_KEY) !== "1"; } catch { return true; } })();
  let filters = { type: "All", from: "", to: "", min: "", max: "" };
  let page = 0;
  let statementId = "";
  let rm = new Date();
  let bm = new Date();
  let period = { k: "month", from: "", to: "" };
  let generatedAt = new Date();

  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const ym = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");

  function setPeriod(k) {
    const n = new Date();
    const y = n.getFullYear();
    const m = n.getMonth();
    period.k = k;
    if (k === "month") [period.from, period.to] = [iso(new Date(y, m, 1)), iso(n)];
    else if (k === "last") [period.from, period.to] = [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    else if (k === "three") [period.from, period.to] = [iso(new Date(y, m - 2, 1)), iso(n)];
  }
  setPeriod("month");

  const T = s => (s ? s[0] + s.slice(1).toLowerCase() : "");
  const langCode = () => ({ KZ: "kk", RU: "ru", EN: "en" }[state.lang] || "en");
  const langFromServer = c => ({ kk: "KZ", ru: "RU", en: "EN" }[String(c || "en").toLowerCase()] || "EN");
  const applyLang = () => {
    document.documentElement.dataset.uiLang = state.lang;
  };

  async function api(url, method = "GET", body) {
    const r = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let d = null;
    try {
      d = await r.json();
    } catch (e) {}
    if (!r.ok) {
      const err = new Error((d && d.error) || "Error " + r.status);
      err.status = r.status;
      throw err;
    }
    return d;
  }

  function setSession(u) {
    state.session = {
      id: u.id,
      name: u.fullName,
      email: u.email,
      role: u.role === "ADMIN" ? "Admin" : "Customer",
    };
    state.lang = langFromServer(u.language);
    applyLang();
  }

  async function loadCustomer() {
    const [accounts, categories] = await Promise.all([
      api("/api/accounts"),
      api("/api/categories"),
    ]);
    state.accounts = accounts.map(x => ({
      id: String(x.id),
      no: x.number,
      name: x.name,
      currency: x.currency,
      balance: Number(x.balance),
      status: x.status || "Active",
      cardLast4: x.cardLast4 || "",
      cardExpiry: x.cardExpiry || "",
      kind: x.kind || "CURRENT",
    }));
    state.categories = categories;
    const historyLists = await Promise.all(
      state.accounts.map(x => api("/api/transactions?accountId=" + x.id))
    );
    const byId = {};
    historyLists.flat().forEach(t => {
      byId[t.id] = t;
    });
    state.transactions = Object.values(byId)
      .map(t => {
        const f = t.fromAccountId == null ? "" : String(t.fromAccountId);
        const o = t.toAccountId == null ? "" : String(t.toAccountId);
        const ty = T(t.type);
        return {
          rawId: t.id,
          id: String(t.uuid || t.id),
          date: t.createdAt,
          type: ty,
          from: ty === "Deposit" ? "" : (f || o),
          to: ty === "Withdrawal" ? "" : (ty === "Deposit" ? (o || f) : o),
          amount: Number(t.amount),
          status: T(t.status),
          category: t.categoryName || "-",
          description: t.description || "",
          fromNo: t.fromAccountNumber || "",
          toNo: t.toAccountNumber || "",
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  async function loadAdmin() {
    const [summary, users, accounts, transactions] = await Promise.all([
      api("/api/admin/summary"),
      api("/api/admin/users"),
      api("/api/admin/accounts"),
      api("/api/admin/transactions"),
    ]);
    state.admin.summary = summary;
    state.admin.users = users;
    state.admin.accounts = accounts;
    state.admin.transactions = transactions;
  }

  async function loadReport() {
    const aid = reportAccountId();
    if (!aid) {
      state.report = { income: 0, expenses: 0, net: 0, byCategory: [], transactions: [] };
      return;
    }
    state.report = await api(`/api/reports/monthly?accountId=${encodeURIComponent(aid)}&month=${encodeURIComponent(ym(rm))}`);
  }

  async function loadBudget() {
    const [categories, budget] = await Promise.all([
      api("/api/categories"),
      api(`/api/budget?month=${encodeURIComponent(ym(bm))}`),
    ]);
    state.categories = categories;
    state.budget = budget;
  }

  async function loadStatement() {
    const id = sid();
    if (!id) {
      state.statement = { opening: 0, income: 0, expenses: 0, closing: 0, operations: [] };
      return;
    }
    state.statement = await api(
      `/api/statements?accountId=${encodeURIComponent(id)}&from=${encodeURIComponent(period.from)}&to=${encodeURIComponent(period.to)}`
    );
    generatedAt = new Date();
  }
    const javaPageRoutes = new Set(["about", "offers", "rates"]);

    let javaPage = { route: "", lang: "", html: "" };
    let javaPageRequest = 0;

  function javaPageView() {
    return `
      <main class="page" id="bank-page-slot" aria-busy="true">
        <p role="status">${creditText(
        "Загружаем страницу…",
        "Бет жүктелуде…",
        "Loading page…"
    )}</p>
      </main>`;
  }


  async function bindBankPage() {
    const slot = document.getElementById("bank-page-slot");
    if (!slot) return;

    const route = state.route;
    if (!["about", "offers", "rates"].includes(route)) return;

    const url = `/api/bank-pages/${route}?lang=${encodeURIComponent(state.lang)}`;

    try {
      const response = await fetch(url, {
        credentials: "same-origin",
        headers: { Accept: "text/html" }
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const html = await response.text();
      if (!slot.isConnected) return;

      const doc = new DOMParser().parseFromString(html, "text/html");
      const page = doc.querySelector("main.orda-public");
      if (!page) {
        throw new Error(creditText(
            "Сервер вернул страницу неожиданного формата",
            "Сервер күтпеген пішімдегі бетті қайтарды",
            "Unexpected page format"
        ));
      }

      slot.replaceWith(page);

      // Кнопки появились после загрузки HTML из Java.
      // Передаём переход существующему меню банка.
      page.addEventListener("click", event => {
        const button = event.target.closest("button[data-route]");
        if (!button) return;
        const target = button.dataset.route;
        const menuButton = [...document.querySelectorAll(".bank-nav [data-route]")]
            .find(item => item.dataset.route === target);
        menuButton?.click();
      });
    } catch (error) {
      if (!slot.isConnected) return;
      slot.setAttribute("aria-busy", "false");

      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = `${creditText(
          "Не удалось загрузить страницу",
          "Бетті жүктеу мүмкін болмады",
          "Could not load the page"
      )}: ${error.message}`;

      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn";
      retry.textContent = creditText("Повторить", "Қайталау", "Retry");
      retry.onclick = () => {
        retry.disabled = true;
        slot.setAttribute("aria-busy", "true");
        void bindBankPage();
      };

      slot.replaceChildren(message, retry);
    }
  }

    async function loadJavaPage() {
        const requestId = ++javaPageRequest;
        const route = state.route;
        const lang = state.lang;

        const response = await fetch(
            `/api/bank-pages/${route}?lang=${encodeURIComponent(lang)}`,
            { credentials: "same-origin" }
        );

        if (!response.ok) {
            throw new Error(creditText(
                "Не удалось загрузить раздел",
                "Бөлімді жүктеу мүмкін болмады",
                "Unable to load this section"
            ));
        }

        const html = await response.text();
        if (requestId === javaPageRequest && route === state.route && lang === state.lang) {
            javaPage = { route, lang, html };
        }
    }
  async function loadCurrentRoute() {
    if (!state.session) return;
    if (state.session.role === "Admin") {
      await loadAdmin();
      return;
    }
    await loadCustomer();
    if (state.route === "reports") await loadReport();
    else if (state.route === "budget") await loadBudget();
    else if (state.route === "statement" || state.route === "preview") await loadStatement();
    else if (state.route === "transfer") await loadTransferData();
  }

  const acc = x => state.accounts.find(a => a.id === String(x));
  const no = x => acc(x)?.no || x;
  const cur = t => acc(t.from || t.to)?.currency || "KZT";
  const sid = () => (acc(statementId) ? statementId : (state.accounts[0]?.id || ""));
  const reportAccountId = () => (acc(state.reportAccountId) ? state.reportAccountId : (state.accounts[0]?.id || ""));

  const totals = () => {
    const s = {};
    state.accounts.forEach(a => {
      s[a.currency] = (s[a.currency] || 0) + a.balance;
    });
    const e = Object.entries(s);
    return e.length ? e.map(([c, v]) => formatMoney(v, c)).join(" · ") : formatMoney(0);
  };

  const date = x =>
    new Date(x)
      .toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
      .replace(",", "");

  const shortDate = x =>
    new Date(x).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const badge = x => `<span class="status ${["Active", "Completed"].includes(x) ? "ok" : "bad"}">${esc(x)}</span>`;

  const accountOptions = (sel = "", exclude = "") =>
    state.accounts
      .filter(a => a.id !== exclude)
      .map(
        a =>
          `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>Account ${esc(a.no)} - ${esc(a.name)} (${formatMoney(a.balance, a.currency)})</option>`
      )
      .join("");

  const accountSimpleOptions = (sel = "") =>
    state.accounts
      .map(a => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>Account ${esc(a.no)} - ${esc(a.name)}</option>`)
      .join("");

  const categoryOptions = (typeFilter = "", sel = "") => {
    const list = typeFilter ? state.categories.filter(c => c.type === typeFilter) : state.categories;
    return (
      '<option value="">Select a category</option>' +
      list.map(c => `<option value="${c.id}" ${String(c.id) === String(sel) ? "selected" : ""}>${esc(c.name)}</option>`).join("")
    );
  };

  const txAccounts = t => (t.type === "Transfer" ? `${esc(t.fromNo || no(t.from))} > ${esc(t.toNo || no(t.to))}` : esc(no(t.from || t.to)));
  const langBtns = () => ["RU", "KZ", "EN"].map(l => `<button type="button" data-lang="${l}" class="${state.lang === l ? "active" : ""}" aria-pressed="${state.lang === l}">${l}</button>`).join("");

  // Единый набор контурных иконок 24×24 (обводка 1.7).
  const ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
    transfer: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
    safe: '<rect x="3" y="4" width="18" height="15" rx="2"/><circle cx="12" cy="11.5" r="3.5"/><path d="M12 8v.8M12 14.2v.8M7 19v1.5M17 19v1.5"/>',
    pie: '<path d="M12 3v9h9"/><path d="M20.5 15.5A9 9 0 1 1 8.5 3.7"/>',
    clock: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 8v4.5l3 2"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    trend: '<path d="M3 17l6-6 4 4 7.5-7.5"/><path d="M15 7.5h5.5V13"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9z"/>',
    headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.6-1.6 2.5-4 2.5h-2"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2-6 6-6s6 2 6 6M16 6.5a3 3 0 0 1 0 5.5M17 14c2.7.4 4 2.4 4 6"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
    gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4-5"/><path d="M4 20h16"/>',
    snow: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="m9.2 4 2.8 2 2.8-2M9.2 20l2.8-2 2.8 2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>',
    cap: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.5 3.4 2.2 5.5 2.2s4-.7 5.5-2.2V11M21.5 9v5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    wallet: '<path d="M4 8V7a2 2 0 0 1 2-2h11v3"/><rect x="4" y="8" width="16" height="11" rx="2"/><path d="M16 13.5h.01"/>',
    cart: '<path d="M3 4h2l2.2 11h10.6L20 7H6.2"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
    send: '<path d="M5 19 19 5M9 5h10v10"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    contactless: '<path d="M8 8.5a5 5 0 0 1 0 7M11.5 6a8.5 8.5 0 0 1 0 12M15 3.5a12 12 0 0 1 0 17"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  };
  Object.assign(ICONS, {
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.900-1.200l-.1.100a2 2 0 1 1-2.900-2.900l.1-.1A1.700 1.700 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.200-2.900l-.1-.1a2 2 0 1 1 2.900-2.900l.1.1A1.700 1.700 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 2.900 1.200l.1-.1a2 2 0 1 1 2.900 2.9l-.1.1A1.700 1.700 0 0 0 21 10h0a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9C9 9 6.500 7.500 7.500 5.500S12 6 12 9c0-3 3.500-5.500 4.500-3.500S15 9 12 9"/>',
    qr: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path d="M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3h3"/>',
    layers: '<path d="m12 4 9 4.500-9 4.500-9-4.500z"/><path d="m3 12.500 9 4.500 9-4.500M3 16.500 12 21l9-4.500"/>',
    piggy: '<rect x="3.500" y="6" width="17" height="14" rx="2.500"/><path d="M7 6V4h10v2M15 11h5.500v4H15a2 2 0 0 1 0-4z"/>',
  });
  // Старые названия иконок, которые используются в других разделах.
  Object.assign(ICONS, { accounts: ICONS.card, statement: ICONS.doc, chart: ICONS.pie, budget: ICONS.target });

  const navIcon = name => `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.home}</svg>`;

  const ORDA_LOGO = '<svg class="orda-logo" viewBox="0 0 48 44" aria-hidden="true"><path d="M4 5c8 1 14 5 20 12v24C18 34 11 31 4 31V5Z"/><path d="M44 5c-8 1-14 5-20 12v24c6-7 13-10 20-10V5Z"/><path d="M24 17c-4-8-9-12-15-14 7 0 12 3 15 8 3-5 8-8 15-8-6 2-11 6-15 14Z" opacity=".72"/></svg>';

  // Волны боковой панели по исходнику (панель 192 px): широкая волна под брендом и золотой подъём внизу.
  const SIDE_WAVES = `
    <svg class="od-side-wave od-side-wave-top" viewBox="0 0 192 240" aria-hidden="true">
      <defs>
        <linearGradient id="odSideHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a5bb8" stop-opacity=".42"/><stop offset=".45" stop-color="#22408f" stop-opacity=".18"/><stop offset="1" stop-color="#0c1a44" stop-opacity="0"/></linearGradient>
        <linearGradient id="odSideEdge" x1="0" x2="1"><stop offset="0" stop-color="#dfe6ff" stop-opacity=".18"/><stop offset=".55" stop-color="#e9c47a" stop-opacity=".55"/><stop offset="1" stop-color="#f6d998"/></linearGradient>
        <linearGradient id="odSideHaze" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stop-color="#e3b465" stop-opacity="0"/><stop offset="1" stop-color="#e3b465" stop-opacity=".38"/></linearGradient>
        <filter id="odSideBlur" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>
      </defs>
      <path d="M110 150C150 140 175 118 192 92V150Z" fill="url(#odSideHaze)" filter="url(#odSideBlur)"/>
      <path d="M0 146C15 142 30 140 45 141 75 143 105 156 132 152 160 148 178 128 192 104V240H0Z" fill="url(#odSideHill)"/>
      <path d="M60 146C90 150 110 156 132 152 160 148 178 128 192 104" fill="none" stroke="#f1c979" stroke-width="5" stroke-opacity=".45" filter="url(#odSideBlur)"/>
      <path d="M0 146C15 142 30 140 45 141 75 143 105 156 132 152 160 148 178 128 192 104" fill="none" stroke="url(#odSideEdge)" stroke-width="1.2"/>
    </svg>
    <svg class="od-side-wave od-side-wave-bottom" viewBox="0 0 192 92" aria-hidden="true">
      <defs>
        <linearGradient id="odSideGold" x1="1" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="#f3d393" stop-opacity=".95"/><stop offset=".45" stop-color="#c99b58" stop-opacity=".55"/><stop offset="1" stop-color="#2a4fae" stop-opacity=".15"/></linearGradient>
      </defs>
      <path d="M36 92C80 74 140 46 192 22V92Z" fill="url(#odSideGold)"/>
      <path d="M36 92C80 74 140 46 192 22" fill="none" stroke="#f6dca4" stroke-width="5" stroke-opacity=".35" filter="url(#odSideBlur)"/>
      <path d="M36 92C80 74 140 46 192 22" fill="none" stroke="#fbe6b8" stroke-width="1.2"/>
    </svg>`;

  // Золотая открытая книга: две стопки страниц слева и раскрытый разворот.
  const SIDE_LOGO = `<svg class="od-logo" viewBox="0 0 44 39" aria-hidden="true">
      <defs><linearGradient id="odLogoGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe0a2"/><stop offset=".5" stop-color="#e5b862"/><stop offset="1" stop-color="#b8852f"/></linearGradient></defs>
      <g fill="url(#odLogoGold)">
        <path d="M2 5.5 7 3v30.5l-5 2.5z"/>
        <path d="M9 7.5 13 5.5v29.5L9 37z" opacity=".9"/>
        <path d="M15 9.5c3.6.2 6.4 1.8 8 4.6V38c-2-2.6-4.7-4-8-4.2z"/>
        <path d="M24.5 14.1C27.4 9.4 33.4 7 42 7v26.2c-7.6.2-13.5 1.9-17.5 4.8z" opacity=".88"/>
      </g>
    </svg>`;

  const firstName = () => String(state.session?.name || "").trim().split(/\s+/)[0] || "";
  const shortName = () => {
    const parts = String(state.session?.name || "").trim().split(/\s+/).filter(Boolean);
    return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : (parts[0] || "");
  };

  const INVEST_URL = "/invest/index.html#market";

  function appShell(content) {
    const t = creditText;
    const admin = state.session.role === "Admin";
    const home = state.route === "accounts";
    const links = admin
      ? [["admin-users", "Users", "users"], ["admin-accounts", "Accounts", "card"], ["admin-transactions", "Transactions", "doc"]]
      : [
          ["accounts", t("Главная", "Басты бет", "Home"), "home"],
          ["mybank", t("Карты", "Карталар", "Cards"), "card"],
          ["transfer", t("Переводы", "Аударымдар", "Transfers"), "transfer"],
          ["payments", t("Платежи", "Төлемдер", "Payments"), "doc"],
          ["lending", t("Кредиты", "Несиелер", "Loans"), "layers"],
          ["savings", t("Накопления", "Жинақ", "Savings"), "piggy"],
          ["education", t("Обучение", "Оқу", "Education"), "cap"],
          ["offers", t("Бонусы", "Бонустар", "Bonuses"), "gift"],
          null,
          ["branches", t("Поддержка", "Қолдау", "Support"), "headset"],
          ["settings", t("Настройки", "Баптаулар", "Settings"), "gear"],
        ];
    const education = state.route === "payments" && paymentProvider === "Education";
    const nav = links.map(link => {
      if (!link) return '<span class="od-nav-sep" role="separator"></span>';
      const [route, label, ic] = link;
      const active = (route === state.route && !(route === "payments" && education)) ||
        (route === "education" && education) ||
        (route === "mybank" && ["topup", "cash"].includes(state.route));
      const attrs = route === "settings" ? 'data-open-menu'
        : route === "education" ? 'data-route="payments" data-provider="Education"'
        : `data-route="${route}"`;
      return `<button type="button" ${attrs} ${active ? 'aria-current="page"' : ""}>${navIcon(ic)}<span>${esc(label)}</span></button>`;
    }).join("");

    const menuLinks = [
      ["history", t("История операций", "Операциялар тарихы", "History"), "clock"],
      ["reports", t("Аналитика", "Талдау", "Analytics"), "pie"],
      ["budget", t("Бюджет и лимиты", "Бюджет және лимиттер", "Budget & limits"), "target"],
      ["topup", t("Пополнить счёт", "Шотты толықтыру", "Top up account"), "wallet"],
      ["stocks", t("Биржа и акции", "Биржа және акциялар", "Stocks & exchange"), "trend"],
      ["rates", t("Курсы валют", "Валюта бағамдары", "Exchange rates"), "globe"],
    ].map(([route, label, ic]) => `<button type="button" data-route="${route}">${navIcon(ic)}<span>${label}</span></button>`).join("");

    const greetTag = home ? "h1" : "p";
    const greeting = admin
      ? `<${greetTag} class="od-greet-title">${t("Панель администратора", "Әкімші панелі", "Admin panel")}</${greetTag}>
         <p class="od-greet-sub">${esc(state.session.name)}</p>`
      : `<${greetTag} class="od-greet-title">${t("Добро пожаловать", "Қош келдіңіз", "Welcome")}, ${esc(firstName())}!</${greetTag}>
         <p class="od-greet-sub">${t(
           "Управляйте финансами, оплачивайте обучение и достигайте целей",
           "Қаржыңызды басқарыңыз, оқуға төлеңіз және мақсатқа жетіңіз",
           "Manage your money, pay for education and reach your goals")}</p>`;

    const searchLabel = t("Поиск услуг", "Қызметтерді іздеу", "Search services");
    const logoutLabel = t("Выйти", "Шығу", "Log out");

    return `<div class="bank-frame od-shell">
      <aside class="od-sidebar">
        ${SIDE_WAVES}
        <${admin ? "div" : 'button type="button" data-route="about"'} class="od-brand bank-wordmark">
          ${SIDE_LOGO}<span class="od-brand-name"><b>ORDA</b><span>Digital</span></span>
        </${admin ? "div" : "button"}>
        <p class="od-brand-sub">${t("Образовательный цифровой банк", "Оқу цифрлық банкі", "Educational digital bank")}</p>
        <nav class="bank-nav" aria-label="${t("Разделы банка", "Банк бөлімдері", "Bank sections")}">${nav}</nav>
      </aside>
      <div class="od-main">
        <header class="bank-header od-topbar">
          <div class="od-greet">${greeting}</div>
          <div class="od-tools">
            ${admin ? "" : `<button type="button" class="od-bell" aria-label="${t("Уведомления", "Хабарламалар", "Notifications")}">${navIcon("bell")}</button>`}
            <details class="od-menu">
              <summary class="od-profile" title="${esc(state.session.name)}">
                <span class="od-avatar" aria-hidden="true">${esc(firstName().charAt(0).toUpperCase() || "?")}</span>
                <span class="od-profile-name">${esc(shortName())}</span>${navIcon("down")}
              </summary>
              <div class="od-menu-box">
                ${admin ? "" : `<div class="orda-search" role="search">
                  ${navIcon("search")}
                  <input id="bank-search-input" type="search" autocomplete="off" aria-label="${searchLabel}" placeholder="${searchLabel}">
                  <div id="bank-search-results" hidden></div>
                </div>${menuLinks}`}
                <div class="langs" role="group" aria-label="${t("Язык", "Тіл", "Language")}">${langBtns()}</div>
                <button type="button" class="logout od-logout">${navIcon("logout")}<span>${logoutLabel}</span></button>
              </div>
            </details>
          </div>
        </header>
        ${content}
        ${admin || home ? "" : `<footer class="orda-footer">
          <strong>ORDA Bank</strong>
          <span>${t("Контакт-центр", "Байланыс орталығы", "Contact centre")}</span>
          <button type="button" data-route="branches">
            ${t("Актау, 32-й микрорайон, дом 1", "Ақтау, 32-шағынаудан, 1-үй", "Aktau, microdistrict 32, building 1")} →
          </button>
        </footer>`}
      </div>
    </div>`;
  }

  function render() {
    applyLang();
    if (!state.session) {
      $("#app").innerHTML = auth();
      bindAuth();
      return;
    }
    if (state.route === "preview") {
      $("#app").innerHTML = preview();
      bindCommon();
      return;
    }
    const isAdmin = state.session.role === "Admin";
    if (isAdmin && !state.route.startsWith("admin")) state.route = "admin-users";
    if (!isAdmin && state.route.startsWith("admin")) state.route = "accounts";
    if (!isAdmin && state.route === "stocks") {
      // Биржа — отдельное приложение static/invest; открываем сразу экран акций.
      location.assign(INVEST_URL);
      return;
    }
    const views = { accounts, branches, lending, transfer: transfersPage, reports, budget, history, statement, services, mybank: myBankPage, about: javaPageView, offers: javaPageView, rates: javaPageView, savings, topup: topUpPage, cash: cashPage, payments: paymentsPage };
    if (!isAdmin && !views[state.route]) state.route = "accounts";
    $("#app").innerHTML = appShell(isAdmin ? adminPanel() : views[state.route]());
    bindCommon();
    bindView();
  }

  // ===== Вход и регистрация =====
  // Язык до входа хранится в браузере; после входа переносится в профиль.
  const AUTH_LANG_KEY = "orda-ui-lang";
  const AUTH_LANGS = [["KZ", "ҚАЗ"], ["RU", "РУС"], ["EN", "ENG"]];
  let authLangChosen = false;
  try {
    const saved = localStorage.getItem(AUTH_LANG_KEY);
    if (["KZ", "RU", "EN"].includes(saved)) { state.lang = saved; authLangChosen = true; }
    else state.lang = "RU";
  } catch { state.lang = "RU"; }

  // Сообщения сервера и проверки формы — на выбранном языке.
  function authError(message) {
    const t = creditText;
    const known = {
      "Invalid email or password": t("Неверный email или пароль", "Email немесе құпиясөз қате", "Invalid email or password"),
      "User account is blocked": t("Учётная запись заблокирована. Обратитесь в банк.", "Есептік жазба бұғатталған. Банкке хабарласыңыз.", "This account is blocked. Please contact the bank."),
      "This email is already registered": t("Этот email уже зарегистрирован", "Бұл email бұрын тіркелген", "This email is already registered"),
      "Invalid email": t("Введите корректный email", "Дұрыс email енгізіңіз", "Enter a valid email"),
      "Password must be at least 8 characters": t("Пароль должен содержать не менее 8 символов", "Құпиясөз кемінде 8 таңбадан тұруы керек", "Password must be at least 8 characters"),
      "Invalid request body": t("Проверьте заполнение полей", "Өрістердің толтырылуын тексеріңіз", "Check the form fields"),
    };
    if (known[message]) return known[message];
    if (/failed to fetch|networkerror/i.test(message || "")) {
      return t("Нет связи с сервером. Попробуйте ещё раз.", "Сервермен байланыс жоқ. Қайталап көріңіз.", "Cannot reach the server. Please try again.");
    }
    return message || t("Не удалось выполнить запрос", "Сұрауды орындау мүмкін болмады", "Request failed");
  }

  const AUTH_ICONS = {
    transfer: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    safe: '<rect x="3" y="4" width="18" height="15" rx="2"/><circle cx="12" cy="11.5" r="3.5"/><path d="M12 8v.8M12 14.2v.8M7 19v1.5M17 19v1.5"/>',
    cap: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.5 3.4 2.2 5.5 2.2s4-.7 5.5-2.2V11M21.5 9v5"/>',
    trend: '<path d="M3 17l6-6 4 4 7.5-7.5"/><path d="M15 7.5h5.5V13"/>',
  };
  const authIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AUTH_ICONS[name]}</svg>`;

  function auth(values = {}, errors = {}) {
    const t = creditText;
    const reg = authMode === "register";
    const err = key => errors[key] ? `<p class="field-error" role="alert">${esc(errors[key])}</p>` : "";
    const showPw = t("Показать пароль", "Құпиясөзді көрсету", "Show password");
    const pwField = (name, label, autocomplete, placeholder = "") => `
      <label class="field"><span>${label}</span>
        <div class="password-wrap"><input type="password" name="${name}" autocomplete="${autocomplete}" placeholder="${placeholder}" required>
        <button class="eye" type="button" aria-label="${showPw}">${EYE_ON}</button></div>${err(name)}</label>`;

    const services = [
      ["transfer", t("Переводы и платежи", "Аударымдар мен төлемдер", "Transfers & payments"),
        t("Мгновенные переводы между счетами и оплата услуг", "Шоттар арасында жедел аударым және қызметтерге төлем", "Instant transfers between accounts and bill payments")],
      ["safe", t("Депозиты и накопления", "Депозиттер мен жинақтар", "Deposits & savings"),
        t("Откладывайте деньги и следите за бюджетом", "Ақша жинап, бюджетті бақылаңыз", "Save money and keep track of your budget")],
      ["cap", t("Кредиты на обучение", "Білім алуға несие", "Education loans"),
        t("Подберите программу и рассчитайте платёж онлайн", "Бағдарламаны таңдап, төлемді онлайн есептеңіз", "Choose a programme and estimate payments online")],
      ["trend", t("Биржа и акции", "Биржа және акциялар", "Stocks & exchange"),
        t("Учебная торговля акциями компаний", "Компания акцияларымен оқу саудасы", "Practice trading company shares")],
    ];

    const langs = AUTH_LANGS.map(([code, label]) =>
      `<button type="button" data-auth-lang="${code}" lang="${{ KZ: "kk", RU: "ru", EN: "en" }[code]}" class="${state.lang === code ? "active" : ""}" aria-pressed="${state.lang === code}">${label}</button>`).join("");

    return `<div class="auth-page">
      <header class="auth-top">
        <div class="auth-brand">${ORDA_LOGO}<span><b>ORDA</b> Bank</span></div>
        <div class="auth-langs" role="group" aria-label="${t("Язык", "Тіл", "Language")}">${langs}</div>
      </header>
      <main class="auth-main">
        <section class="auth-intro">
          <h1>${t("Добро пожаловать в", "Қош келдіңіз —", "Welcome to")} <span class="auth-accent">ORDA Bank</span></h1>
          <p class="auth-lead">${t(
            "Учебный цифровой банк: управляйте финансами, оплачивайте обучение и достигайте целей.",
            "Оқу цифрлық банкі: қаржыңызды басқарыңыз, оқуға төлеңіз және мақсатқа жетіңіз.",
            "An educational digital bank: manage your money, pay for education and reach your goals.")}</p>
          <ul class="auth-services">${services.map(([ic, title, text]) => `
            <li><span class="auth-service-ic">${authIcon(ic)}</span><b>${title}</b><small>${text}</small></li>`).join("")}
          </ul>
        </section>
        <section class="auth-card" aria-labelledby="authTitle">
          <h2 id="authTitle">${reg ? t("Регистрация", "Тіркелу", "Create account") : t("Вход в кабинет", "Кабинетке кіру", "Sign in")}</h2>
          <p class="auth-card-sub">${reg
            ? t("Создайте учётную запись за минуту", "Бір минутта есептік жазба ашыңыз", "Create your account in a minute")
            : t("Введите email и пароль", "Email мен құпиясөзді енгізіңіз", "Enter your email and password")}</p>
          <div class="auth-tabs" role="tablist">
            <button type="button" role="tab" data-mode="login" aria-selected="${!reg}" class="${!reg ? "active" : ""}">${t("Вход", "Кіру", "Sign in")}</button>
            <button type="button" role="tab" data-mode="register" aria-selected="${reg}" class="${reg ? "active" : ""}">${t("Регистрация", "Тіркелу", "Register")}</button>
          </div>
          <form id="authform" novalidate>
            ${reg ? `<label class="field"><span>${t("Полное имя", "Толық аты-жөні", "Full name")}</span>
              <input name="name" autocomplete="name" value="${esc(values.name || "")}" required>${err("name")}</label>` : ""}
            <label class="field"><span>Email</span>
              <input type="email" name="email" autocomplete="email" placeholder="name@example.com" value="${esc(values.email || "")}" required>${err("email")}</label>
            ${pwField("password", t("Пароль", "Құпиясөз", "Password"), reg ? "new-password" : "current-password",
              t("Не менее 8 символов", "Кемінде 8 таңба", "At least 8 characters"))}
            ${reg ? pwField("confirm", t("Повторите пароль", "Құпиясөзді қайталаңыз", "Confirm password"), "new-password") : ""}
            <div id="autherror">${errors.form ? `<div class="auth-alert" role="alert">${esc(errors.form)}</div>` : ""}</div>
            <button class="auth-submit">${reg ? t("Зарегистрироваться", "Тіркелу", "Register") : t("Войти", "Кіру", "Sign in")}</button>
          </form>
        </section>
      </main>
    </div>`;
  }

  function bindAuth() {
    const t = creditText;
    $$("[data-mode]").forEach(b => {
      b.onclick = () => {
        authMode = b.dataset.mode;
        render();
      };
    });
    // Смена языка сохраняет уже введённые email и имя.
    $$("[data-auth-lang]").forEach(b => {
      b.onclick = () => {
        const form = $("#authform");
        const values = { email: form.email.value, name: form.name?.value || "" };
        state.lang = b.dataset.authLang;
        authLangChosen = true;
        try { localStorage.setItem(AUTH_LANG_KEY, state.lang); } catch {}
        applyLang();
        $("#app").innerHTML = auth(values);
        bindAuth();
      };
    });
    $$(".eye").forEach(b => {
      b.onclick = () => {
        const i = b.previousElementSibling;
        const show = i.type === "password";
        i.type = show ? "text" : "password";
        b.innerHTML = show ? EYE_OFF : EYE_ON;
        b.setAttribute("aria-label", show ? t("Скрыть пароль", "Құпиясөзді жасыру", "Hide password") : t("Показать пароль", "Құпиясөзді көрсету", "Show password"));
      };
    });
    $("#authform").onsubmit = async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      const errors = {};
      if (!d.email || !d.email.trim()) errors.email = t("Введите email", "Email енгізіңіз", "Email is required");
      if (!d.password) errors.password = t("Введите пароль", "Құпиясөзді енгізіңіз", "Password is required");
      if (authMode === "register") {
        if (!d.name || !d.name.trim()) errors.name = t("Введите полное имя", "Толық аты-жөніңізді енгізіңіз", "Full name is required");
        if (d.password && d.password.length < 8) errors.password = authError("Password must be at least 8 characters");
        if (d.password !== d.confirm) errors.confirm = t("Пароли не совпадают", "Құпиясөздер сәйкес келмейді", "Passwords do not match");
      }
      if (Object.keys(errors).length) {
        $("#app").innerHTML = auth(d, errors);
        bindAuth();
        return;
      }
      const chosenLang = state.lang;
      const submit = $(".auth-submit");
      submit.disabled = true;
      try {
        if (authMode === "register") {
          await api("/api/auth/register", "POST", {
            email: d.email,
            password: d.password,
            fullName: d.name,
            language: langCode(),
          });
        }
        const u = await api("/api/auth/login", "POST", { email: d.email, password: d.password });
        setSession(u);
        // Язык, выбранный на странице входа, сохраняется в профиле.
        if (authLangChosen && state.lang !== chosenLang) {
          state.lang = chosenLang;
          applyLang();
          try { await api("/api/auth/language", "PUT", { language: langCode() }); } catch {}
        }
        state.route = u.role === "ADMIN" ? "admin-users" : "accounts";
        await loadCurrentRoute();
        render();
      } catch (x) {
        const raw = authMode === "login" && (x.status === 400 || x.status === 401) && !/blocked/i.test(x.message || "")
          ? "Invalid email or password" : x.message;
        $("#app").innerHTML = auth(d, { form: authError(raw) });
        bindAuth();
      }
    };
  }

  // ===== Главная ORDA Digital =====
  let cardIndex = 0;

  const uiLocale = () => ({ RU: "ru-RU", KZ: "kk-KZ", EN: "en-GB" }[state.lang] || "ru-RU");
  // Казахстанская запись чисел (434 039,50) совпадает с русской; данные kk в браузерах бывают неполными.
  const numLocale = () => (state.lang === "EN" ? "en-GB" : "ru-RU");
  const percent = value =>
    new Intl.NumberFormat(numLocale(), { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);

  // Последние 4 цифры номера счёта — для маски карты.
  const last4 = number => String(number || "").replace(/\D/g, "").slice(-4).padStart(4, "0");
  const selectedCard = () => {
    if (!state.accounts.length) return null;
    if (cardIndex >= state.accounts.length) cardIndex = 0;
    return state.accounts[cardIndex];
  };

  function txKind(tx, own) {
    if (tx.type === "Deposit") return "in";
    if (tx.type === "Withdrawal") return "out";
    const fromOwn = own.has(String(tx.from));
    const toOwn = own.has(String(tx.to));
    if (fromOwn && toOwn) return "internal";
    return toOwn ? "in" : "out";
  }

  function relDate(value) {
    const t = creditText;
    const d = new Date(value);
    const now = new Date();
    const time = d.toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" });
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (days === 0) return `${t("Сегодня", "Бүгін", "Today")}, ${time}`;
    if (days === 1) return `${t("Вчера", "Кеше", "Yesterday")}, ${time}`;
    const opts = { day: "numeric", month: "short" };
    if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
    return `${d.toLocaleDateString(uiLocale(), opts)}, ${time}`;
  }

  // Силуэт Байтерека: шар в кроне на высокой опоре.
  // Байтерек по исходнику ORDA Digital. Система координат — правые 260×171 карточки баланса
  // (карточка образца 448×171): центр башни на 88 % ширины, крона 57, шар Ø37, основание скрыто куполом.
  const TOWER_RIBS = [-1, -0.72, -0.44, -0.15, 0.15, 0.44, 0.72, 1].map(k => {
    const x = d => (206 + k * d * .88).toFixed(2);
    const top = (45 - Math.abs(k) * 5).toFixed(2);
    return `<path d="M${x(10)} 142C${x(8)} 118 ${x(7)} 106 ${x(7.5)} 97C${x(8.5)} 82 ${x(20)} 64 ${x(28.5)} ${top}" stroke-width="${Math.abs(k) > 0.9 ? 1 : .8}"/>`;
  }).join("");

  const BAITEREK = `
    <svg class="od-baiterek" viewBox="0 0 260 171" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <defs>
        <linearGradient id="odHill" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c99b55" stop-opacity=".1"/><stop offset=".5" stop-color="#e2b972" stop-opacity=".7"/><stop offset="1" stop-color="#f5d79a" stop-opacity=".95"/></linearGradient>
        <linearGradient id="odDome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb7ff" stop-opacity=".38"/><stop offset="1" stop-color="#3f6ee0" stop-opacity=".55"/></linearGradient>
        <linearGradient id="odDomeEdge" x1="0" x2="1"><stop offset="0" stop-color="#9fb8ff" stop-opacity="0"/><stop offset=".5" stop-color="#f4ddb0" stop-opacity=".95"/><stop offset="1" stop-color="#f4ddb0" stop-opacity=".45"/></linearGradient>
        <radialGradient id="odBall" cx="38%" cy="30%" r="72%"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".6" stop-color="#c8d6ff" stop-opacity=".2"/><stop offset="1" stop-color="#ecd29c" stop-opacity=".35"/></radialGradient>
        <linearGradient id="odStemGlow" x1="0" x2="1"><stop offset="0" stop-color="#f3dcae" stop-opacity="0"/><stop offset=".5" stop-color="#f7e4bd" stop-opacity=".5"/><stop offset="1" stop-color="#f3dcae" stop-opacity="0"/></linearGradient>
        <radialGradient id="odTowerGlow"><stop offset="0" stop-color="#f4d595" stop-opacity=".22"/><stop offset="1" stop-color="#f4d595" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="206" cy="62" rx="48" ry="56" fill="url(#odTowerGlow)"/>
      <path d="M188 171C200 138 223 110 262 85V171Z" fill="url(#odHill)"/>
      <path d="M188 171C200 138 223 110 262 85" fill="none" stroke="#f8e2b0" stroke-opacity=".75" stroke-width="1"/>
      <path d="M197 142C198.5 120 199 104 199 96 198 84 192 70 181 48H231C220 70 214 84 213 96 213 104 213.5 120 215 142Z" fill="url(#odStemGlow)"/>
      <circle cx="206" cy="47.5" r="16.5" fill="url(#odBall)" stroke="#f3dcae" stroke-opacity=".75" stroke-width=".7"/>
      <path d="M206 31V22" stroke="#f3dcae" stroke-width=".9" stroke-linecap="round"/>
      <g fill="none" stroke="#f1dcae" stroke-linecap="round" stroke-opacity=".95">${TOWER_RIBS}
        <ellipse cx="206" cy="45" rx="24.2" ry="3" stroke-width=".85"/>
        <ellipse cx="206" cy="52.5" rx="20.7" ry="2.6" stroke-width=".75"/>
        <ellipse cx="206" cy="61" rx="15.8" ry="2.1" stroke-width=".65"/>
      </g>
      <path d="M142 171C161 151 187 137 214 135 236 134 252 138 262 142V171Z" fill="url(#odDome)"/>
      <path d="M142 171C161 151 187 137 214 135 236 134 252 138 262 142" fill="none" stroke="url(#odDomeEdge)" stroke-width="1.3"/>
    </svg>`;

  const BALANCE_WAVES = "";

  const CARD_WAVES = `
    <svg class="od-vcard-waves" viewBox="0 0 340 180" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 120C90 70 170 150 340 60" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.2"/>
      <path d="M0 140C100 90 180 170 340 84" fill="none" stroke="#ffd6a0" stroke-opacity=".28" stroke-width="1"/>
    </svg>`;

  function accounts() {
    const t = creditText;
    const own = new Set(state.accounts.map(a => String(a.id)));
    const currencies = [...new Set(state.accounts.map(a => a.currency))];
    const primary = currencies.includes("KZT") ? "KZT" : (currencies[0] || "KZT");
    const sumOf = code => state.accounts.filter(a => a.currency === code).reduce((s, a) => s + Number(a.balance), 0);
    const total = sumOf(primary);
    const others = currencies.filter(c => c !== primary).map(c => formatMoney(sumOf(c), c));

    // Один период — текущий календарный месяц — для баланса, диаграммы и процентов.
    const now = new Date();
    const monthTx = state.transactions.filter(tx => {
      const d = new Date(tx.date);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() &&
        tx.status === "Completed" && cur(tx) === primary;
    });
    let income = 0;
    const expenses = new Map();
    for (const tx of monthTx) {
      const kind = txKind(tx, own);
      if (kind === "in") income += tx.amount;
      if (kind !== "out") continue;
      const name = tx.category && tx.category !== "-" ? tx.category : "Other";
      expenses.set(name, (expenses.get(name) || 0) + tx.amount);
    }
    const spent = [...expenses.values()].reduce((s, v) => s + v, 0);
    const net = income - spent;
    const start = total - net;
    const hidden = !balanceVisible;
    const mask = "••••••";

    const trend = `<span class="od-trend ${net < 0 ? "is-down" : ""}">
        ${navIcon(net < 0 ? "send" : "trend")}${hidden ? mask : `${net >= 0 ? "+" : "−"}${formatMoney(Math.abs(net), primary)}`}
      </span>
      <span>${t("за месяц", "осы айда", "this month")}${!hidden && start > 0 && net !== 0 ? ` (${net > 0 ? "+" : "−"}${percent(Math.abs(net) / start)})` : ""}</span>`;

    const balanceCard = `
      <article class="od-balance">
        ${BALANCE_WAVES}${BAITEREK}
        <div class="od-balance-head">
          <span>${t("Общий баланс", "Жалпы қалдық", "Total balance")}</span>
          <button type="button" class="balance-toggle od-eye" aria-pressed="${hidden}"
            aria-label="${hidden ? t("Показать баланс", "Қалдықты көрсету", "Show balance") : t("Скрыть баланс", "Қалдықты жасыру", "Hide balance")}">
            ${hidden ? EYE_OFF : EYE_ON}</button>
        </div>
        <strong class="od-balance-amount">${hidden ? `${mask} ${primary === "KZT" ? "₸" : primary}` : formatMoney(total, primary)}</strong>
        <div class="od-balance-meta">${trend}</div>
        ${others.length ? `<small class="od-balance-other">${hidden ? mask : others.map(esc).join(" · ")}</small>` : ""}
      </article>`;

    const card = selectedCard();
    const blocked = card && card.status !== "Active";
    const switcher = state.accounts.length > 1 ? `
      <span class="od-vcard-switch">
        <button type="button" data-card-step="-1" aria-label="${t("Предыдущая карта", "Алдыңғы карта", "Previous card")}">‹</button>
        <span>${cardIndex + 1}/${state.accounts.length}</span>
        <button type="button" data-card-step="1" aria-label="${t("Следующая карта", "Келесі карта", "Next card")}">›</button>
      </span>` : "";
    const cardHtml = card ? `
      <article class="od-vcard ${blocked ? "is-blocked" : ""}" aria-label="${t("Виртуальная карта", "Виртуалды карта", "Virtual card")} ${esc(card.name)}">
        ${CARD_WAVES}
        <div class="od-vcard-top">
          <span class="od-vcard-brand">${ORDA_LOGO}<span><b>ORDA</b><span>Digital</span></span></span>
          <span class="od-vcard-tag">${blocked ? t("Заблокирована", "Бұғатталған", "Blocked") : t("Виртуальная карта", "Виртуалды карта", "Virtual card")}</span>
        </div>
        <div class="od-vcard-pan">
          <span class="od-pan">**** **** **** ${esc(card.cardLast4 || last4(card.no))}</span>${navIcon("contactless")}
        </div>
        <div class="od-vcard-foot">
          <span class="od-vcard-name">${esc(card.cardExpiry || "")}</span>${switcher}<b>VISA</b>
        </div>
      </article>` : `
      <article class="od-vcard od-vcard-empty">
        ${CARD_WAVES}
        <span class="od-vcard-brand">${ORDA_LOGO}<span><b>ORDA</b><span>Digital</span></span></span>
        <p>${t("У вас пока нет карты. Откройте счёт — к нему выпустим виртуальную карту.",
              "Сізде әлі карта жоқ. Шот ашыңыз — оған виртуалды карта шығарамыз.",
              "You have no card yet. Open an account to get a virtual card.")}</p>
        <button type="button" data-action="new-account">${t("Открыть счёт", "Шот ашу", "Open account")}</button>
      </article>`;

    const noCard = card ? "" : `disabled title="${t("Сначала откройте счёт", "Алдымен шот ашыңыз", "Open an account first")}"`;
    const cardActions = `
      <div class="od-card-actions" role="group" aria-label="${t("Действия с картой", "Карта әрекеттері", "Card actions")}">
        <button type="button" data-card-action="details" ${noCard}>${navIcon("gear")}<span>${t("Реквизиты", "Деректемелер", "Details")}</span></button>
        <button type="button" data-route="budget" title="${t("Лимиты расходов по категориям", "Санаттар бойынша шығыс лимиттері", "Spending limits by category")}">${navIcon("lock")}<span>${t("Лимиты", "Лимиттер", "Limits")}</span></button>
        <button type="button" data-card-action="freeze" ${noCard}>${navIcon(blocked ? "lock" : "snow")}<span>${blocked ? t("Заблокирована", "Бұғатталған", "Blocked") : t("Заморозить", "Тоқтату", "Freeze")}</span></button>
      </div>`;

    const qa = (attrs, ic, tone, label) =>
      `<button type="button" class="od-qa" ${attrs}><span class="od-qa-ic tone-${tone}">${navIcon(ic)}</span><span>${label}</span></button>`;
    const quick = `
      <section class="od-panel od-quick-panel">
        <h2>${t("Быстрые действия", "Жылдам әрекеттер", "Quick actions")}</h2>
        <div class="od-quick">
          ${qa('data-route="transfer"', "trend", "blue", t("Перевести<br>деньги", "Ақша<br>аудару", "Send<br>money"))}
          ${qa('data-route="payments" data-provider="Mobile phone"', "phone", "blue", t("Пополнить<br>телефон", "Телефонды<br>толықтыру", "Top up<br>phone"))}
          ${qa('data-route="payments" data-provider="Education"', "cap", "coral", t("Оплатить<br>обучение", "Оқуға<br>төлеу", "Pay for<br>education"))}
          ${qa('data-route="payments" data-provider="Utilities"', "doc", "blue", t("Оплатить<br>услуги", "Қызметтерге<br>төлеу", "Pay<br>bills"))}
          ${qa('data-route="services"', "plus", "blue", t("Ещё", "Тағы", "More"))}
        </div>
      </section>`;

    const typeLabel = tx => ({
      Deposit: t("Пополнение", "Толықтыру", "Top up"),
      Withdrawal: t("Платёж", "Төлем", "Payment"),
      Transfer: t("Перевод", "Аударым", "Transfer"),
    })[tx.type] || tx.type;
    const opIcon = (tx, kind) => {
      if (kind === "in") return ["wallet", "green"];
      if (kind === "internal") return ["transfer", "blue"];
      if (/educ|обуч|білім/i.test(tx.category + " " + tx.description)) return ["cap", "gold"];
      return tx.type === "Transfer" ? ["trend", "blue"] : ["cart", "coral"];
    };
    const recent = state.transactions.slice(0, 4).map(tx => {
      const kind = txKind(tx, own);
      const [ic, tone] = opIcon(tx, kind);
      const sign = kind === "in" ? "+ " : kind === "out" ? "− " : "";
      const sub = tx.category && tx.category !== "-" ? tx.category : `${t("Счёт", "Шот", "Account")} ${no(tx.from || tx.to)}`;
      return `<li class="od-op">
          <span class="od-op-ic tone-${tone}">${navIcon(ic)}</span>
          <span class="od-op-text"><b class="od-op-title">${esc(tx.description || typeLabel(tx))}</b><span class="od-op-sub">${esc(sub)}</span></span>
          <span class="od-op-right"><b class="od-op-amount ${kind === "in" ? "is-in" : ""}">${sign}${formatMoney(tx.amount, cur(tx))}</b><span class="od-op-date">${esc(relDate(tx.date))}</span></span>
        </li>`;
    }).join("");

    const recentPanel = `
      <article class="od-panel">
        <div class="od-panel-head">
          <h2>${t("Последние операции", "Соңғы операциялар", "Recent transactions")}</h2>
          <button type="button" class="od-link" data-route="history">${t("Все операции", "Барлық операциялар", "All transactions")}${navIcon("chevron")}</button>
        </div>
        ${recent ? `<ul class="od-ops">${recent}</ul>` : `<div class="od-empty">${navIcon("clock")}<p>${t(
          "Операций пока нет. Пополните счёт или сделайте перевод — они появятся здесь.",
          "Операциялар әлі жоқ. Шотты толықтырыңыз немесе аударым жасаңыз — олар осында көрінеді.",
          "No transactions yet. Top up or make a transfer and it will appear here.")}</p></div>`}
      </article>`;

    // Диаграмма: до 4 крупных категорий + «Прочее», доли от той же суммы, что в центре.
    const colors = ["#1f4fd6", "#f7bd45", "#f5756f", "#f58b93", "#b9a0f7"];
    let groups = [...expenses.entries()].sort((a, b) => b[1] - a[1]);
    if (groups.length > 5) {
      const rest = groups.slice(4).reduce((s, g) => s + g[1], 0);
      groups = [...groups.slice(0, 4), ["Other", rest]];
    }
    let offset = 0;
    const gap = groups.length > 1 ? 0.6 : 0;
    const arcs = groups.map(([, value], i) => {
      const len = value / spent * 100;
      const arc = `<circle cx="21" cy="21" r="15.9155" pathLength="100" stroke="${colors[i]}"
        stroke-dasharray="${Math.max(len - gap, 0.01)} ${100 - Math.max(len - gap, 0.01)}" stroke-dashoffset="${-offset}"/>`;
      offset += len;
      return arc;
    }).join("");
    const catName = name => name === "Other" ? t("Прочее", "Басқа", "Other") : name;
    const spentText = formatMoney(spent, primary);
    const analyticsPanel = `
      <article class="od-panel">
        <div class="od-panel-head">
          <h2>${t("Аналитика расходов", "Шығындар талдауы", "Spending analytics")}</h2>
          <span class="od-chip">${t("Этот месяц", "Осы ай", "This month")}</span>
        </div>
        <div class="od-analytics ${spent ? "" : "is-empty"}">
          <div class="od-donut">
            <svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="15.9155" stroke="#e9edf7"/>${arcs}</svg>
            <div class="od-donut-center"><strong class="${spentText.length > 13 ? "is-long" : ""}">${spentText}</strong><small>${t("Расходы", "Шығындар", "Spent")}</small></div>
          </div>
          ${spent ? `<ul class="od-legend">${groups.map(([name, value], i) => `
            <li title="${esc(catName(name))}: ${formatMoney(value, primary)}"><i style="background:${colors[i]}"></i><span>${esc(catName(name))}</span><b>${percent(value / spent)}</b></li>`).join("")}
          </ul>` : `<p class="od-empty-note">${t("В этом месяце расходов пока нет.", "Осы айда әлі шығын жоқ.", "No spending this month yet.")}</p>`}
        </div>
      </article>`;

    // В API банка пока нет кредитных договоров клиента — показываем пустое состояние.
    const creditPanel = `
      <article class="od-panel">
        <div class="od-panel-head">
          <h2>${t("Кредит", "Несие", "Loan")}</h2>
          <button type="button" class="od-link" data-route="lending">${t("Подробнее", "Толығырақ", "Details")}${navIcon("chevron")}</button>
        </div>
        <div class="od-loan">
          <div class="od-loan-head">
            <span class="od-op-ic tone-gold">${navIcon("layers")}</span>
            <div><h3>${t("Учебный кредит", "Оқу несиесі", "Study loan")}</h3>
            <p>${t("На образование и развитие", "Білім алуға және дамуға", "For education and growth")}</p></div>
          </div>
          <div class="od-loan-bar" aria-hidden="true"><i></i></div>
          <small class="od-loan-label">${t("Остаток долга", "Қарыз қалдығы", "Outstanding debt")}</small>
          <div class="od-loan-sum"><strong>0,00 ₸</strong><span>${t("нет активного кредита", "белсенді несие жоқ", "no active loan")}</span></div>
          <button type="button" class="od-loan-btn" data-route="lending">${t("Оформить кредит", "Несие рәсімдеу", "Apply for a loan")}</button>
        </div>
      </article>`;

    return `<main class="page od-home">
      <section class="od-row1">${balanceCard}${cardHtml}${cardActions}</section>
      ${quick}
      <section class="od-bottom">${recentPanel}${analyticsPanel}${creditPanel}</section>
    </main>`;
  }

  function cardDetailsModal(card) {
    const t = creditText;
    const rows = [
      [t("Банк", "Банк", "Bank"), "ORDA Bank"],
      [t("Владелец", "Иесі", "Holder"), state.session.name],
      [t("Номер счёта", "Шот нөмірі", "Account number"), card.no],
      [t("Карта", "Карта", "Card"), `**** **** **** ${card.cardLast4 || last4(card.no)}`],
      [t("Срок действия", "Жарамдылық мерзімі", "Expiry"), card.cardExpiry || "—"],
      [t("Название счёта", "Шот атауы", "Account name"), card.name],
      [t("Валюта", "Валюта", "Currency"), card.currency],
      [t("Статус", "Мәртебе", "Status"), card.status === "Active" ? t("Активна", "Белсенді", "Active") : t("Заблокирована", "Бұғатталған", "Blocked")],
    ];
    openModal(`<div class="modalhead"><h2>${t("Реквизиты карты", "Карта деректемелері", "Card details")}</h2><button type="button" class="close modal-close" aria-label="${t("Закрыть", "Жабу", "Close")}">×</button></div>
      <dl class="od-details">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <div class="modalactions"><button type="button" class="btn" id="copyAccountNo">${navIcon("copy")} ${t("Скопировать номер счёта", "Шот нөмірін көшіру", "Copy account number")}</button><button type="button" class="btn primary modal-close">${t("Готово", "Дайын", "Done")}</button></div>`);
    $("#copyAccountNo").onclick = async () => {
      try {
        await navigator.clipboard.writeText(card.no);
        toast(t("Номер счёта скопирован", "Шот нөмірі көшірілді", "Account number copied"));
      } catch {
        toast(t("Не удалось скопировать. Выделите номер вручную.", "Көшіру мүмкін болмады. Нөмірді қолмен белгілеңіз.", "Could not copy. Select the number manually."), true);
      }
    };
  }

  function cardFreezeModal(card) {
    const t = creditText;
    const blocked = card.status !== "Active";
    openModal(`<div class="modalhead"><h2>${t("Заморозка карты", "Картаны тоқтату", "Freeze card")}</h2><button type="button" class="close modal-close" aria-label="${t("Закрыть", "Жабу", "Close")}">×</button></div>
      <div class="od-freeze ${blocked ? "is-blocked" : ""}">
        <p class="od-freeze-status">${navIcon(blocked ? "lock" : "card")} <span>${t("Карта", "Карта", "Card")} **** ${esc(card.cardLast4 || last4(card.no))}: <b>${blocked
          ? t("заблокирована", "бұғатталған", "blocked") : t("активна", "белсенді", "active")}</b></span></p>
        <p>${blocked
          ? t("Карту заблокировал банк. Операции по ней недоступны. Чтобы разблокировать карту, обратитесь в отделение.",
              "Картаны банк бұғаттады. Ол бойынша операциялар қолжетімсіз. Бұғаттан шығару үшін бөлімшеге хабарласыңыз.",
              "The bank has blocked this card. Operations are unavailable. Contact a branch to unblock it.")
          : t("Самостоятельная заморозка пока недоступна: в учебном банке карту блокирует сотрудник банка. Если карта утеряна, обратитесь в отделение.",
              "Картаны өз бетіңізше тоқтату әлі қолжетімсіз: оқу банкінде картаны банк қызметкері бұғаттайды. Карта жоғалса, бөлімшеге хабарласыңыз.",
              "Self-service freezing is not available yet: in this educational bank a bank employee blocks cards. If your card is lost, contact a branch.")}</p>
      </div>
      <div class="modalactions"><button type="button" class="btn" data-route="branches">${navIcon("pin")} ${t("Контакты отделения", "Бөлімше байланыстары", "Branch contacts")}</button><button type="button" class="btn primary modal-close">${t("Понятно", "Түсінікті", "OK")}</button></div>`);
    $$('#modal [data-route="branches"]').forEach(b => {
      b.onclick = () => {
        $("#modal").innerHTML = "";
        state.route = "branches";
        render();
      };
    });
  }

  function serviceTile(icon, title, subtitle, attrs, tone = "blue") {
    return `<button type="button" class="service-tile" data-service-name="${esc(title.toLowerCase())}" ${attrs}><span class="service-icon ${tone}">${icon}</span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></button>`;
  }

  function services() {
    const first = state.accounts[0];
    return `<main class="super-page services-page"><div class="service-page-head"><div><h1>Services</h1></div></div><div class="service-groups"><section><h2>Banking</h2><div class="service-grid">${serviceTile("↗", "Transfers", "Own accounts and ORDA clients", 'data-route="transfer"')}${serviceTile("▤", "Payments", "Mobile, utilities and transport", 'data-route="payments"', "orange")}${serviceTile("＋", "Top up", "Add money to an account", 'data-route="topup"', "green")}${serviceTile("▣", "My bank", "Accounts and products", 'data-route="mybank"', "gold")}</div></section><section><h2>Information</h2><div class="service-grid">${serviceTile("◔", "Analytics", "Monthly income and expenses", 'data-route="reports"', "violet")}${serviceTile("▤", "History", "Operations and statements", 'data-route="statement"', "sky")}</div></section></div></main>`;
  }

  function flowHeader(kicker, title, text) {
    return `<div class="flow-head"><button type="button" data-route="accounts" class="flow-back">←</button><div><span>${esc(kicker)}</span><h1>${esc(title)}</h1><p>${esc(text)}</p></div></div>`;
  }

  // ===== «Карты» / «Мой банк» =====
  // Выбранный во вкладках счёт; с ним работают карта, быстрые действия и последние операции.
  let myBankId = "";
  // Заморозка карты пока только на фронтенде: на сервере нет эндпоинта, выбор хранится в браузере.
  const FROZEN_KEY = "orda.frozenCards";
  const frozenCards = () => {
    try { return new Set(JSON.parse(localStorage.getItem(FROZEN_KEY) || "[]").map(String)); } catch { return new Set(); }
  };
  const setFrozen = (id, frozen) => {
    const set = frozenCards();
    if (frozen) set.add(String(id)); else set.delete(String(id));
    try { localStorage.setItem(FROZEN_KEY, JSON.stringify([...set])); } catch {}
  };
  const myBankAccount = () => acc(myBankId) || state.accounts[0] || null;

  // «2 активных счёта», «5 активных счетов», «1 активный счёт».
  function activeAccountsText(n) {
    const mod10 = n % 10, mod100 = n % 100;
    const ru = mod10 === 1 && mod100 !== 11 ? "активный счёт"
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "активных счёта" : "активных счетов";
    return creditText(`${n} ${ru}`, `${n} белсенді шот`, `${n} active account${n === 1 ? "" : "s"}`);
  }

  // Имя на карте: «АЙГЕРИМ С.» — имя и первая буква фамилии.
  const cardHolder = () => {
    const parts = String(state.session?.name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "ORDA CLIENT";
    return (parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0]).toUpperCase();
  };

  const MB_WAVES = `<svg class="mb-waves" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 150C120 95 230 185 360 130S540 70 600 95V200H0Z" fill="#e8b04a"/>
      <path d="M0 175C140 130 250 205 390 160S560 120 600 140V200H0Z" fill="#f3cb7a"/>
    </svg>`;

  function myBankPage() {
    const t = creditText;
    const hidden = !balanceVisible;
    const active = state.accounts.filter(a => a.status === "Active");
    const currencies = [...new Set(state.accounts.map(a => a.currency))];
    const primary = currencies.includes("KZT") ? "KZT" : (currencies[0] || "KZT");
    const sumOf = code => state.accounts.filter(a => a.currency === code).reduce((s, a) => s + Number(a.balance), 0);
    const others = currencies.filter(c => c !== primary).map(c => formatMoney(sumOf(c), c));
    const mask = "•••••••";
    const symbol = formatMoney(0, primary).replace(/[\d\s,.  ]/g, "");

    const balance = `<article class="mb-balance">
        ${MB_WAVES}
        <div class="mb-balance-head"><span>${t("Общий баланс", "Жалпы қалдық", "Total balance")}</span>
          <button type="button" class="balance-toggle mb-eye" aria-pressed="${hidden}"
            aria-label="${hidden ? t("Показать баланс", "Қалдықты көрсету", "Show balance") : t("Скрыть баланс", "Қалдықты жасыру", "Hide balance")}">${hidden ? EYE_OFF : EYE_ON}</button></div>
        <strong class="mb-balance-amount">${hidden ? `${mask} ${esc(symbol)}` : formatMoney(sumOf(primary), primary)}</strong>
        ${others.length ? `<small class="mb-balance-other">${hidden ? mask : others.map(esc).join(" · ")}</small>` : ""}
        <span class="mb-balance-pill">${activeAccountsText(active.length)} · ${esc([...new Set(active.map(a => a.currency))].join(", ") || primary)}</span>
      </article>`;

    const sel = myBankAccount();
    let cardBox;
    if (!sel) {
      cardBox = `<article class="mb-card-box mb-card-empty">
          <p>${t("У вас пока нет счетов. Откройте счёт — к нему выпустим виртуальную карту.",
            "Сізде әлі шот жоқ. Шот ашыңыз — оған виртуалды карта шығарамыз.",
            "You have no accounts yet. Open an account to get a virtual card.")}</p>
          <button type="button" class="mb-open" data-action="new-account">${lineIcon("plus")}${t("Открыть счёт", "Шот ашу", "Open account")}</button>
        </article>`;
    } else {
      const frozen = frozenCards().has(sel.id);
      const blocked = sel.status !== "Active";
      const tabs = state.accounts.map(a => `<button type="button" class="mb-tab" data-mybank-account="${esc(a.id)}" aria-pressed="${a.id === sel.id}">${esc(a.name)}</button>`).join("");
      const kind = sel.kind === "SAVINGS" ? t("Накопительный", "Жинақ", "Savings") : t("Виртуальная", "Виртуалды", "Virtual");
      const state_ = blocked ? t("Карта заблокирована банком", "Картаны банк бұғаттады", "Card blocked by the bank")
        : frozen ? t("Карта заморожена", "Карта тоқтатылды", "Card frozen") : "";
      cardBox = `<article class="mb-card-box">
          <div class="mb-tabs" role="group" aria-label="${t("Выбор счёта", "Шотты таңдау", "Choose account")}">${tabs}</div>
          <div class="mb-vcard ${frozen || blocked ? "is-frozen" : ""}" role="img"
            aria-label="${t("Карта ORDA Visa", "ORDA Visa картасы", "ORDA Visa card")} •••• ${esc(sel.cardLast4 || last4(sel.no))}${state_ ? ". " + state_ : ""}">
            ${CARD_WAVES}
            <div class="mb-vcard-top"><span class="mb-vcard-brand">${ORDA_LOGO}<b>ORDA</b></span><span class="mb-vcard-kind">${kind}</span></div>
            <div class="mb-vcard-pan">•••• •••• •••• ${esc(sel.cardLast4 || last4(sel.no))}</div>
            <div class="mb-vcard-foot"><span><b>${esc(cardHolder())}</b><small>${esc(sel.cardExpiry || "—")}</small></span><i>VISA</i></div>
            ${state_ ? `<div class="mb-vcard-lock">${lineIcon(blocked ? "lock" : "snow")}<span>${state_}</span></div>` : ""}
          </div>
          <div class="mb-card-actions">
            <button type="button" data-mybank-freeze ${blocked ? "disabled" : ""}>${frozen ? t("Разморозить", "Қайта қосу", "Unfreeze") : t("Заморозить", "Тоқтату", "Freeze")}</button>
            <button type="button" data-route="budget" title="${t("Лимиты расходов по категориям", "Санаттар бойынша шығыс лимиттері", "Spending limits by category")}">${t("Лимиты", "Лимиттер", "Limits")}</button>
            <button type="button" data-mybank-details>${t("Реквизиты", "Деректемелер", "Details")}</button>
          </div>
        </article>`;
    }

    const src = sel ? `data-source-id="${esc(sel.id)}"` : "";
    const quick = `<section class="mb-quick">
        <button type="button" class="mb-qa" data-route="topup" ${src}><span class="mb-qa-ic tone-green">${lineIcon("plus")}</span>
          <span><strong>${t("Пополнить", "Толықтыру", "Top up")}</strong><small>${t("Мгновенно, с карты", "Лезде, картадан", "Instantly, from a card")}</small></span></button>
        <button type="button" class="mb-qa" data-route="cash" ${src}><span class="mb-qa-ic tone-gold">${lineIcon("cash")}</span>
          <span><strong>${t("Снятие наличных", "Қолма-қол ақша алу", "Cash withdrawal")}</strong><small>${t("В банкомате или кассе", "Банкоматта немесе кассада", "At an ATM or cash desk")}</small></span></button>
      </section>`;

    const accountsList = state.accounts.map(a => {
      const statusPill = a.status === "Active"
        ? `<span class="mb-pill ok">${t("Активен", "Белсенді", "Active")}</span>`
        : `<span class="mb-pill bad">${t("Заблокирован", "Бұғатталған", "Blocked")}</span>`;
      return `<li class="mb-acc ${sel && a.id === sel.id ? "is-selected" : ""}">
          <button type="button" class="mb-acc-main" data-mybank-account="${esc(a.id)}" aria-pressed="${!!sel && a.id === sel.id}">
            <span class="mb-acc-ic">${esc(a.currency)}</span>
            <span class="mb-acc-text"><strong>${esc(a.name)}</strong><small>${t("Счёт", "Шот", "Account")} •••• ${esc(last4(a.no))}</small></span>
            <span class="mb-acc-right"><b>${formatMoney(a.balance, a.currency)}</b>${statusPill}</span>
          </button>
          <div class="mb-acc-actions">
            <button type="button" data-route="transfer" data-source-id="${esc(a.id)}">${lineIcon("transfer")}${t("Перевод", "Аударым", "Transfer")}</button>
            <button type="button" data-route="statement" data-source-id="${esc(a.id)}">${lineIcon("doc")}${t("Выписка", "Үзінді", "Statement")}</button>
          </div>
        </li>`;
    }).join("");

    const typeLabel = tx => ({
      Deposit: t("Пополнение", "Толықтыру", "Top up"),
      Withdrawal: t("Платёж", "Төлем", "Payment"),
      Transfer: t("Перевод", "Аударым", "Transfer"),
    })[tx.type] || txTypeLabel(tx.type);
    const ops = sel ? state.transactions.filter(x => x.from === sel.id || x.to === sel.id).slice(0, 4).map(x => {
      const incoming = x.to === sel.id && x.from !== sel.id;
      return `<li><span class="mb-op-text"><strong>${esc(x.description || typeLabel(x))}</strong><small>${esc(relDate(x.date))}</small></span>
          <b class="mb-op-sum ${incoming ? "in" : ""}">${incoming ? "+" : "−"} ${formatMoney(x.amount, cur(x))}</b></li>`;
    }).join("") : "";

    return `<main class="super-page mybank-page">
      <div class="mb-head"><div><h1>${t("Мой банк", "Менің банкім", "My bank")}</h1>
        <p>${t("Счета, карты и ежедневные операции в одном месте", "Шоттар, карталар және күнделікті операциялар бір жерде", "Accounts, cards and everyday operations in one place")}</p></div>
        <button type="button" class="mb-open" data-action="new-account">${lineIcon("plus")}${t("Открыть счёт", "Шот ашу", "Open account")}</button></div>
      <section class="mb-top">${balance}${cardBox}</section>
      ${quick}
      <section class="mb-bottom">
        <article class="mb-panel"><div class="mb-panel-head"><h2>${t("Мои счета", "Менің шоттарым", "My accounts")}</h2><span class="mb-count">${state.accounts.length}</span></div>
          ${accountsList ? `<ul class="mb-acc-list">${accountsList}</ul>` : `<p class="mb-empty">${t("Счетов пока нет", "Әзірге шот жоқ", "No accounts yet")}</p>`}</article>
        <article class="mb-panel"><div class="mb-panel-head"><h2>${t("Последние операции", "Соңғы операциялар", "Recent transactions")}</h2>
            <button type="button" class="mb-link" data-route="history">${t("Все", "Барлығы", "All")}</button></div>
          ${sel ? `<p class="mb-panel-sub">${t("Счёт", "Шот", "Account")} •••• ${esc(last4(sel.no))}</p>` : ""}
          ${ops ? `<ul class="mb-ops">${ops}</ul>` : `<p class="mb-empty">${t("По этому счёту операций пока нет", "Бұл шот бойынша әзірге операция жоқ", "No transactions on this account yet")}</p>`}</article>
      </section>
    </main>`;
  }

  function topUpPage() {
    const selected = state.fromId && acc(state.fromId) ? state.fromId : (state.accounts[0]?.id || "");
    return `<main class="super-page flow-page">${flowHeader("ORDA TOP UP", "Top up account", "Choose an account and enter the amount")}<section class="simple-flow-card"><div class="flow-progress"><b>1</b><span></span><i>2</i><span></span><i>3</i></div><div id="topupError"></div><form id="topupPageForm"><label class="field"><span>Account to top up</span><select name="account">${accountOptions(selected)}</select></label><label class="field"><span>Amount</span><div class="money-input"><input name="amount" type="number" min=".01" step=".01" placeholder="0.00" required><b>${esc(acc(selected)?.currency || "KZT")}</b></div></label><label class="field"><span>Description (optional)</span><input name="description" maxlength="140" placeholder="For example: Personal funds"></label><div class="review-line"><span>Fee</span><strong>${formatMoney(0, acc(selected)?.currency)}</strong></div><button class="btn primary full">Continue</button></form></section></main>`;
  }

  function cashPage() {
    const selected = state.fromId && acc(state.fromId) ? state.fromId : (state.accounts[0]?.id || "");
    return `<main class="super-page flow-page">${flowHeader("ORDA CASH", "Cash withdrawal", "Record an educational cash withdrawal from your account")}<section class="simple-flow-card"><div class="flow-progress"><b>1</b><span></span><i>2</i><span></span><i>3</i></div><div id="cashError"></div><form id="cashPageForm"><label class="field"><span>Debit account</span><select name="account">${accountOptions(selected)}</select></label><label class="field"><span>Amount</span><div class="money-input"><input name="amount" type="number" min=".01" step=".01" placeholder="0.00" required><b>${esc(acc(selected)?.currency || "KZT")}</b></div></label><label class="field"><span>Category</span><select name="category" required>${categoryOptions("EXPENSE")}</select></label><label class="field"><span>Description (optional)</span><input name="description" maxlength="140" placeholder="Cash withdrawal"></label><div class="review-line"><span>Available</span><strong>${formatMoney(acc(selected)?.balance, acc(selected)?.currency || "KZT")}</strong></div><button class="btn primary full">Continue</button></form></section></main>`;
  }

  // [значение для платежа, иконка, тон квадрата]. Значение уходит в описание платежа — не менять.
  const PROVIDERS = [["Mobile phone", "phone", "blue"], ["Utilities", "bolt", "gold"], ["Transport", "bus", "green"], ["Education", "cap", "red"], ["Internet", "wifi", "teal"], ["Government fee", "bank", "violet"]];
  Object.assign(ICONS, {
    bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
    bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15M8 17.5V20M16 17.5V20"/><circle cx="8.5" cy="14.2" r=".6"/><circle cx="15.5" cy="14.2" r=".6"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a4.8 4.8 0 0 1 6.4 0"/><circle cx="12" cy="19.3" r=".8"/>',
    arrowIn: '<path d="M12 4v12M6.5 10.5 12 16l5.5-5.5"/><path d="M5 20h14"/>',
    arrowOut: '<path d="M12 20V8M6.5 13.5 12 8l5.5 5.5"/><path d="M5 4h14"/>',
    swapV: '<path d="M8 20V4M4.5 7.5 8 4l3.5 3.5"/><path d="M16 4v16M12.5 16.5 16 20l3.5-3.5"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.7 7 9.5 4.1-1.8 7-5.2 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  });
  // Линейная иконка 1.8 px со скруглёнными концами; цвет берётся из currentColor.
  const lineIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.receipt}</svg>`;
  let paymentProvider = "Mobile phone";

  function paySummary(currency) {
    const t = creditText;
    const zero = formatMoney(0, currency);
    return `<div class="pay-summary" aria-live="polite"><div><span>${t("Сумма платежа", "Төлем сомасы", "Payment amount")}</span><b id="paySumAmount">${zero}</b></div><div><span>${t("Комиссия", "Комиссия", "Fee")}</span><b>${zero}</b></div><div class="pay-total"><span>${t("Итого к списанию", "Барлығы шоттан шегеріледі", "Total to debit")}</span><b id="paySumTotal">${zero}</b></div></div>`;
  }

  function paymentsPage() {
    const provider = PROVIDERS.some(([p]) => p === paymentProvider) ? paymentProvider : "Mobile phone";
    const selected = state.fromId && acc(state.fromId) ? state.fromId : (state.accounts[0]?.id || "");
    return `<main class="super-page flow-page payments-flow">${flowHeader("ORDA PAYMENTS", "Payments", "Select a service, enter details and confirm the payment")}<section class="payment-layout"><div class="payment-catalog"><h2>Popular services</h2><div class="provider-grid">${PROVIDERS.map(([value, icon, tone]) => `<label class="pay-tile tone-${tone}"><input type="radio" name="providerPick" value="${value}" ${value === provider ? "checked" : ""}><span class="pay-tile-ic">${lineIcon(icon)}</span><strong>${value}</strong></label>`).join("")}</div></div><div class="payment-form-card"><span class="form-kicker">PAYMENT DETAILS</span><h2 id="paymentProviderTitle">${esc(provider)}</h2><div id="paymentError"></div><form id="paymentPageForm"><input type="hidden" name="provider" value="${esc(provider)}"><label class="field"><span>Account</span><select name="account">${accountOptions(selected)}</select></label><label class="field"><span>Phone or personal account number</span><input name="reference" required placeholder="Enter payment details"></label><label class="field"><span>Amount</span><div class="money-input"><input name="amount" type="number" min=".01" step=".01" placeholder="0.00" required><b>${esc(acc(selected)?.currency || "KZT")}</b></div></label><label class="field"><span>Expense category</span><select name="category" required>${categoryOptions("EXPENSE")}</select></label>${paySummary(acc(selected)?.currency || "KZT")}<button class="btn primary full pay-submit">${creditText("Оплатить", "Төлеу", "Pay")}</button></form></div></section></main>`;
  }

  function openModal(html) {
    $("#modal").innerHTML = `<div class="backdrop"><section class="modalbox">${html}</section></div>`;
    const close = () => {
      $("#modal").innerHTML = "";
    };
    $$(".modal-close").forEach(b => {
      b.onclick = close;
    });
    $(".backdrop").onclick = e => {
      if (e.target === e.currentTarget) close();
    };
  }

  function newModal() {
    const t = creditText;
    openModal(`<div class="modalhead"><h2>${t("Открыть новый счёт", "Жаңа шот ашу", "Open a new account")}</h2><button type="button" class="close modal-close" aria-label="${t("Закрыть", "Жабу", "Close")}">×</button></div><form id="newform"><label class="field"><span>${t("Название счёта", "Шот атауы", "Account name")}</span><input name="name" required placeholder="${t("Например, Копилка", "Мысалы, Жинақ", "For example, Savings")}"></label><label class="field"><span>${t("Валюта", "Валюта", "Currency")}</span><select name="currency"><option>KZT</option><option>USD</option><option>EUR</option></select></label><label class="field"><span>${t("Первоначальный взнос", "Бастапқы жарна", "Initial deposit")}</span><input name="balance" type="number" min="0" step=".01" value="0.00" required><small class="help">${t("Необязательно. Значение должно быть 0 или больше", "Міндетті емес. Мәні 0 немесе одан көп болуы керек", "Optional. Must be 0 or more")}</small></label><div id="newerror"></div><div class="modalactions"><button type="button" class="btn modal-close">${t("Отмена", "Болдырмау", "Cancel")}</button><button class="btn primary">${t("Открыть счёт", "Шот ашу", "Open account")}</button></div></form>`);
    $("#newform").onsubmit = async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      try {
        await api("/api/accounts", "POST", {
          name: d.name,
          currency: d.currency,
          initialDeposit: Number(d.balance),
        });
        await loadCustomer();
        $("#modal").innerHTML = "";
        render();
        toast(t("Счёт открыт", "Шот ашылды", "Account opened"));
      } catch (x) {
        $("#newerror").innerHTML = `<p class="error">${esc(x.message)}</p>`;
      }
    };
  }

  function renameCategoryModal(cat) {
    openModal(`<div class="modalhead"><h2>Rename category</h2><button type="button" class="close modal-close">×</button></div><form id="renamecatform"><label class="field"><span>Category name</span><input name="name" value="${esc(cat.name)}" required><div id="renamecaterror"></div></label><div class="modalactions"><button type="button" class="btn modal-close">Cancel</button><button class="btn primary">Save</button></div></form>`);
    $("#renamecatform").onsubmit = async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      $("#renamecaterror").innerHTML = "";
      try {
        await api(`/api/categories/${cat.id}`, "PUT", { name: d.name });
        await loadBudget();
        $("#modal").innerHTML = "";
        render();
        toast("Category updated");
      } catch (x) {
        $("#renamecaterror").innerHTML = `<p class="error">${esc(x.message)}</p>`;
      }
    };
  }

  function txFilter() {
    return state.transactions.filter(t => {
      const txDate = new Date(t.date);
      const fromBound = filters.from ? new Date(filters.from + "T00:00:00") : null;
      const toBound = filters.to ? new Date(filters.to + "T23:59:59.999") : null;
      return (
        (!filters.type || filters.type === "All" || t.type === filters.type) &&
        (!fromBound || txDate >= fromBound) &&
        (!toBound || txDate <= toBound) &&
        (!filters.min || t.amount >= Number(filters.min)) &&
        (!filters.max || t.amount <= Number(filters.max))
      );
    });
  }

  const TX_ICONS = { Deposit: "arrowIn", Withdrawal: "arrowOut", Transfer: "transfer", External_transfer: "bank", Fee: "receipt" };
  // Новые типы с сервера (EXTERNAL_TRANSFER, FEE) подписываем сами; остальные переводит i18n.
  const txTypeLabel = type => ({
    External_transfer: creditText("Перевод в другой банк", "Басқа банкке аударым", "Transfer to another bank"),
    Fee: creditText("Комиссия", "Комиссия", "Fee"),
  }[type] || type);
  const shortTxId = id => (String(id).length > 8 ? String(id).slice(0, 8) + "…" : String(id));
  const txSign = type => (type === "Deposit" ? "+" : ["Withdrawal", "External_transfer", "Fee"].includes(type) ? "−" : "");
  // Перевод: «−» если ушёл к другому клиенту, «+» если пришёл от другого, без знака — между своими счетами.
  const txDirection = t => {
    if (t.type !== "Transfer") return txSign(t.type);
    const mine = id => state.accounts.some(a => a.id === id);
    return mine(t.from) && !mine(t.to) ? "−" : !mine(t.from) && mine(t.to) ? "+" : "";
  };
  const txStatusPill = status => {
    const kind = status === "Completed" ? "ok" : /pend|process/i.test(status) ? "wait" : "bad";
    const label = status === "Completed" ? creditText("Выполнено", "Орындалды", "Completed")
      : status === "Failed" ? creditText("Отклонено", "Қабылданбады", "Declined") : status;
    return `<span class="pill pill-${kind}">${esc(label)}</span>`;
  };

  function txTable(list) {
    return `<div class="table-wrap"><table><thead><tr><th>Transaction ID</th><th>Date</th><th>Type</th><th>Accounts</th><th class="num">Amount</th><th>Status</th><th>Category</th></tr></thead><tbody>${
      list.length
        ? list
            .map(
              t =>
                `<tr><td><button type="button" class="tx-id" data-copy="${esc(t.id)}" title="${esc(t.id)}">${esc(shortTxId(t.id))}</button></td><td class="tx-date">${date(t.date)}</td><td><span class="tx-type tx-type-${esc(String(t.type).toLowerCase())}">${lineIcon(TX_ICONS[t.type] || "receipt")}<span>${esc(txTypeLabel(t.type))}</span></span></td><td>${txAccounts(t)}</td><td class="num tx-amount tx-amount-${esc(String(t.type).toLowerCase())}${txDirection(t) === "+" ? " tx-amount-in" : ""}">${txDirection(t)}${formatMoney(t.amount, cur(t))}</td><td>${txStatusPill(t.status)}</td><td>${t.category && t.category !== "-" ? esc(t.category) : '<span class="tx-none">—</span>'}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="7" class="muted">No transactions found</td></tr>'
    }</tbody></table></div>`;
  }

  function history() {
    const all = txFilter();
    const list = all.slice(page * 8, page * 8 + 8);
    return `<main class="page history-page"><div class="heading"><h1>History</h1><button type="button" class="btn secondary" data-route="statement">Account statement</button></div><section class="card pad"><h2>Transaction history</h2><form id="filters" class="filters"><label class="field"><span>Type</span><select name="type"><option ${filters.type === "All" ? "selected" : ""}>All</option><option ${filters.type === "Transfer" ? "selected" : ""}>Transfer</option><option ${filters.type === "Deposit" ? "selected" : ""}>Deposit</option><option ${filters.type === "Withdrawal" ? "selected" : ""}>Withdrawal</option><option value="External_transfer" ${filters.type === "External_transfer" ? "selected" : ""}>${txTypeLabel("External_transfer")}</option><option value="Fee" ${filters.type === "Fee" ? "selected" : ""}>${txTypeLabel("Fee")}</option></select></label><label class="field"><span>Date from</span><input name="from" type="date" value="${esc(filters.from || "")}"></label><label class="field"><span>Date to</span><input name="to" type="date" value="${esc(filters.to || "")}"></label><label class="field"><span>Amount min</span><input name="min" type="number" step=".01" placeholder="0.00" value="${esc(filters.min || "")}"></label><label class="field"><span>Amount max</span><input name="max" type="number" step=".01" placeholder="Any" value="${esc(filters.max || "")}"></label><button class="btn primary">Search</button><button type="reset" class="btn ghost">Reset</button></form>${txTable(
      list
    )}<div class="pager"><span class="note">Showing ${list.length ? page * 8 + 1 : 0}-${Math.min(page * 8 + 8, all.length)} of ${all.length}</span><div class="buttons"><button type="button" id="prev" class="btn" ${page === 0 ? "disabled" : ""}>Previous</button><button type="button" id="next" class="btn" ${(page + 1) * 8 >= all.length ? "disabled" : ""}>Next</button></div></div></section></main>`;
  }

  // ---------- Переводы: пять способов, сводка с комиссией от сервера ----------
  const TRANSFER_METHODS = ["own", "phone", "card", "account", "external"];
  const TRANSFER_API = { own: "OWN", phone: "PHONE", card: "CARD", account: "ACCOUNT", external: "EXTERNAL" };
  // Состояние формы живёт между перерисовками: смена способа или счёта не стирает сумму и получателя.
  const tf = { method: "own", toId: "", recipient: { phone: "", card: "", account: "", external: "" }, amount: "", description: "" };
  let transferData = { recent: [], tariffs: [] };
  let feeRevision = 0;
  let transferBusy = false;

  async function loadTransferData() {
    const [recent, tariffs] = await Promise.all([
      api("/api/transfers/recent").catch(() => []),
      api("/api/transfers/tariffs").catch(() => []),
    ]);
    transferData = { recent: recent || [], tariffs: tariffs || [] };
  }

  const groupCard = value => String(value || "").replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
  const percentText = value => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value) + "%";
  const transferTariff = id => transferData.tariffs.find(x => x.method === TRANSFER_API[id]);

  function transferMethodInfo(id) {
    const t = creditText;
    const external = transferTariff("external");
    return {
      own: {
        icon: "transfer", tone: "blue",
        title: t("Между своими счетами", "Өз шоттарым арасында", "Between my accounts"),
        sub: t("Мгновенно между вашими счетами", "Шоттарыңыз арасында лезде", "Instantly between your accounts"),
        heading: t("Перевод между своими счетами", "Өз шоттарым арасында аудару", "Transfer between my accounts"),
      },
      phone: {
        icon: "phone", tone: "green", inputmode: "tel", placeholder: "+7 7__ ___ __ __",
        title: t("По номеру телефона", "Телефон нөмірі бойынша", "By phone number"),
        sub: t("Клиенту ORDA по номеру телефона", "ORDA клиентіне телефон нөмірі бойынша", "To an ORDA client by phone number"),
        heading: t("Перевод по номеру телефона", "Телефон нөмірі бойынша аудару", "Transfer by phone number"),
        label: t("Номер телефона получателя", "Алушының телефон нөмірі", "Recipient's phone number"),
        hint: t("Получатель должен быть клиентом ORDA Digital", "Алушы ORDA Digital клиенті болуы керек", "The recipient must be an ORDA Digital client"),
      },
      card: {
        icon: "card", tone: "gold", inputmode: "numeric", placeholder: "0000 0000 0000 0000",
        title: t("По номеру карты", "Карта нөмірі бойынша", "By card number"),
        sub: t("Клиенту ORDA по номеру карты", "ORDA клиентіне карта нөмірі бойынша", "To an ORDA client by card number"),
        heading: t("Перевод по номеру карты", "Карта нөмірі бойынша аудару", "Transfer by card number"),
        label: t("Номер карты получателя", "Алушының карта нөмірі", "Recipient's card number"),
        hint: t("Достаточно 16 цифр на лицевой стороне карты", "Картаның алдыңғы бетіндегі 16 сан жеткілікті", "The 16 digits on the front of the card are enough"),
      },
      account: {
        icon: "doc", tone: "violet", inputmode: "text", placeholder: "ACC00000000",
        title: t("По номеру счёта", "Шот нөмірі бойынша", "By account number"),
        sub: t("Клиенту ORDA по номеру счёта", "ORDA клиентіне шот нөмірі бойынша", "To an ORDA client by account number"),
        heading: t("Перевод по номеру счёта", "Шот нөмірі бойынша аудару", "Transfer by account number"),
        label: t("Номер счёта получателя", "Алушының шот нөмірі", "Recipient's account number"),
        hint: t("Номер счёта указан в разделе «Карты»", "Шот нөмірі «Карталар» бөлімінде көрсетілген", "The account number is shown in the Cards section"),
      },
      external: {
        icon: "bank", tone: "red", inputmode: "numeric", placeholder: "0000 0000 0000 0000",
        title: t("В другой банк", "Басқа банкке", "To another bank"),
        sub: t("По номеру карты стороннего банка", "Басқа банк картасының нөмірі бойынша", "By another bank's card number"),
        heading: t("Перевод в другой банк", "Басқа банкке аудару", "Transfer to another bank"),
        label: t("Номер карты получателя", "Алушының карта нөмірі", "Recipient's card number"),
        hint: external
          ? t(`Комиссия ${percentText(external.percent)} от суммы, минимум ${formatMoney(external.minimum, "KZT", { whole: true })} (учебная ставка)`,
              `Комиссия сомадан ${percentText(external.percent)}, кемінде ${formatMoney(external.minimum, "KZT", { whole: true })} (оқу тарифі)`,
              `Fee ${percentText(external.percent)} of the amount, minimum ${formatMoney(external.minimum, "KZT", { whole: true })} (training rate)`)
          : t("Перевод на карту другого банка, только со счёта в тенге", "Тек теңгедегі шоттан басқа банк картасына", "To another bank's card, from a tenge account only"),
      },
    }[id];
  }

  function transferFeeBadge(id) {
    const t = creditText;
    const tariff = transferTariff(id);
    if (!tariff) return "";
    return Number(tariff.percent) || Number(tariff.minimum)
      ? `<span class="tf-badge warn">${t("Комиссия", "Комиссия", "Fee")} ${percentText(tariff.percent)}</span>`
      : `<span class="tf-badge ok">${t("Без комиссии", "Комиссиясыз", "No fee")}</span>`;
  }

  // Счёт зачисления для «Между своими»: выбранный ранее, иначе первый другой счёт в той же валюте.
  function ownTransferTarget(fromId) {
    const others = state.accounts.filter(a => a.id !== fromId);
    return others.find(a => a.id === tf.toId) ||
      others.find(a => a.currency === acc(fromId)?.currency) || others[0] || null;
  }

  function transfersPage() {
    const t = creditText;
    const isHistory = transferMode === "history";
    const head = `<div class="tf-head"><div><h1>${t("Переводы", "Аударымдар", "Transfers")}</h1><p>${t(
      "Выберите способ, укажите получателя и сумму — перевод выполнится мгновенно",
      "Тәсілді таңдап, алушы мен соманы көрсетіңіз — аударым лезде орындалады",
      "Choose a method, enter the recipient and amount — the transfer is instant")}</p></div>
      <div class="tf-tabs" role="group" aria-label="${t("Раздел переводов", "Аударымдар бөлімі", "Transfers section")}">
        <button type="button" data-transfer-mode="own" class="btn ${isHistory ? "" : "primary"}" aria-pressed="${!isHistory}">${t("Перевод", "Аударым", "Transfer")}</button>
        <button type="button" data-transfer-mode="history" class="btn ${isHistory ? "primary" : ""}" aria-pressed="${isHistory}">${t("История", "Тарих", "History")}</button>
      </div></div>`;
    return `<main class="super-page transfers-page">${head}${isHistory ? transferHistoryBody() : transferFormBody()}</main>`;
  }

  function transferFormBody() {
    const t = creditText;
    if (!state.accounts.length) {
      return `<section class="tf-card tf-empty"><p>${t("Чтобы переводить деньги, откройте счёт.", "Ақша аудару үшін шот ашыңыз.", "Open an account to make transfers.")}</p>
        <button type="button" class="btn primary" data-action="new-account">${t("Открыть счёт", "Шот ашу", "Open account")}</button></section>`;
    }
    const fromId = acc(state.fromId) ? state.fromId : state.accounts[0].id;
    state.fromId = fromId;
    const from = acc(fromId);
    if (!TRANSFER_METHODS.includes(tf.method)) tf.method = "own";
    const info = transferMethodInfo(tf.method);

    const methods = TRANSFER_METHODS.map(id => {
      const m = transferMethodInfo(id);
      return `<button type="button" class="tf-method tone-${m.tone}" data-transfer-method="${id}" aria-pressed="${id === tf.method}">
        <span class="tf-method-ic">${lineIcon(m.icon)}</span><strong>${m.title}</strong><small>${m.sub}</small>${transferFeeBadge(id)}</button>`;
    }).join("");

    const accounts = state.accounts.map((a, i) => `<label class="tf-account">
        <input type="radio" name="from" value="${esc(a.id)}" ${a.id === fromId ? "checked" : ""}>
        <span class="tf-mini v${i % 2}" aria-hidden="true"></span>
        <span class="tf-account-text"><strong>${esc(a.name)}</strong><small>${esc(a.no)}</small><b>${formatMoney(a.balance, a.currency)}</b></span>
      </label>`).join("");

    let target;
    if (tf.method === "own") {
      const dest = ownTransferTarget(fromId);
      tf.toId = dest?.id || "";
      const swapLabel = t("Поменять счета местами", "Шоттардың орнын ауыстыру", "Swap accounts");
      target = `<div class="tf-to"><div class="tf-to-head"><span class="tf-label">${t("На счёт", "Шотқа", "To account")}</span>
          <button type="button" class="tf-swap" data-transfer-swap ${dest ? "" : "disabled"} aria-label="${swapLabel}" title="${swapLabel}">${lineIcon("swapV")}</button></div>
        ${dest
          ? `<div class="tf-to-box"><span class="tf-mini v${state.accounts.indexOf(dest) % 2}" aria-hidden="true"></span>
              <span class="tf-account-text"><strong>${esc(dest.name)}</strong><small>${esc(dest.no)} · ${formatMoney(dest.balance, dest.currency)}</small></span></div>
            ${dest.currency !== from.currency ? `<p class="tf-hint tf-hint-warn">${t("Счета в разных валютах — перевод между ними недоступен", "Шоттар әртүрлі валютада — олардың арасында аудару мүмкін емес", "The accounts are in different currencies — transfer is unavailable")}</p>` : ""}`
          : `<div class="tf-to-box tf-to-empty">${t("Для перевода между своими счетами нужен второй счёт.", "Өз шоттарыңыз арасында аудару үшін екінші шот қажет.", "You need a second account for this transfer.")}
              <button type="button" class="tf-link" data-action="new-account">${t("Открыть счёт", "Шот ашу", "Open account")}</button></div>`}
      </div>`;
    } else {
      const recent = transferData.recent || [];
      const tones = ["blue", "gold", "green", "violet"];
      target = `<label class="field tf-recipient"><span>${info.label}</span>
          <input name="recipient" autocomplete="off" inputmode="${info.inputmode}" placeholder="${esc(info.placeholder)}" value="${esc(tf.recipient[tf.method])}" aria-describedby="tfRecipientHint"></label>
        <p class="tf-hint" id="tfRecipientHint">${info.hint}</p>
        ${recent.length ? `<div class="tf-label">${t("Недавние получатели", "Соңғы алушылар", "Recent recipients")}</div>
          <div class="tf-recent">${recent.map((r, i) => `<button type="button" class="tf-chip" data-recent-method="${esc(String(r.method).toLowerCase())}" data-recent-value="${esc(r.value)}">
            <span class="tf-avatar tone-${tones[i % tones.length]}" aria-hidden="true">${esc(r.initials)}</span>${esc(r.name)}</button>`).join("")}</div>` : ""}`;
    }

    const quick = [5000, 10000, 25000, 50000].map(v =>
      `<button type="button" class="tf-quick-chip" data-amount="${v}">${formatMoney(v, from.currency, { whole: true })}</button>`).join("");
    const zero = formatMoney(0, from.currency);

    return `<section class="tf-methods" aria-label="${t("Способ перевода", "Аудару тәсілі", "Transfer method")}">${methods}</section>
      <section class="tf-layout">
        <form id="transferForm" class="tf-card tf-form" novalidate>
          <h2>${info.heading}</h2>
          <div class="tf-label" id="tfFromLabel">${t("Со счёта", "Шоттан", "From account")}</div>
          <div class="tf-accounts" role="radiogroup" aria-labelledby="tfFromLabel">${accounts}</div>
          ${target}
          <label class="field"><span>${t("Сумма перевода", "Аударым сомасы", "Amount")}</span>
            <div class="tf-amount"><input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0" value="${esc(tf.amount)}"><b>${esc(from.currency)}</b></div></label>
          <div class="tf-quick">${quick}</div>
          <label class="field"><span>${t("Комментарий (необязательно)", "Түсініктеме (міндетті емес)", "Comment (optional)")}</span>
            <input name="description" maxlength="140" placeholder="${t("Например, за обед", "Мысалы, түскі ас үшін", "For example, for lunch")}" value="${esc(tf.description)}"></label>
        </form>
        <aside class="tf-side">
          <section class="tf-card tf-summary" aria-live="polite">
            <h2>${t("Детали операции", "Операция мәліметтері", "Transaction details")}</h2>
            <dl>
              <div><dt>${t("Способ", "Тәсіл", "Method")}</dt><dd>${info.title}</dd></div>
              <div><dt>${t("Списание с", "Шоттан", "Debit from")}</dt><dd>${esc(from.no)}</dd></div>
              <div><dt>${t("Сумма", "Сома", "Amount")}</dt><dd id="tfSumAmount">${zero}</dd></div>
              <div><dt>${t("Комиссия", "Комиссия", "Fee")}</dt><dd id="tfSumFee">${zero}</dd></div>
              <div class="tf-total"><dt>${t("Итого", "Барлығы", "Total")}</dt><dd id="tfSumTotal">${zero}</dd></div>
            </dl>
            <div id="tfFunds" class="tf-funds" role="alert" hidden>${t("Недостаточно средств на выбранном счёте", "Таңдалған шотта қаражат жеткіліксіз", "Insufficient funds in the selected account")}</div>
            <button type="submit" form="transferForm" id="tfSubmit" class="tf-submit" disabled>${t("Перевести", "Аудару", "Transfer")}</button>
          </section>
          <section class="tf-safe">${lineIcon("shield")}<div><strong>${t("Безопасный перевод", "Қауіпсіз аударым", "Secure transfer")}</strong>
            <p>${t("Списание и зачисление выполняются одной транзакцией: если что-то пойдёт не так, деньги вернутся на счёт.",
              "Есептен шығару мен есепке алу бір транзакцияда орындалады: бірдеңе дұрыс болмаса, ақша шотқа қайтады.",
              "The debit and the credit run as one transaction: if anything goes wrong, the money returns to your account.")}</p></div></section>
        </aside>
      </section>`;
  }

  function transferHistoryBody() {
    const t = creditText;
    const own = new Set(state.accounts.map(a => a.id));
    const list = state.transactions.filter(x => ["Transfer", "External_transfer"].includes(x.type)).slice(0, 20);
    const side = (id, number, fallback) => (number ? esc(number) : id && acc(id) ? esc(no(id)) : fallback);
    const rows = list.map(x => {
      const kind = txKind(x, own);
      const sign = kind === "in" ? "+" : kind === "out" ? "−" : "";
      const to = x.type === "External_transfer" ? t("другой банк", "басқа банк", "another bank") : side(x.to, x.toNo, t("клиент ORDA", "ORDA клиенті", "ORDA client"));
      return `<li><span class="tf-history-ic">${lineIcon(x.type === "External_transfer" ? "bank" : "transfer")}</span>
        <span class="tf-history-text"><strong>${esc(x.description || t("Перевод", "Аударым", "Transfer"))}</strong>
          <small>${date(x.date)} · ${side(x.from, x.fromNo, t("клиент ORDA", "ORDA клиенті", "ORDA client"))} → ${to}</small></span>
        <b class="tf-history-sum ${kind}">${sign}${formatMoney(x.amount, cur(x))}</b>${txStatusPill(x.status)}</li>`;
    }).join("");
    return `<section class="tf-card tf-history"><div class="tf-history-head"><h2>${t("История переводов", "Аударымдар тарихы", "Transfer history")}</h2>
        <span>${list.length}</span></div>
      ${list.length ? `<ul class="tf-history-list">${rows}</ul>` : `<p class="tf-empty-text">${t("Переводов пока нет", "Әзірге аударым жоқ", "No transfers yet")}</p>`}</section>`;
  }

  // Сводка: комиссию и итог считает сервер (тот же calculateFee, что и при переводе).
  async function updateTransferSummary() {
    if (!$("#transferForm")) return;
    const t = creditText;
    const from = acc(state.fromId);
    const currency = from?.currency || "KZT";
    const amount = Number(tf.amount);
    const valid = tf.amount !== "" && Number.isFinite(amount) && amount > 0;
    const revision = ++feeRevision;
    let fee = 0;
    let total = valid ? amount : 0;
    if (valid) {
      try {
        const quote = await api(`/api/transfers/fee?method=${TRANSFER_API[tf.method]}&amount=${encodeURIComponent(amount)}`);
        if (revision !== feeRevision || !$("#transferForm")) return;
        fee = Number(quote.fee);
        total = Number(quote.total);
      } catch {
        if (revision !== feeRevision || !$("#transferForm")) return;
      }
    }
    $("#tfSumAmount").textContent = formatMoney(valid ? amount : 0, currency);
    $("#tfSumFee").textContent = formatMoney(fee, currency);
    $("#tfSumTotal").textContent = formatMoney(total, currency);
    const short = valid && !!from && total > from.balance;
    $("#tfFunds").hidden = !short;
    const button = $("#tfSubmit");
    const ownBlocked = tf.method === "own" && (!tf.toId || acc(tf.toId)?.currency !== currency);
    button.disabled = !valid || short || transferBusy || ownBlocked;
    button.textContent = valid
      ? `${t("Перевести", "Аудару", "Transfer")} ${formatMoney(total, currency)}`
      : t("Перевести", "Аудару", "Transfer");
  }
  function reports() {
    const aid = reportAccountId();
    const curCode = acc(aid)?.currency || "KZT";
    const rep = state.report || { income: 0, expenses: 0, net: 0, byCategory: [], transactions: [] };
    const cats = rep.byCategory || [];
    const maxRaw = Math.max(0, ...cats.map(c => Number(c.amount || 0)));
    const max = maxRaw > 0 ? Math.ceil(maxRaw / 1000) * 1000 : 1000;
    const label = rm.toLocaleString("en-GB", { month: "long", year: "numeric" });
    const rows = rep.transactions || [];
    return `<main class="page"><div class="heading"><h1>Monthly report</h1><div class="report-controls">${
      state.accounts.length
        ? `<select id="reportAccount" class="report-account">${accountSimpleOptions(aid)}</select>`
        : ""
    }<div class="month"><button type="button" class="btn" id="mprev">←</button><b>${esc(label)}</b><button type="button" class="btn" id="mnext">→</button></div></div></div><section class="stats"><article class="card stat"><span class="eyebrow">Income</span><strong class="green money">${formatMoney(rep.income, curCode)}</strong></article><article class="card stat"><span class="eyebrow">Expenses</span><strong class="red money">${formatMoney(rep.expenses, curCode)}</strong></article><article class="card stat"><span class="eyebrow">Net balance</span><strong class="blue money">${formatMoney(rep.net, curCode)}</strong></article></section><section class="card chart-card"><h2>Expenses by category</h2><div class="chart-unit">${esc(curCode)}</div>${
      cats.length
        ? `<div class="chart"><div class="axis"><span style="top:0">${Math.round(max).toLocaleString("ru-RU")}</span><span style="top:33.33%">${Math.round((max * 2) / 3).toLocaleString("ru-RU")}</span><span style="top:66.66%">${Math.round(max / 3).toLocaleString("ru-RU")}</span><span style="bottom:0">0</span></div>${cats
            .map(c => {
              const val = Number(c.amount || 0);
              const h = max > 0 ? (val / max) * 90 : 0;
              return `<div class="baritem"><span class="barvalue" style="bottom:calc(${h}% + 8px)">${Math.round(val).toLocaleString("ru-RU")}</span><div class="bar" style="height:${h}%"></div><span class="barlabel">${esc(c.category)}</span></div>`;
            })
            .join("")}</div>`
        : '<p class="note">No expenses for this month</p>'
    }</section><section class="card pad"><h2>Transactions of the month</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th class="num">Amount</th></tr></thead><tbody>${
      rows.length
        ? rows
            .map(t => {
              const amt = Number(t.amount || 0);
              const isIncome = amt >= 0;
              const desc = t.description || T(t.type);
              return `<tr><td>${date(t.date)}</td><td>${esc(desc)}</td><td>${esc(t.category || "-")}</td><td>${isIncome ? "Income" : "Expense"}</td><td class="num ${isIncome ? "green" : "red"}">${formatMoney(Math.abs(amt), curCode)}</td></tr>`;
            })
            .join("")
        : '<tr><td colspan="5" class="muted">No operations for this period</td></tr>'
    }</tbody></table></div><p class="count">Showing ${rows.length} of ${rows.length} transactions</p></section></main>`;
  }

  function budget() {
    const expenseCats = state.categories.filter(c => c.type === "EXPENSE");
    const items = state.budget || [];
    const exceeded = items.filter(b => Number(b.limit) > 0 && Number(b.spent) > Number(b.limit));
    const label = bm.toLocaleString("en-GB", { month: "long", year: "numeric" });
    return `<main class="page"><div class="heading"><h1>Budget and categories</h1><div class="month"><button type="button" class="btn" id="bmprev">←</button><b>${esc(label)}</b><button type="button" class="btn" id="bmnext">→</button></div></div>${exceeded
      .map(
        b =>
          `<div class="alert warn budget-alert">${esc(b.categoryName)} budget exceeded by ${formatMoney(Number(b.spent) - Number(b.limit))}</div>`
      )
      .join("")}<div class="cols"><section class="card pad"><h2>Expense categories</h2><div>${expenseCats
      .map(
        c =>
          `<div class="catrow"><span>${esc(c.name)}</span><button type="button" class="icon rename-cat" data-cat-id="${c.id}" title="Rename category">${PENCIL}</button></div>`
      )
      .join("")}</div><form id="catform" class="cat-form"><label class="field"><span>New category name</span><input name="name" placeholder="Enter a category name" required><div id="caterror"></div></label><button class="btn primary full">Add category</button></form></section><section class="card pad"><h2>Monthly budget limits - ${esc(label)}</h2><form id="budgetform">${items
      .map(b => {
        const limit = Number(b.limit || 0);
        const spent = Number(b.spent || 0);
        const pct = Number(b.percent || 0);
        const over = limit > 0 && spent > limit;
        const warn = !over && limit > 0 && pct >= 90;
        const width = Math.min(100, Math.max(0, pct));
        return `<div class="budgetrow"><div class="budgettop"><div><strong>${esc(b.categoryName)}</strong>${
          over ? '<div class="budget-exceeded">Limit exceeded</div>' : ""
        }</div><label class="field"><span>Limit (KZT)</span><input type="number" min="0" step=".01" data-cat-id="${b.categoryId}" value="${limit.toFixed(2)}" required></label></div><div class="budgetmeta ${over ? "over" : ""}">${formatMoney(spent)} / ${formatMoney(limit)} (${pct}%)</div><div class="progress ${over ? "over" : warn ? "warn" : ""}"><i style="width:${width}%"></i></div></div>`;
      })
      .join("")}<div id="budgeterror"></div><div class="right"><button type="button" id="budgetCancel" class="btn">Cancel</button><button class="btn primary">Save limits</button></div></form></section></div></main>`;
  }

  function adminPanel() {
    const { summary, users, accounts: adminAccounts, transactions, search } = state.admin;
    const q = search.trim().toLowerCase();
    const filteredUsers = q
      ? users.filter(u => String(u.fullName || "").toLowerCase().includes(q) || String(u.email || "").toLowerCase().includes(q))
      : users;
    return `<main class="page"><div class="heading"><h1>Admin panel</h1></div><section class="stats"><article class="card stat admin-stat"><span class="eyebrow">Users</span><strong>${summary.users}</strong></article><article class="card stat admin-stat"><span class="eyebrow">Accounts</span><strong>${summary.accounts}</strong></article><article class="card stat admin-stat"><span class="eyebrow">Transactions</span><strong>${summary.transactions}</strong></article></section><div class="admin-stack"><section id="admin-users" class="card pad"><div class="search-head"><h2>Users</h2><label class="field"><span>Search users</span><input id="adminSearch" placeholder="Search by name or email" value="${esc(search)}"></label></div><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Accounts</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>${
      filteredUsers.length
        ? filteredUsers
            .map(u => {
              const blocked = u.status === "Blocked";
              return `<tr><td>${esc(u.fullName)}</td><td>${esc(u.email)}</td><td><span class="badge">${u.role === "ADMIN" ? "Admin" : "Customer"}</span></td><td>${u.accountsCount}</td><td>${badge(u.status || "Active")}</td><td class="num"><button type="button" class="btn admin-toggle-user" data-id="${u.id}" data-action="${blocked ? "unblock" : "block"}">${blocked ? "Unblock" : "Block"}</button></td></tr>`;
            })
            .join("")
        : '<tr><td colspan="6" class="muted">No users found</td></tr>'
    }</tbody></table></div></section><section id="admin-accounts" class="card pad"><h2>Accounts</h2><div class="table-wrap"><table><thead><tr><th>Account number</th><th>Owner</th><th>Name</th><th>Currency</th><th class="num">Balance</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>${
      adminAccounts.length
        ? adminAccounts
            .map(a => {
              const blocked = a.status === "Blocked";
              return `<tr><td>Account ${esc(a.number)}</td><td>${esc(a.owner || "-")}</td><td>${esc(a.name)}</td><td>${esc(a.currency)}</td><td class="num">${formatMoney(a.balance, a.currency)}</td><td>${badge(a.status)}</td><td class="num"><button type="button" class="btn admin-toggle-acc" data-id="${a.id}" data-action="${blocked ? "unblock" : "block"}">${blocked ? "Unblock" : "Block"}</button></td></tr>`;
            })
            .join("")
        : '<tr><td colspan="7" class="muted">No accounts found</td></tr>'
    }</tbody></table></div></section><section id="admin-transactions" class="card pad"><h2>Latest transactions</h2><p class="section-sub">Read-only: transactions cannot be edited or deleted</p><div class="table-wrap"><table><thead><tr><th>Transaction ID</th><th>Date</th><th>Type</th><th>Accounts</th><th class="num">Amount</th><th>Status</th><th>Category</th></tr></thead><tbody>${
      transactions.length
        ? transactions
            .map(
              t =>
                `<tr><td>${esc(String(t.uuid || t.id).slice(0, 8))}</td><td>${date(t.date)}</td><td>${esc(T(t.type))}</td><td>${esc(t.accounts || "-")}</td><td class="num">${formatMoney(t.amount, t.currency)}</td><td>${badge(T(t.status))}</td><td>${esc(t.category || "-")}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="7" class="muted">No transactions found</td></tr>'
    }</tbody></table></div></section></div></main>`;
  }

  function statementRows() {
    const st = state.statement || { opening: 0, income: 0, expenses: 0, closing: 0, operations: [] };
    const txById = new Map(state.transactions.map(t => [t.rawId, t]));
    const rows = [...(st.operations || [])].reverse().map(op => {
      const amount = Number(op.amount || 0);
      const tx = txById.get(op.id);
      let desc = op.description;
      if (!desc) {
        if (tx && tx.type === "Transfer") {
          desc = tx.from === sid() ? `Transfer to Account ${no(tx.to)}` : `Transfer from Account ${no(tx.from)}`;
        } else if (tx) {
          desc = op.category ? `${tx.type} - ${op.category}` : tx.type;
        } else {
          desc = op.category || "-";
        }
      }
      return {
        id: op.id,
        date: op.date,
        description: desc,
        category: op.category || "-",
        positive: amount >= 0,
        amount: Math.abs(amount),
        balance: Number(op.balance || 0),
      };
    });
    return {
      opening: Number(st.opening || 0),
      income: Number(st.income || 0),
      expenses: Number(st.expenses || 0),
      closing: Number(st.closing || 0),
      rows,
    };
  }

  function ops(rows) {
    return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="num">Amount</th><th class="num">Balance</th></tr></thead><tbody>${
      rows.length
        ? rows
            .map(
              t =>
                `<tr><td>${shortDate(t.date)}</td><td>${esc(t.description)}</td><td>${esc(t.category)}</td><td class="num ${t.positive ? "green" : "red"}">${t.positive ? "+" : "−"}${formatMoney(t.amount, acc(sid())?.currency)}</td><td class="num">${formatMoney(t.balance, acc(sid())?.currency)}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="5" class="muted">No operations for this period</td></tr>'
    }</tbody></table></div>`;
  }

  function summaryCards(d) {
    const c = acc(sid())?.currency || "KZT";
    return `<section class="stats four"><article class="card stat"><span class="eyebrow">Opening balance</span><strong class="money">${formatMoney(d.opening, c)}</strong></article><article class="card stat"><span class="eyebrow">Total income</span><strong class="green money">+${formatMoney(d.income, c)}</strong></article><article class="card stat"><span class="eyebrow">Total expenses</span><strong class="red money">−${formatMoney(d.expenses, c)}</strong></article><article class="card stat"><span class="eyebrow">Closing balance</span><strong class="blue money">${formatMoney(d.closing, c)}</strong></article></section>`;
  }

  function statement() {
    const d = statementRows();
    return `<main class="page"><div class="heading"><div><h1>Account statement</h1><p class="sub">Select an account and a period to view your operations</p></div></div><section class="card statement-filter"><div class="statement-fields"><label class="field"><span>Account</span><select id="statementAccount">${accountSimpleOptions(sid())}</select></label><label class="field"><span>From</span><input id="fromdate" type="date" value="${esc(period.from)}"></label><label class="field"><span>To</span><input id="todate" type="date" value="${esc(period.to)}"></label></div><div class="quickrow"><button type="button" class="quick ${period.k === "month" ? "active" : ""}" data-period="month">This month</button><button type="button" class="quick ${period.k === "last" ? "active" : ""}" data-period="last">Last month</button><button type="button" class="quick ${period.k === "three" ? "active" : ""}" data-period="three">Last 3 months</button><button type="button" class="quick ${period.k === "custom" ? "active" : ""}" data-period="custom">Custom</button><button type="button" id="showStatement" class="btn primary">Show statement</button></div></section>${summaryCards(
      d
    )}<section class="card operations"><div class="operations-head"><h2>Operations</h2><div class="buttons"><button type="button" id="pdf" class="btn primary">Download PDF</button><button type="button" id="csv" class="btn">Download CSV</button><button type="button" id="print" class="btn">Print</button></div></div>${ops(
      d.rows
    )}<p class="count">Showing ${d.rows.length} operations</p></section></main>`;
  }

  function preview() {
    const d = statementRows();
    const a = acc(sid()) || {};
    return `<header class="previewbar"><h1>Statement preview</h1><div class="buttons"><button type="button" id="printpdf" class="btn primary">Download PDF</button><button type="button" id="back" class="btn">Back</button></div></header><main class="preview"><article class="paper"><div class="paperhead"><div class="paperbrand">Banking Simulator</div><div class="papertitle"><h2>Account statement</h2><span class="eyebrow">Generated: ${date(generatedAt)}</span></div></div><div class="metagrid"><div class="meta"><span>Client: </span><strong>${esc(state.session.name)}</strong></div><div class="meta"><span>Currency: </span><strong>${esc(a.currency || "")}</strong></div><div class="meta"><span>Account: </span><strong>Account ${esc(a.no)} - ${esc(a.name)}</strong></div><div class="meta"><span>Period: </span><strong>${shortDate(period.from)} - ${shortDate(period.to)}</strong></div></div><div class="paper-summary"><div class="paper-summary-cell"><span class="eyebrow">Opening balance</span><strong class="money">${formatMoney(d.opening, acc(sid())?.currency)}</strong></div><div class="paper-summary-cell"><span class="eyebrow">Total income</span><strong class="money">${formatMoney(d.income, acc(sid())?.currency)}</strong></div><div class="paper-summary-cell"><span class="eyebrow">Total expenses</span><strong class="money">${formatMoney(d.expenses, acc(sid())?.currency)}</strong></div><div class="paper-summary-cell"><span class="eyebrow">Closing balance</span><strong class="blue money">${formatMoney(d.closing, acc(sid())?.currency)}</strong></div></div><h3>Operations</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th class="num">Amount</th><th class="num">Balance</th></tr></thead><tbody>${
      d.rows.length
        ? d.rows
            .map(
              t =>
                `<tr><td>${shortDate(t.date)}</td><td>${esc(t.description)}</td><td class="num">${t.positive ? "+" : "−"}${formatMoney(t.amount, acc(sid())?.currency)}</td><td class="num">${formatMoney(t.balance, acc(sid())?.currency)}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="4" class="muted">No operations for this period</td></tr>'
    }</tbody></table></div><footer class="paperfoot"><span>Educational project. All data is fictional.</span><span>Page 1 of 1</span></footer></article></main>`;
  }

  // Макет нарисован на холсте 1182×725 — масштабируем его под окно.
  function fitShell() {
    const z = innerWidth < 1000 ? 1 : Math.max(0.85, Math.min(innerWidth / 1182, innerHeight / 725));
    document.documentElement.style.setProperty("--od-z", z);
  }
  addEventListener("resize", fitShell);

  function bindCommon() {
    fitShell();
    $$("[data-open-menu]").forEach(b => {
      b.onclick = () => {
        const menu = $(".od-menu");
        if (menu) menu.open = !menu.open;
      };
    });
    $(".od-bell")?.addEventListener("click", () =>
      toast(creditText("Новых уведомлений нет", "Жаңа хабарлама жоқ", "No new notifications")));
    $$("[data-route]").forEach(b => {
      b.onclick = async () => {
        const target = b.dataset.route;
        if (target === "payments") paymentProvider = b.dataset.provider || "Mobile phone";
        if (b.dataset.sourceId) {
          state.fromId = b.dataset.sourceId;
          if (target === "statement") statementId = b.dataset.sourceId;
          if (target === "transfer") transferMode = "own";
        }
        state.route = target;
        if (state.session.role === "Admin") {
          render();
          const sec = document.getElementById(target);
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        try {
          await loadCurrentRoute();
        } catch (x) {
          toast(x.message, true);
        }
        render();
      };
    });
    $$('[data-action="new-account"]').forEach(b => {
      b.onclick = newModal;
    });
    $$(".go-transfer").forEach(b => {
      b.onclick = () => {
        state.fromId = b.dataset.id;
        state.route = "transfer";
        transferMode = "own";
        render();
      };
    });
    $$('[data-transfer-mode]').forEach(b => {
      b.onclick = () => {
        transferMode = b.dataset.transferMode;
        render();
      };
    });
    $$("[data-card-step]").forEach(b => {
      b.onclick = () => {
        const n = state.accounts.length;
        cardIndex = (cardIndex + Number(b.dataset.cardStep) + n) % n;
        render();
      };
    });
    $$("[data-card-action]").forEach(b => {
      b.onclick = () => {
        const card = selectedCard();
        if (!card) return;
        if (b.dataset.cardAction === "details") cardDetailsModal(card);
        else cardFreezeModal(card);
      };
    });
    $(".balance-toggle")?.addEventListener("click", () => {
      balanceVisible = !balanceVisible;
      try { localStorage.setItem(BALANCE_KEY, balanceVisible ? "0" : "1"); } catch {}
      render();
    });
    $$("[data-mybank-account]").forEach(b => {
      b.onclick = () => {
        myBankId = b.dataset.mybankAccount;
        render();
      };
    });
    $("[data-mybank-freeze]")?.addEventListener("click", () => {
      const card = myBankAccount();
      if (!card) return;
      const frozen = !frozenCards().has(card.id);
      setFrozen(card.id, frozen);
      render();
      toast(frozen
        ? creditText("Карта заморожена", "Карта тоқтатылды", "Card frozen")
        : creditText("Карта разморожена", "Карта қайта қосылды", "Card unfrozen"));
    });
    $("[data-mybank-details]")?.addEventListener("click", () => {
      const card = myBankAccount();
      if (card) cardDetailsModal(card);
    });
    $("#serviceSearch")?.addEventListener("input", e => {
      const value = e.target.value.trim().toLowerCase();
      $$("[data-service-name]").forEach(tile => {
        tile.hidden = Boolean(value) && !tile.dataset.serviceName.includes(value);
      });
    });
    $$("[data-lang]").forEach(b => {
      b.onclick = async () => {
        state.lang = b.dataset.lang;
        applyLang();
        render();
        if (state.session) {
          try {
            await api("/api/auth/language", "PUT", { language: langCode() });
          } catch (e) {}
        }
      };
    });
    $(".logout")?.addEventListener("click", async () => {
      try {
        await api("/api/auth/logout", "POST");
      } catch (e) {}
      state.session = null;
      state.accounts = [];
      state.transactions = [];
      state.categories = [];
      state.report = null;
      state.budget = [];
      state.statement = null;
      render();
    });
    $("#printpdf")?.addEventListener("click", () => window.print());
    $("#back")?.addEventListener("click", () => {
      state.route = "statement";
      render();
    });
  }

  const creditText = (ru, kk, en) => ({ RU: ru, KZ: kk, EN: en })[state.lang] || en;
  const products = window.bankCatalog.loans.map(loan => [
    loan.ru,
    loan.kk,
    loan.en,
    loan.amount,
    loan.rate,
    loan.effectiveRate,
    loan.years
  ]);

  const purposes = window.bankCatalog.loans.map(loan => [
    loan.purposeRu,
    loan.purposeKk,
    loan.purposeEn
  ]);

  function branches() {
        const t = creditText;

        const address = t(
            "Актау, 32-й микрорайон, дом 1",
            "Ақтау, 32-шағын аудан, 1-үй",
            "Building 1, Microdistrict 32, Aktau"
        );

        const mapUrl = "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent("Казахстан, Актау, 32 микрорайон, дом 1");

        return `
      <main class="page branches-page">
        <h1>${t("Филиалы", "Филиалдар", "Branches")}</h1>

        <div class="branches-layout">
          <article class="branch-location">
            <header class="branch-cover">
              <span class="branch-brand">${ORDA_LOGO} ORDA Bank</span>
              <h2>${t("Филиал в Актау", "Ақтау филиалы", "Aktau branch")}</h2>
            </header>

            <div class="branch-body">
              <div class="branch-address">
                <span class="branch-pin" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/>
                    <circle cx="12" cy="10" r="2.6"/>
                  </svg>
                </span>

                <div>
                  <span class="branch-label">
                    ${t("Адрес филиала", "Филиал мекенжайы", "Branch address")}
                  </span>
                  <address>${esc(address)}</address>
                </div>
              </div>

              <a class="branch-map-link" href="${esc(mapUrl)}"
                 target="_blank" rel="noopener noreferrer">
                ${t("Найти на карте", "Картадан іздеу", "Find on map")}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>

          <aside class="branch-about">
            <h2>${t("Об ORDA Bank", "ORDA Bank туралы", "About ORDA Bank")}</h2>
            <p>${t(
            "ORDA Bank — учебный цифровой банк. В личном кабинете можно управлять виртуальными счетами, делать переводы и следить за расходами.",
            "ORDA Bank — оқу мақсатындағы цифрлық банк. Жеке кабинетте виртуалды шоттарды басқаруға, ақша аударуға және шығындарды бақылауға болады.",
            "ORDA Bank is an educational digital bank. Use your dashboard to manage virtual accounts, make transfers and track spending."
        )}</p>

            <nav class="branch-services" aria-label="${t(
            "Разделы банка", "Банк бөлімдері", "Bank services"
        )}">
              <button type="button" data-route="mybank">
                ${navIcon("accounts")}
                ${t("Мои счета", "Менің шоттарым", "My accounts")}
                <span aria-hidden="true">→</span>
              </button>
              <button type="button" data-route="lending">
                ${navIcon("budget")}
                ${t("Кредитные программы", "Несие бағдарламалары", "Loan programmes")}
                <span aria-hidden="true">→</span>
              </button>
            </nav>
          </aside>
        </div>
      </main>`;
    }

    function lending() {
    const t = creditText;
    const groups = [[0,4,t("Кредиты наличными","Ақшалай несие","Cash loans")],[4,9,t("Ипотека","Ипотека","Mortgages")],[9,12,t("Автокредиты","Автонесие","Car loans")]];
    const catalog = groups.map(([start,end,title]) => `<section class="card"><h2>${title}</h2>${products.slice(start,end).map((p,i)=>{
      const facts = [[t("Сумма до","Ең жоғары сома","Maximum amount"),p[3]],[t("Ставка","Мөлшерлеме","Rate"),p[4]],[t("ГЭСВ","ЖТСМ","Effective annual rate"),p[5]],[t("Срок, до (лет)","Мерзім, дейін (жыл)","Maximum term (years)"),p[6]]];
      return `<details class="loan-product"><summary>${t(...p.slice(0,3))}</summary><p>${t(...purposes[start+i])}</p><dl>${facts.filter(pair=>pair[1]).map(([key,val])=>`<dt>${key}</dt><dd>${val}</dd>`).join("")}</dl></details>`;
    }).join("")}</section>`).join("");
    return `<main class="page"><h1>${t("Кредитование","Несиелер","Loans")}</h1><p>${t("Учебные условия ORDA Bank","ORDA Bank оқу шарттары","ORDA Bank illustrative terms")}</p><div class="loan-grid">${catalog}</div><section class="card"><h2>${t("Автокредит 12,6% · предварительный расчёт","12,6% автонесие · алдын ала есеп","12.6% car loan · estimate")}</h2><form id="estimate"><label class="field">${t("Сумма кредита, ₸","Несие сомасы, ₸","Loan amount, ₸")}<input name="principal" type="number" min="1500000" max="10000000" value="1500000" required></label><label class="field">${t("Срок в месяцах","Мерзімі, ай","Term in months")}<input name="months" type="number" min="1" max="84" value="6" required></label><output aria-live="polite"></output></form></section></main>`;
  }
    function savings() {
        const t = creditText;
        const sources = state.accounts.filter(account =>
            account.currency === "KZT" &&
            account.status === "Active" &&
            account.balance >= 1
        );

        const options = sources.map(account => `
      <option value="${esc(account.id)}">
        ${esc(account.name)} · ${esc(account.no)} · ${formatMoney(account.balance)}
      </option>
    `).join("");

        return `
      <main class="page orda-public">
        <h1>${t("Депозит", "Депозит", "Savings")}</h1>
        <section class="card">
          <h2>ORDA Savings</h2>
          <p>${t(
            "Накопительный счёт в тенге. Ставка — 0% годовых. Деньги можно вернуть через переводы между своими счетами.",
            "Теңгедегі жинақ шоты. Жылдық мөлшерлеме — 0%. Ақшаны өз шоттарыңыз арасында аудару арқылы қайтара аласыз.",
            "A tenge savings account with 0% annual interest. Move money back using transfers between your accounts."
        )}</p>

          ${sources.length ? `
            <form id="orda-savings-form" class="orda-form">
              <label class="field">
                ${t("Счёт для первого взноса", "Алғашқы жарнаға арналған шот", "Funding account")}
                <select name="sourceId" required>${options}</select>
              </label>

              <label class="field">
                ${t("Первый взнос, ₸", "Алғашқы жарна, ₸", "Initial deposit, ₸")}
                <input name="amount" type="number" min="1" step="0.01" required>
              </label>

              <button type="submit" class="btn primary">
                ${t("Открыть депозит и перевести деньги", "Депозит ашып, ақша аудару", "Open savings and transfer funds")}
              </button>
              <output aria-live="polite"></output>
            </form>
          ` : `
            <p>${t(
            "Для открытия нужен активный счёт в тенге с остатком от 1 ₸.",
            "Депозит ашу үшін қалдығы кемінде 1 ₸ болатын белсенді теңгелік шот қажет.",
            "You need an active KZT account with at least ₸1 to open savings."
        )}</p>
            <button type="button" data-route="mybank">
              ${t("Мои счета", "Менің шоттарым", "My accounts")}
            </button>
          `}
        </section>
      </main>`;
    }
  function bindView() {
    void bindBankPage();
      const searchInput = document.getElementById("bank-search-input");
      if (searchInput) {
          const results = document.getElementById("bank-search-results");
          let timer;
          let revision = 0;

          function hideResults() {
              clearTimeout(timer);
              revision++;
              results.hidden = true;
          }

          function searchServices() {
              const query = searchInput.value.trim();
              hideResults();
              if (!query) return;

              const request = revision;
              timer = setTimeout(async () => {
                  const params = new URLSearchParams({ q: query, lang: state.lang });
                  try {
                      const response = await fetch(`/api/bank-pages/services?${params}`, {
                          credentials: "same-origin"
                      });
                      if (!response.ok) throw new Error();

                      const html = await response.text();
                      if (request !== revision || !searchInput.isConnected) return;
                      results.innerHTML = html;
                      results.hidden = false;
                  } catch {
                      if (request !== revision) return;
                      results.textContent = creditText(
                          "Поиск временно недоступен", "Іздеу уақытша қолжетімсіз", "Search unavailable"
                      );
                      results.hidden = false;
                  }
              }, 180);
          }

          searchInput.addEventListener("input", searchServices);
          searchInput.addEventListener("focus", searchServices);
          searchInput.parentElement.addEventListener("focusout", event => {
              if (!searchInput.parentElement.contains(event.relatedTarget)) hideResults();
          });
          searchInput.addEventListener("keydown", event => {
              if (event.key === "Escape") hideResults();
              if (event.key === "Enter" && !results.hidden) {
                  event.preventDefault();
                  results.querySelector("button[data-route]")?.click();
              }
          });
          results.addEventListener("click", async event => {
              const button = event.target.closest("button[data-route]");
              if (!button) return;
              hideResults();
              state.route = button.dataset.route;
              try {
                  await loadCurrentRoute();
                  render();
              } catch (error) {
                  toast(error.message, true);
              }
          });
      }
      const savingsForm = document.getElementById("orda-savings-form");
      if (savingsForm) {
          savingsForm.onsubmit = async event => {
              event.preventDefault();

              const button = savingsForm.querySelector('button[type="submit"]');
              const output = savingsForm.querySelector("output");
              if (button.disabled) return;

              button.disabled = true;
              try {
                  await api("/api/savings", "POST", {
                      sourceId: savingsForm.elements.sourceId.value,
                      amount: savingsForm.elements.amount.value
                  });
              } catch (error) {
                  output.textContent = error.message;
                  button.disabled = false;
                  return;
              }

              output.textContent = creditText(
                  "Депозит открыт.", "Депозит ашылды.", "Savings account opened."
              );
              state.route = "mybank";
              try {
                  await loadCurrentRoute();
                  render();
              } catch {
                  output.textContent += " " + creditText(
                      "Обновите страницу, чтобы увидеть счёт.",
                      "Шотты көру үшін бетті жаңартыңыз.",
                      "Refresh the page to see your account."
                  );
              }
          };
      }
      const estimate = $("#estimate");
      if (estimate) {
          const output = estimate.querySelector("output");

          let timer;
          let revision = 0;

          function update() {
              clearTimeout(timer);
              const current = ++revision;

              if (!estimate.checkValidity()) {
                  output.textContent = creditText(
                      "Проверьте сумму и срок",
                      "Сома мен мерзімді тексеріңіз",
                      "Check amount and term"
                  );
                  return;
              }

              const params = new URLSearchParams({
                  principal: estimate.elements.principal.valueAsNumber,
                  months: estimate.elements.months.valueAsNumber
              });

              output.textContent = creditText("Расчёт…", "Есептелуде…", "Calculating…");

              timer = setTimeout(async () => {
                  if (!estimate.isConnected) return;

                  try {
                      const result = await api("/api/loans/car/estimate?" + params);
                      if (current !== revision || !estimate.isConnected) return;

                      const payment = creditText(
                          "Ежемесячный платёж", "Ай сайынғы төлем", "Monthly payment"
                      );
                      const total = creditText("Всего", "Барлығы", "Total");

                      output.textContent =
                          `${payment} · ${formatMoney(result.monthlyPayment)} | ` +
                          `${total} · ${formatMoney(result.totalPayment)}`;
                  } catch {
                      if (current !== revision || !estimate.isConnected) return;
                      output.textContent = creditText(
                          "Не удалось получить расчёт. Измените сумму или срок, чтобы повторить.",
                          "Есептеу сәтсіз аяқталды. Қайталау үшін соманы немесе мерзімді өзгертіңіз.",
                          "Could not calculate. Change the amount or term to try again."
                      );
                  }
              }, 200);
          }

          estimate.oninput = update;
          estimate.onsubmit = event => event.preventDefault();
          update();
      }
    if (state.route === "accounts") {
      $("#new")?.addEventListener("click", newModal);
    }

    if (state.route === "transfer") {
      $$("[data-transfer-method]").forEach(button => {
        button.onclick = () => {
          tf.method = button.dataset.transferMethod;
          render();
        };
      });
      const form = $("#transferForm");
      if (form) {
        form.querySelectorAll("[name=from]").forEach(radio => {
          radio.onchange = () => {
            state.fromId = radio.value;
            render();
          };
        });
        $("[data-transfer-swap]")?.addEventListener("click", () => {
          if (!tf.toId) return;
          const to = tf.toId;
          tf.toId = state.fromId;
          state.fromId = to;
          render();
        });
        const recipient = form.querySelector("[name=recipient]");
        recipient?.addEventListener("input", () => {
          if (tf.method === "card" || tf.method === "external") {
            const grouped = groupCard(recipient.value);
            if (grouped !== recipient.value) recipient.value = grouped;
          }
          tf.recipient[tf.method] = recipient.value;
        });
        $$("[data-recent-method]").forEach(button => {
          button.onclick = () => {
            const method = button.dataset.recentMethod;
            if (!TRANSFER_METHODS.includes(method) || method === "own") return;
            tf.method = method;
            tf.recipient[method] = method === "card" || method === "external"
              ? groupCard(button.dataset.recentValue) : button.dataset.recentValue;
            render();
          };
        });
        const amount = form.querySelector("[name=amount]");
        amount.addEventListener("input", () => {
          tf.amount = amount.value;
          updateTransferSummary();
        });
        $$("[data-amount]").forEach(button => {
          button.onclick = () => {
            tf.amount = button.dataset.amount;
            amount.value = tf.amount;
            updateTransferSummary();
          };
        });
        form.querySelector("[name=description]").addEventListener("input", e => {
          tf.description = e.target.value;
        });
        form.onsubmit = async e => {
          e.preventDefault();
          const t = creditText;
          const value = Number(tf.amount);
          if (!(value > 0)) {
            toast(t("Укажите сумму перевода больше 0", "0-ден асатын соманы көрсетіңіз", "Enter an amount greater than 0"), true);
            amount.focus();
            return;
          }
          if (tf.method !== "own" && !tf.recipient[tf.method].trim()) {
            toast(t("Укажите получателя", "Алушыны көрсетіңіз", "Enter the recipient"), true);
            recipient?.focus();
            return;
          }
          transferBusy = true;
          $("#tfSubmit").disabled = true;
          try {
            const result = await api("/api/transfers", "POST", {
              method: TRANSFER_API[tf.method],
              fromAccountId: Number(state.fromId),
              toAccountId: tf.method === "own" ? Number(tf.toId) : null,
              recipient: tf.method === "own" ? null : tf.recipient[tf.method].trim(),
              amount: value,
              description: tf.description.trim() || null,
            });
            tf.amount = "";
            tf.description = "";
            if (tf.method !== "own") tf.recipient[tf.method] = "";
            await loadCustomer();
            await loadTransferData();
            transferBusy = false;
            render();
            toast(`${t("Перевод выполнен", "Аударым орындалды", "Transfer completed")}: ${formatMoney(result.total, result.currency)}${result.recipientName ? " — " + result.recipientName : ""}`);
          } catch (x) {
            transferBusy = false;
            toast(x.message, true);
            updateTransferSummary();
          }
        };
        updateTransferSummary();
      }
    }

    if (state.route === "topup") {
      const form = $("#topupPageForm");
      form.querySelector("[name=account]").onchange = e => {
        state.fromId = e.target.value;
        render();
      };
      form.onsubmit = async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        $("#topupError").innerHTML = "";
        try {
          await api("/api/transactions/deposit", "POST", {
            accountId: Number(d.account), amount: Number(d.amount), categoryId: null,
            description: d.description || "Account top up",
          });
          await loadCustomer();
          state.route = "mybank";
          render();
          toast("Deposit completed");
        } catch (x) {
          $("#topupError").innerHTML = `<div class="alert bad">${esc(x.message)}</div>`;
        }
      };
    }

    if (state.route === "cash") {
      const form = $("#cashPageForm");
      form.querySelector("[name=account]").onchange = e => {
        state.fromId = e.target.value;
        render();
      };
      form.onsubmit = async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        $("#cashError").innerHTML = "";
        try {
          await api("/api/transactions/withdraw", "POST", {
            accountId: Number(d.account), amount: Number(d.amount), categoryId: Number(d.category),
            description: d.description || "Cash withdrawal",
          });
          await loadCustomer();
          state.route = "statement";
          await loadStatement();
          render();
          toast("Withdraw completed");
        } catch (x) {
          $("#cashError").innerHTML = `<div class="alert bad">${esc(x.message)}</div>`;
        }
      };
    }

    if (state.route === "payments") {
      const form = $("#paymentPageForm");
      $$('[name="providerPick"]').forEach(input => {
        input.onchange = () => {
          form.querySelector("[name=provider]").value = input.value;
          $("#paymentProviderTitle").textContent = input.value;
        };
      });
      form.querySelector("[name=account]").onchange = e => {
        state.fromId = e.target.value;
        render();
      };
      // Только отображение: сводка повторяет введённую сумму, комиссия 0.
      const amountInput = form.querySelector("[name=amount]");
      amountInput.addEventListener("input", () => {
        const value = Number(amountInput.value);
        const text = formatMoney(Number.isFinite(value) && value > 0 ? value : 0, acc(form.querySelector("[name=account]").value)?.currency || "KZT");
        $("#paySumAmount").textContent = text;
        $("#paySumTotal").textContent = text;
      });
      form.onsubmit = async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        $("#paymentError").innerHTML = "";
        try {
          await api("/api/transactions/withdraw", "POST", {
            accountId: Number(d.account), amount: Number(d.amount), categoryId: Number(d.category),
            description: `${d.provider}: ${d.reference}`,
          });
          await loadCustomer();
          state.route = "statement";
          await loadStatement();
          render();
          toast("Payment completed");
        } catch (x) {
          $("#paymentError").innerHTML = `<div class="alert bad">${esc(x.message)}</div>`;
        }
      };
    }

    if (state.route === "history") {
      const form = $("#filters");
      form.onsubmit = event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        if ((values.from && values.to && values.from > values.to) ||
            (values.min && values.max && Number(values.min) > Number(values.max))) {
          toast("Check the date and amount ranges", true);
          return;
        }
        filters = values;
        page = 0;
        render();
      };
      form.onreset = event => {
        event.preventDefault();
        filters = {};
        page = 0;
        render();
      };
      // Только отображение: полный ID операции копируется по клику.
      $$("[data-copy]").forEach(button => {
        button.onclick = async () => {
          try {
            await navigator.clipboard.writeText(button.dataset.copy);
            toast(creditText("ID операции скопирован", "Операция ID көшірілді", "Transaction ID copied"));
          } catch {
            toast(creditText("Не удалось скопировать ID", "ID көшіру мүмкін болмады", "Could not copy the ID"), true);
          }
        };
      });
      $("#prev").onclick = () => { page -= 1; render(); };
      $("#next").onclick = () => { page += 1; render(); };
    }

    if (state.route === "reports") {
      $("#reportAccount")?.addEventListener("change", async e => {
        state.reportAccountId = e.target.value;
        await loadReport();
        render();
      });
      $("#mprev").onclick = async () => {
        rm = new Date(rm.getFullYear(), rm.getMonth() - 1, 1);
        await loadReport();
        render();
      };
      $("#mnext").onclick = async () => {
        rm = new Date(rm.getFullYear(), rm.getMonth() + 1, 1);
        await loadReport();
        render();
      };
    }

    if (state.route === "budget") {
      $("#bmprev").onclick = async () => {
        bm = new Date(bm.getFullYear(), bm.getMonth() - 1, 1);
        await loadBudget();
        render();
      };
      $("#bmnext").onclick = async () => {
        bm = new Date(bm.getFullYear(), bm.getMonth() + 1, 1);
        await loadBudget();
        render();
      };
      $$(".rename-cat").forEach(b => {
        b.onclick = () => {
          const cat = state.categories.find(c => String(c.id) === String(b.dataset.catId));
          if (cat) renameCategoryModal(cat);
        };
      });
      $("#catform").onsubmit = async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target));
        $("#caterror").innerHTML = "";
        try {
          await api("/api/categories", "POST", { name: d.name });
          await loadBudget();
          render();
          toast("Category added");
        } catch (x) {
          $("#caterror").innerHTML = `<p class="error">${esc(x.message)}</p>`;
        }
      };
      $("#budgetCancel").onclick = () => render();
      $("#budgetform").onsubmit = async e => {
        e.preventDefault();
        $("#budgeterror").innerHTML = "";
        const limits = $$("#budgetform [data-cat-id]").map(inp => ({
          categoryId: Number(inp.dataset.catId),
          limit: Number(inp.value || 0),
        }));
        try {
          state.budget = await api("/api/budget", "PUT", { month: ym(bm), limits });
          render();
          toast("Budget limits saved");
        } catch (x) {
          $("#budgeterror").innerHTML = `<p class="error">${esc(x.message)}</p>`;
        }
      };
    }

    if (state.route.startsWith("admin")) {
      const searchInput = $("#adminSearch");
      if (searchInput) {
        searchInput.oninput = e => {
          const pos = e.target.selectionStart;
          state.admin.search = e.target.value;
          render();
          const nextInput = $("#adminSearch");
          if (nextInput) {
            nextInput.focus();
            nextInput.setSelectionRange(pos, pos);
          }
        };
      }
      $$(".admin-toggle-user").forEach(b => {
        b.onclick = async () => {
          const id = b.dataset.id;
          const action = b.dataset.action;
          try {
            await api(`/api/admin/users/${id}/${action}`, "POST");
            await loadAdmin();
            render();
            toast(action === "block" ? "User blocked" : "User unblocked");
          } catch (x) {
            toast(x.message, true);
          }
        };
      });
      $$(".admin-toggle-acc").forEach(b => {
        b.onclick = async () => {
          const id = b.dataset.id;
          const action = b.dataset.action;
          try {
            await api(`/api/admin/accounts/${id}/${action}`, "POST");
            await loadAdmin();
            render();
            toast(action === "block" ? "Account blocked" : "Account unblocked");
          } catch (x) {
            toast(x.message, true);
          }
        };
      });
    }

    if (state.route === "statement") {
      const read = () => {
        statementId = $("#statementAccount").value;
        period.from = $("#fromdate").value || period.from;
        period.to = $("#todate").value || period.to;
      };
      $("#showStatement").onclick = async () => {
        const button = $("#showStatement");
        const notice = document.createElement("p");
        notice.id = "statementFeedback";
        notice.setAttribute("role", "status");
        $("#statementFeedback")?.remove();
        button.closest(".statement-filter").append(notice);
        const message = (ru, kz, en) => ({ RU: ru, KZ: kz, EN: en })[state.lang] || en;
        const from = $("#fromdate").value;
        const to = $("#todate").value;
        if (!$("#statementAccount").value || !from || !to || from > to) {
          notice.textContent = message(
            "Выбери счёт и укажи корректный период.",
            "Шотты және дұрыс кезеңді таңдаңыз.",
            "Select an account and a valid date range."
          );
          return;
        }
        read();
        button.disabled = true;
        notice.textContent = message("Загружаем выписку…", "Үзінді жүктелуде…", "Loading statement…");
        try {
          await loadStatement();
          if (!button.isConnected) return;
          render();
          notice.textContent = message("Выписка обновлена.", "Үзінді жаңартылды.", "Statement updated.");
          $("#showStatement").closest(".statement-filter").append(notice);
        } catch (x) {
          notice.textContent = message("Не удалось загрузить выписку. ", "Үзіндіні жүктеу мүмкін болмады. ", "Could not load the statement. ") + x.message;
        } finally {
          button.disabled = false;
        }
      };
      $("#statementAccount").onchange = async () => {
        read();
        try {
          await loadStatement();
          render();
        } catch (x) {
          toast(x.message, true);
        }
      };
      $$("[data-period]").forEach(b => {
        b.onclick = async () => {
          statementId = $("#statementAccount").value;
          if (b.dataset.period === "custom") {
            period.k = "custom";
            period.from = $("#fromdate").value;
            period.to = $("#todate").value;
            render();
            return;
          }
          setPeriod(b.dataset.period);
          try {
            await loadStatement();
            render();
          } catch (x) {
            toast(x.message, true);
          }
        };
      });
      ["#fromdate", "#todate"].forEach(s => {
        $(s).onchange = () => {
          period.k = "custom";
        };
      });
      $("#pdf").onclick = async () => {
        read();
        try {
          await loadStatement();
          state.route = "preview";
          render();
        } catch (x) {
          toast(x.message, true);
        }
      };
      $("#print").onclick = () => window.print();
      $("#csv").onclick = downloadCsv;
    }
  }

  function downloadCsv() {
    const rows = [
      ["Date", "Description", "Category", "Amount", "Balance"],
      ...statementRows().rows.map(t => [
        shortDate(t.date),
        t.description,
        t.category,
        (t.positive ? 1 : -1) * t.amount,
        t.balance,
      ]),
    ];
    const csv = "\ufeff" + rows.map(r => r.map(v => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `statement-${no(sid())}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function toast(m, isError = false) {
    $("#toasts").innerHTML = `<div class="alert ${isError ? "bad" : "ok"} toast">${esc(m)}</div>`;
    setTimeout(() => {
      $("#toasts").innerHTML = "";
    }, 2500);
  }

  (async () => {
    try {
      const me = await api("/api/auth/me");
      setSession(me);
      state.route = me.role === "ADMIN" ? "admin-users" : "accounts";
      await loadCurrentRoute();
    } catch (e) {
      state.session = null;
    }
    render();
  })();
})();
