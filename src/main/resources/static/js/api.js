// Единый клиент REST API Spring Boot для всех страниц ORDA Digital.


import { SERVICE_CATEGORIES } from './service-catalog.js';
import { getLang, translateError, translateDynamic, t as tr } from './i18n.js';


function getLangSafe() {
  const l = String(getLang() || 'ru').toLowerCase();
  return ['kk', 'ru', 'en'].includes(l) ? l : 'ru';
}
const API_BASE = '/api';

// Все данные и операции идут через Spring Boot бэкенд и MySQL (/api/...). В браузере деньги и остатки не хранятся:
// старые локальные копии демо-данных удаляются при загрузке.
(function purgeLegacyLocalData() {
  try {
    ['orda_digital_sim_store_v2', 'orda_digital_sim_store_v3', 'orda_digital_sim_store_v4', 'orda_login_guard_v1'].forEach((k) => localStorage.removeItem(k));
  } catch {
    // хранилище недоступно — удалять нечего
  }
})();

function mapBackendUser(u) {
  const fullName = u.fullName || u.email || '';
  const firstName = fullName.trim().split(/\s+/)[0] || '';
  return {
    id: u.id,
    email: u.email,
    username: u.email,
    fullName,
    firstName,
    initials: (firstName[0] || '?').toUpperCase(),
    role: u.role === 'ADMIN' ? 'ADMIN' : 'CLIENT',
    language: u.language,
    phone: u.phone || '',
  };
}















async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (res.status === 401 && !options.noAuthRedirect) {
    window.location.href = '/login.html';
    throw new Error(translateError('Требуется авторизация'));
  }

  let body = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { message: text };
    }
  }

  if (!res.ok) {
    const serverMsg =
      body?.message ||
      body?.error ||
      (res.status === 403
        ? 'Недостаточно прав доступа для этой операции.'
        : res.status === 409
        ? 'Конфликт операции: проверьте баланс или лимит.'
        : 'Ошибка при обращении к серверу.');
    const err = new Error(translateError(serverMsg));
    err.status = res.status;
    throw err;
  }

  return body;
}

// ---------------------------------------------------------------------------
// Адаптеры «бэкенд → формат страниц» (деньги приходят строками BigDecimal, во фронтенде не округляются).
// ---------------------------------------------------------------------------
const moneyStr = (v) => (v === null || v === undefined ? '0.00' : String(v));

function mapBackendAccount(a, ownerName) {
  return {
    id: a.id,
    accountNumber: a.number,
    ownerLabel: a.kind === 'SAVINGS' ? 'ORDA Накопительный' : ownerName || a.name,
    title: a.name,
    name: a.name,
    currency: a.currency,
    balance: moneyStr(a.balance),
    status: String(a.status || 'ACTIVE').toUpperCase(),
    kind: a.kind,
    cardLast4: a.cardLast4,
    cardExpiry: a.cardExpiry,
  };
}

let accountsInFlight = null;

// Параллельные вызовы (страница + шапка) делят один запрос, чтобы не открыть несколько стартовых счетов.
function realAccounts() {
  accountsInFlight ||= loadRealAccounts().finally(() => {
    accountsInFlight = null;
  });
  return accountsInFlight;
}

async function loadRealAccounts() {
  let [list, me] = await Promise.all([request('/accounts'), request('/auth/me').catch(() => null)]);
  if (list.length === 0) {
    // У нового клиента ещё нет счетов: открываем основной KZT-счёт (с виртуальной картой).
    list = [
      await request('/accounts', {
        method: 'POST',
        body: JSON.stringify({ name: 'Текущий счёт', currency: 'KZT', initialDeposit: 0 }),
      }),
    ];
  }
  return list.map((a) => mapBackendAccount(a, me?.fullName));
}

function mapBackendCard(card, acc, holder, idx) {
  const digits = String(card.accountNumber || '').replace(/\D/g, '').padStart(8, '0').slice(-8);
  return {
    id: card.id,
    accountId: card.accountId,
    accountNumber: card.accountNumber,
    iban: `KZ00914002${digits}`,
    bik: 'ORDKAZ22',
    maskedNumber: `•••• •••• •••• ${card.last4}`,
    fullNumber: `•••• •••• •••• ${card.last4}`,
    expiry: card.expiry || '12/30',
    holderName: String(holder || '').toUpperCase(),
    type: 'VIRTUAL_VISA',
    variant: ['blue', 'emerald', 'gold'][idx % 3],
    // Заморозка и лимит хранятся в БД (таблица cards); заблокированный админом счёт даёт BLOCKED.
    status: acc && acc.status !== 'ACTIVE' ? 'BLOCKED' : card.status,
    frozenBy: card.status === 'FROZEN' ? 'CLIENT' : null,
    dailyLimit: moneyStr(card.dailyLimit),
    spentToday: moneyStr(card.spentToday),
  };
}

function txTitle(t) {
  switch (t.type) {
    case 'DEPOSIT':
      return t.description || 'Пополнение счёта';
    case 'WITHDRAWAL':
      return t.description || 'Снятие наличных';
    case 'FEE':
      return t.description || 'Комиссия за перевод';
    case 'EXTERNAL_TRANSFER':
      return t.description || 'Перевод в другой банк';
    case 'INTERNATIONAL_TRANSFER':
      return t.description || 'Международный перевод';
    case 'INVEST':
      return t.description || 'Перевод на инвест-счёт';
    default:
      return t.description || 'Перевод средств';
  }
}

// Одна запись истории с точки зрения конкретного счёта (перевод между своими счетами даёт две строки).
function mapBackendTx(t, accountId, accountNumber) {
  const incoming = t.toAccountId === accountId && t.fromAccountId !== accountId;
  return {
    id: `${t.id}-${accountId}`,
    txCode: t.uuid ? `TX-${String(t.uuid).slice(0, 8).toUpperCase()}` : `TX-${t.id}`,
    createdAt: t.createdAt,
    type: ['EXTERNAL_TRANSFER', 'INTERNATIONAL_TRANSFER', 'SAVINGS', 'INVEST'].includes(t.type) ? 'TRANSFER' : t.type,
    title: txTitle(t),
    counterparty: incoming ? t.fromAccountNumber || '' : t.toAccountNumber || '',
    accountNumber,
    categoryName:
      t.categoryName ||
      (t.type === 'INTERNATIONAL_TRANSFER' ? 'Международные переводы' : t.type === 'INVEST' ? 'Инвестиции' : t.type === 'DEPOSIT' ? 'Пополнение' : t.type === 'FEE' ? 'Комиссии' : t.type === 'SAVINGS' ? 'Накопления' : 'Переводы'),
    direction: incoming ? 'IN' : 'OUT',
    amount: moneyStr(t.amount),
    fee: moneyStr(t.fee ?? 0),
    status: t.status,
    comment: t.description || '',
    country: t.country || null,
    foreignAmount: t.foreignAmount != null ? `${t.foreignAmount} ${t.foreignCurrency}` : null,
  };
}

async function realAllTransactions() {
  const accounts = await realAccounts();
  const lists = await Promise.all(
    accounts.map(async (a) =>
      (await request(`/transactions?accountId=${a.id}`)).map((t) => mapBackendTx(t, a.id, a.accountNumber))
    )
  );
  return lists.flat().sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
}

function relativeDateLabel(iso) {
  const d = new Date(iso);
  const locale = getLangSafe() === 'kk' ? 'kk-KZ' : getLangSafe() === 'en' ? 'en-GB' : 'ru-RU';
  const hhmm = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `${tr('ui.today')}, ${hhmm}`;
  return `${d.toLocaleDateString(locale)}, ${hhmm}`;
}

// ---- Категории, бюджет, аналитика, платежи (настоящий бэкенд) ----
const currentMonth = (offset = 0) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Суммы складываем в копейках (целые числа), чтобы не накапливать ошибку double.
const toCents = (v) => Math.round(Number(v || 0) * 100);
const fromCents = (c) => (c / 100).toFixed(2);

async function realExpenseCategories() {
  const [cats, budget] = await Promise.all([
    request('/categories'),
    request(`/budget?month=${currentMonth()}`),
  ]);
  const byId = new Map(budget.map((b) => [b.categoryId, b]));
  return cats
    .filter((c) => c.type === 'EXPENSE')
    .map((c) => ({
      id: c.id,
      code: c.name.toUpperCase(),
      name: c.name,
      monthlyLimit: moneyStr(byId.get(c.id)?.limit ?? 0),
      spentThisMonth: moneyStr(byId.get(c.id)?.spent ?? 0),
    }));
}

// Категории расходов из каталога платежей, которых может не быть в базе: создаём их один раз.
const SERVICE_CATEGORY_NAMES = { 1: 'Связь и интернет', 2: 'Utilities', 3: 'Образование', 4: 'Transport', 5: 'Госуслуги и налоги' };

async function ensureServiceCategories() {
  const cats = await realExpenseCategories();
  const result = {};
  for (const [legacyId, name] of Object.entries(SERVICE_CATEGORY_NAMES)) {
    let found = cats.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (!found) {
      const created = await request('/categories', { method: 'POST', body: JSON.stringify({ name }) });
      found = { id: created.id };
    }
    result[legacyId] = found.id;
  }
  return result;
}

async function saveBudgetLimits(items) {
  await request('/budget', {
    method: 'PUT',
    body: JSON.stringify({
      month: currentMonth(),
      limits: items.map((x) => ({ categoryId: Number(x.id), limit: String(x.limit) })),
    }),
  });
}

// цвета графиков текущей темы из CSS-переменных --chart-1…6 (без импорта модуля тем, чтобы страница входа его не загружала)
const analyticsColors = () => [1, 2, 3, 4, 5, 6].map((i) => getComputedStyle(document.documentElement).getPropertyValue('--chart-' + i).trim());

async function monthExpenses(accounts, month) {
  const reports = await Promise.all(accounts.map((a) => request(`/reports/monthly?accountId=${a.id}&month=${month}`)));
  const cats = new Map();
  let total = 0;
  for (const r of reports) {
    total += toCents(r.expenses);
    for (const c of r.byCategory) cats.set(c.category, (cats.get(c.category) || 0) + toCents(c.amount));
  }
  return { total, cats };
}

async function realExpenseAnalytics(period) {
  const accounts = await realAccounts();
  const months = period === 'QUARTER' ? [0, -1, -2] : period === 'LAST_MONTH' ? [-1] : [0];
  const prevMonths = period === 'QUARTER' ? [-3, -4, -5] : [months[0] - 1];
  const cur = await Promise.all(months.map((o) => monthExpenses(accounts, currentMonth(o))));
  const prev = await Promise.all(prevMonths.map((o) => monthExpenses(accounts, currentMonth(o))));
  const cats = new Map();
  let total = 0;
  for (const m of cur) {
    total += m.total;
    for (const [k, v] of m.cats) cats.set(k, (cats.get(k) || 0) + v);
  }
  const prevTotal = prev.reduce((s, m) => s + m.total, 0);
  const delta = total - prevTotal;
  const pct = prevTotal > 0 ? (delta / prevTotal) * 100 : 0;
  const list = [...cats.entries()].sort((a, b) => b[1] - a[1]);
  return {
    totalExpenses: fromCents(total),
    monthlyDelta: (delta > 0 ? '+' : '') + fromCents(delta),
    monthlyDeltaPercent: (pct > 0 ? '+' : '') + pct.toFixed(1),
    categories: list.map(([name, c], i) => ({
      name,
      amount: fromCents(c),
      percent: total > 0 ? Number(((c / total) * 100).toFixed(1)) : 0,
      color: analyticsColors()[i % 6],
    })),
  };
}

const PAYMENT_PREFIX = 'Платёж: ';

async function realRecentPayments() {
  const txs = await realAllTransactions();
  return txs
    .filter((t) => t.type === 'WITHDRAWAL' && String(t.comment).startsWith(PAYMENT_PREFIX))
    .slice(0, 10)
    .map((t) => {
      const [provider, ...rest] = String(t.comment).slice(PAYMENT_PREFIX.length).split(' · ');
      return {
        id: t.id,
        txCode: t.txCode,
        createdAt: t.createdAt,
        providerName: provider,
        requisite: rest.join(' · '),
        accountNumber: t.accountNumber,
        expenseCategoryName: t.categoryName,
        amount: t.amount,
        fee: '0.00',
        status: t.status,
      };
    });
}

// Разделы без собственных бэкенд-контроллеров (кредиты, вклады-продукты, обучение, бонусы) ведут
// учёт в локальном хранилище, а ДЕНЬГИ двигают через настоящие операции бэкенда (deposit/withdraw, BigDecimal).




// ============================================================================
// Авторизация и профиль
// ============================================================================
export async function getCurrentUser() {
  return mapBackendUser(await request('/auth/me'));
}





export async function loginSession({ username, password }) {
    const email = String(username || '').trim();
  if (!email || !password) throw new Error(translateError('Введите email и пароль.'));
  const u = await request('/auth/login', {
    method: 'POST',
    noAuthRedirect: true,
    body: JSON.stringify({ email, password }),
  });
  sessionStorage.removeItem('orda_screen_locked');
  return mapBackendUser(u);
}

export async function registerSession({ fullName, email, password, confirmPassword }) {
  const cleanEmail = String(email || '').trim();
  if (String(fullName || '').trim().length < 2) throw new Error(translateError('Укажите имя и фамилию (минимум 2 символа).'));
  if (!cleanEmail.includes('@')) throw new Error(translateError('Укажите корректный email.'));
  if (!password || password.length < 8) throw new Error(translateError('Пароль должен содержать минимум 8 символов.'));
  if (password !== confirmPassword) throw new Error(translateError('Пароли не совпадают'));
  await request('/auth/register', {
    method: 'POST',
    noAuthRedirect: true,
    body: JSON.stringify({ email: cleanEmail, password, confirmPassword, fullName: fullName.trim(), language: getLangSafe() }),
  });
  const user = await loginSession({ username: cleanEmail, password });
  return user;
}

export async function logoutSession() {
  return request('/auth/logout', { method: 'POST' }).catch(() => ({ ok: true }));
}

export async function updateUserProfile({ fullName }) {
  return mapBackendUser(await request('/auth/profile', { method: 'PUT', body: JSON.stringify({ fullName }) }));
}

// ============================================================================
// Счета и карты
// ============================================================================
/** Общий баланс в тенге считает сервер по живым курсам (или справочным, если источник недоступен). */
export async function getAccountSummary() {
  const s = await request('/accounts/summary');
  return { totalKzt: moneyStr(s.totalKzt), usdKzt: Number(s.usdKzt), eurKzt: Number(s.eurKzt), ratesLive: s.ratesLive, ratesSource: s.ratesSource };
}

export async function getAccounts() {
  return realAccounts();
}

export async function openNewAccount({ title, currency = 'KZT', initialDeposit = 0 }) {
    const deposit = initialDeposit === '' || initialDeposit == null ? '0' : String(initialDeposit);
  if (!(Number(deposit) >= 0)) throw new Error(translateError('Первоначальный взнос должен быть 0 или больше.'));
  const created = await request('/accounts', {
    method: 'POST',
    body: JSON.stringify({ name: (title || '').trim() || `Новый счёт ${currency}`, currency, initialDeposit: deposit }),
  });
  return mapBackendAccount(created);
}

export async function topUpAccount({ accountId, amount }) {
    return request('/transactions/deposit', {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(accountId), amount: String(amount), description: 'Пополнение счёта' }),
  });
}

export async function withdrawCash({ accountId, amount }) {
    return request('/transactions/withdraw', {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(accountId), amount: String(amount), description: 'Снятие наличных' }),
  });
}

export async function getCards() {
    const [accounts, cards, me] = await Promise.all([realAccounts(), request('/cards'), request('/auth/me').catch(() => null)]);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return cards.map((c, i) => mapBackendCard(c, byId.get(c.accountId), me?.fullName, i));
}

// Полный номер карты запрашивается только в момент показа (владелец, ответ не кэшируется)
export async function getCardFullNumber(cardId) {
  return request(`/cards/${Number(cardId)}/number`, { cache: 'no-store' });
}

export async function toggleCardFreeze(cardId, nextStatus) {
    const card = (await getCards()).find((c) => c.id === Number(cardId));
  if (!card) throw new Error(translateError('Карта не найдена.'));
  if (card.status === 'BLOCKED') throw new Error(translateError('Карта заблокирована банком. Обратитесь в поддержку.'));
  await request(`/cards/${cardId}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status: nextStatus === 'ACTIVE' ? 'ACTIVE' : 'FROZEN' }),
  });
  return (await getCards()).find((c) => c.id === card.id);
}

export async function updateCardLimit(cardId, dailyLimit) {
    const num = Number(dailyLimit);
  if (!Number.isFinite(num) || num < 1000) throw new Error(translateError('Минимальный дневной лимит — 1 000,00 ₸.'));
  await request(`/cards/${cardId}/limit`, { method: 'PUT', body: JSON.stringify({ dailyLimit: num.toFixed(2) }) });
  return (await getCards()).find((c) => c.id === Number(cardId));
}

// ============================================================================
// Переводы (@Transactional)
// ============================================================================
export async function getTransferTariffs() {
  const list = await request('/transfers/tariffs');
  return Object.fromEntries(list.map((x) => [x.method, { percent: Number(x.percent), minimum: Number(x.minimum), label: x.label }]));
}

export async function getInternationalCountries() {
  return request('/transfers/international/countries');
}

/** Курс, комиссия и итог считает сервер; фронтенд только показывает ответ. */
export async function getInternationalQuote({ country, rail, currency, amount }) {
  const q = new URLSearchParams({ country, rail, currency, amount: String(amount) });
  return request('/transfers/international/quote?' + q.toString());
}

async function realInternationalTransfer(payload, from) {
  const d = payload.intlDetails;
  const res = await request('/transfers/international', {
    method: 'POST',
    body: JSON.stringify({
      fromAccountId: from.id,
      country: d.country,
      currency: d.currency,
      rail: d.rail === 'visa' ? 'VISA_DIRECT' : 'SWIFT',
      recipientName: d.recipientName,
      recipient: payload.rawRecipient,
      swiftBic: d.swift || null,
      amount: String(payload.amount),
      description: payload.comment || null,
      otpCode: payload.otpCode || null,
    }),
  });
  const after = (await realAccounts()).find((a) => a.id === from.id);
  return {
    id: res.transactionId,
    txCode: `TX-${String(res.uuid || res.transactionId).slice(0, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    type: 'TRANSFER',
    title: payload.methodTitle || 'Международный перевод',
    counterparty: res.recipientName,
    accountNumber: from.accountNumber,
    categoryName: 'Международные переводы',
    direction: 'OUT',
    amount: moneyStr(res.amount),
    fee: moneyStr(res.fee),
    total: moneyStr(res.total),
    status: res.status,
    comment: payload.comment || '',
    newBalance: after ? after.balance : '0.00',
    intlDetails: {
      ...d,
      rate: res.rate,
      convertedText: `${res.foreignAmount} ${res.foreignCurrency}`,
      eta: res.eta,
    },
  };
}

async function realTransfer(payload) {
  const accounts = await realAccounts();
  const from = accounts.find((a) => a.id === Number(payload.fromAccountId));
  if (!from) throw new Error(translateError('Счёт списания не найден.'));
  if (payload.method === 'international') return realInternationalTransfer(payload, from);
  // Заморозку карты и дневной лимит проверяет сервер (CardService), сообщение придёт в ошибке запроса.
  let method;
  if (payload.method === 'own') method = 'OWN';
  else if (payload.method === 'client') method = payload.channel === 'card' ? 'CARD' : 'PHONE';
  else if (payload.method === 'iban') method = 'ACCOUNT';
  else if (payload.method === 'other-bank') {
    if (payload.channel === 'phone') throw new Error(translateError('Перевод в другой банк возможен только по номеру карты.'));
    method = 'EXTERNAL';
  } else throw new Error(translateError('Этот способ перевода пока недоступен.'));

  const body = {
    method,
    fromAccountId: Number(payload.fromAccountId),
    amount: String(payload.amount),
    description: payload.comment || null,
    otpCode: payload.otpCode || null,
  };
  if (method === 'OWN') body.toAccountId = Number(payload.toAccountId);
  else body.recipient = payload.rawRecipient ?? payload.recipient;

  const res = await request('/transfers', { method: 'POST', body: JSON.stringify(body) });
  const after = (await realAccounts()).find((a) => a.id === from.id);
  return {
    id: res.transactionId,
    txCode: `TX-${String(res.uuid || res.transactionId).slice(0, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    type: 'TRANSFER',
    title: payload.methodTitle || 'Перевод средств',
    counterparty: res.recipientName || payload.recipient || '',
    accountNumber: from.accountNumber,
    categoryName: 'Переводы',
    direction: 'OUT',
    amount: moneyStr(res.amount),
    fee: moneyStr(res.fee),
    total: moneyStr(res.total),
    status: 'COMPLETED',
    comment: payload.comment || '',
    newBalance: after ? after.balance : '0.00',
  };
}

export async function executeTransfer(payload) {
  return realTransfer(payload);
}

// ============================================================================
// Транзакции, аналитика и бюджеты
// ============================================================================
export async function getHomeTransactions(limit = 5) {
    return (await realAllTransactions()).slice(0, limit).map((t) => ({
    id: t.id,
    title: t.title,
    subtitle: `Счёт ${t.accountNumber}`,
    dateLabel: relativeDateLabel(t.createdAt),
    direction: t.direction,
    amount: t.amount,
    status: t.status,
  }));
}

export async function getAllTransactions() {
  return realAllTransactions();
}

export async function getExpenseAnalytics(period = 'THIS_MONTH') {
  return realExpenseAnalytics(period);
}

export async function getExpenseCategories() {
  return realExpenseCategories();
}

export async function updateCategoryLimit(categoryId, monthlyLimit) {
    if (!(Number(monthlyLimit) >= 0)) throw new Error(translateError('Лимит не может быть отрицательным.'));
  await saveBudgetLimits([{ id: categoryId, limit: monthlyLimit }]);
  return (await realExpenseCategories()).find((c) => c.id === Number(categoryId));
}

export async function createExpenseCategory({ name, monthlyLimit = '50000.00' }) {
    const created = await request('/categories', { method: 'POST', body: JSON.stringify({ name: String(name || '').trim() }) });
  if (Number(monthlyLimit) > 0) await saveBudgetLimits([{ id: created.id, limit: monthlyLimit }]);
  return (await realExpenseCategories()).find((c) => c.id === created.id);
}

export async function updateExpenseCategoryName(categoryId, name) {
    await request(`/categories/${categoryId}`, { method: 'PUT', body: JSON.stringify({ name: String(name || '').trim() }) });
  return (await realExpenseCategories()).find((c) => c.id === Number(categoryId));
}

export async function saveAllCategoryLimits(updates) {
    for (const item of updates || []) {
    if (!(Number(item.monthlyLimit) >= 0)) throw new Error(translateError('Лимит не может быть отрицательным.'));
  }
  await saveBudgetLimits((updates || []).map((u) => ({ id: u.id, limit: u.monthlyLimit })));
  return realExpenseCategories();
}

// ============================================================================
// Платежи
// ============================================================================
export async function getServiceCatalog() {
  const ids = await ensureServiceCategories();
  return structuredClone(SERVICE_CATEGORIES).map((c) => ({
    ...c,
    defaultExpenseCategoryId: ids[c.defaultExpenseCategoryId] ?? c.defaultExpenseCategoryId,
  }));
}

function mapTemplate(x) {
  return {
    id: x.id,
    title: x.title,
    categoryId: x.categoryId,
    providerId: x.providerId,
    requisite: x.requisite,
    amount: moneyStr(x.amount),
    expenseCategoryId: x.expenseCategoryId,
  };
}

/** Шаблоны платежей хранятся в таблице payment_templates (MySQL). */
export async function getPaymentTemplates() {
  return (await request('/payment-templates')).map(mapTemplate);
}

export async function createPaymentTemplate(tpl) {
  const list = await request('/payment-templates', {
    method: 'POST',
    body: JSON.stringify({
      title: tpl.title || tpl.providerName || 'Мой шаблон',
      categoryId: tpl.categoryId || null,
      providerId: tpl.providerId,
      requisite: tpl.requisite,
      amount: String(tpl.amount || '0'),
      expenseCategoryId: tpl.expenseCategoryId || null,
    }),
  });
  return list.map(mapTemplate);
}

export async function getRecentPayments() {
  return realRecentPayments();
}

/** Платёж и комиссию проводит сервер (/api/payments): комиссия берётся из его тарифов, а не от браузера. */
export async function createPayment(payload) {
  if (!(Number(payload.amount) > 0)) throw new Error(translateError('Сумма платежа должна быть больше нуля.'));
  const r = await request('/payments', {
    method: 'POST',
    body: JSON.stringify({
      accountId: Number(payload.accountId),
      providerId: payload.providerId,
      providerName: payload.providerName,
      requisite: payload.requisite,
      amount: String(payload.amount),
      expenseCategoryId: Number(payload.expenseCategoryId) || null,
    }),
  });
  return {
    id: r.id,
    txCode: `TX-${String(r.uuid || r.id).slice(0, 8).toUpperCase()}`,
    createdAt: r.createdAt,
    providerName: r.providerName,
    requisite: r.requisite,
    accountNumber: r.accountNumber,
    expenseCategoryName: r.expenseCategoryName || 'Прочее',
    amount: moneyStr(r.amount),
    fee: moneyStr(r.fee),
    status: r.status,
    newBalance: moneyStr(r.newBalance),
  };
}

// ============================================================================
// Кредиты
// ============================================================================
export async function getCreditSummary() {
  const s = await request('/credits/summary');
  return {
    hasActiveCredit: s.hasActiveCredit,
    productName: s.productName,
    productSubtitle: s.productSubtitle,
    remainingDebt: moneyStr(s.remainingDebt),
    nextPaymentDate: s.nextPaymentDate,
  };
}

/** Программы, ставки и лимиты кредитов задаёт сервер (CreditService); сумма и срок проверяются на сервере. */
export async function getCreditPrograms() {
  const groups = await request('/credits/programs');
  const map = (list) => list.map((p) => ({ id: p.id, name: p.name, rate: String(p.rate), maxAmount: moneyStr(p.maxAmount), maxMonths: p.maxMonths }));
  return { cash: map(groups.cash), mortgage: map(groups.mortgage), auto: map(groups.auto) };
}

function mapCredit(c) {
  return {
    id: c.id,
    programName: c.programName,
    rate: String(c.rate),
    principal: moneyStr(c.principal),
    remainingDebt: moneyStr(c.remainingDebt),
    monthlyPayment: moneyStr(c.monthlyPayment),
    monthsTotal: c.monthsTotal,
    monthsPaid: c.monthsPaid,
    status: c.status,
    nextPaymentDate: c.nextPaymentDate,
    createdAt: c.createdAt,
  };
}

export async function getActiveCredits() {
  return (await request('/credits')).map(mapCredit);
}

export async function applyForCredit({ programId, programName, amount, months, accountId }) {
  const credit = await request('/credits/apply', {
    method: 'POST',
    body: JSON.stringify({ programId: programId || null, programName, amount: String(amount), months: Number(months), accountId: Number(accountId) }),
  });
  return mapCredit(credit);
}

/** Очередной платёж по кредиту или (full = true) полное погашение; сумму и проценты считает сервер. */
export async function payCredit({ creditId, accountId, full = false }) {
  const credit = await request(`/credits/${creditId}/pay`, {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(accountId), full }),
  });
  return mapCredit(credit);
}

// ============================================================================
// Накопления и копилки
// ============================================================================
export async function getDepositProducts() {
    return (await request('/deposits/products')).map((p) => ({
    id: p.id,
    name: p.name,
    shortDesc: p.description,
    annualRate: String(p.annualRate),
    minAmount: moneyStr(p.minAmount),
    defaultMonths: p.defaultMonths,
    isFlexible: p.flexible,
    canPartialWithdraw: p.flexible,
  }));
}

function mapDeposit(d) {
  return {
    id: d.id,
    productId: d.productId,
    name: d.name,
    accountNumber: d.number,
    balance: moneyStr(d.balance),
    accruedInterest: moneyStr(d.accruedInterest),
    annualRate: String(d.annualRate),
    termMonths: d.termMonths,
    openedAt: d.openedAt,
    canPartialWithdraw: d.canWithdraw,
    status: d.status,
  };
}

function mapGoal(g) {
  return {
    id: g.id,
    title: g.title,
    category: g.category,
    accountNumber: g.number,
    currentAmount: moneyStr(g.savedAmount),
    targetAmount: moneyStr(g.targetAmount),
    annualRate: '13.5',
  };
}

export async function getSavingsAccounts() {
  return (await request('/deposits')).map(mapDeposit);
}

export async function getSavingsGoals() {
  return (await request('/savings/goals')).map(mapGoal);
}

export async function openDeposit({ productId, sourceAccountId, amount, termMonths }) {
    const d = await request('/deposits', {
    method: 'POST',
    body: JSON.stringify({ productId, sourceAccountId: Number(sourceAccountId), amount: String(amount), termMonths: termMonths ? Number(termMonths) : null }),
  });
  return mapDeposit(d);
}

export async function transferSavings({ savingsId, checkingAccountId, amount, direction }) {
    const action = direction === 'TOP_UP' ? 'top-up' : 'withdraw';
  const d = await request(`/deposits/${savingsId}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(checkingAccountId), amount: String(amount) }),
  });
  return mapDeposit(d);
}

export async function createSavingsGoal({ title, category, targetAmount }) {
    const g = await request('/savings/goals', {
    method: 'POST',
    body: JSON.stringify({ title, category, targetAmount: String(targetAmount) }),
  });
  return mapGoal(g);
}

export async function topUpSavingsGoal({ goalId, checkingAccountId, amount }) {
    const g = await request(`/savings/goals/${goalId}/top-up`, {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(checkingAccountId), amount: String(amount) }),
  });
  return mapGoal(g);
}

// ============================================================================
// Обучение и Бонусы
// ============================================================================
function mapContract(c) {
  return {
    id: c.id,
    institution: c.institution,
    contractNumber: c.contractNumber,
    studentName: c.studentName,
    semesterLabel: c.semesterLabel,
    dueDate: c.dueDate,
    totalFee: moneyStr(c.totalFee),
    paidAmount: moneyStr(c.paidAmount),
    status: c.status,
  };
}

export async function getEducationContracts() {
  return (await request('/education/contracts')).map(mapContract);
}

export async function payEducationContract({ contractId, accountId, amount }) {
  const r = await request(`/education/contracts/${contractId}/pay`, {
    method: 'POST',
    body: JSON.stringify({ accountId: Number(accountId), amount: String(amount) }),
  });
  return { contract: mapContract(r.contract), bonusEarned: moneyStr(r.bonusEarned) };
}

function mapBonuses(b) {
  return {
    balanceBonuses: moneyStr(b.balanceBonuses),
    thisMonthEarned: moneyStr(b.thisMonthEarned),
    cashbackRateDefault: String(b.cashbackRateDefault),
    categories: b.categories.map((c) => ({ id: c.id, name: c.name, rate: String(c.rate), selected: c.selected })),
    offers: b.offers,
  };
}

export async function getBonusesSummary() {
  return mapBonuses(await request('/bonuses'));
}

export async function toggleBonusCategory(categoryId) {
  return mapBonuses(await request(`/bonuses/categories/${encodeURIComponent(categoryId)}/toggle`, { method: 'PUT' }));
}

export async function redeemBonuses({ accountId }) {
  const r = await request('/bonuses/redeem', { method: 'POST', body: JSON.stringify({ accountId: Number(accountId) }) });
  return { redeemed: moneyStr(r.redeemed), accountNumber: r.accountNumber };
}

// ============================================================================
// Уведомления (с отслеживанием непрочитанных)
// ============================================================================
function mapNotification(n) {
  return {
    id: n.id,
    type: n.type,
    titleText: n.titleText,
    msgText: n.msgText,
    amount: n.amount === null || n.amount === undefined ? null : moneyStr(n.amount),
    currency: n.currency,
    account: n.account,
    actionHref: n.actionHref,
    createdAt: n.createdAt,
    read: n.read,
  };
}

/** Уведомления создаёт сервер (таблица notifications): зачисления, входящие переводы, лимиты бюджета. */
export async function getNotifications() {
  return (await request('/notifications')).map(mapNotification);
}

export async function markAllNotificationsRead() {
  return (await request('/notifications/read-all', { method: 'PUT' })).map(mapNotification);
}

export async function clearNotifications() {
  await request('/notifications', { method: 'DELETE' });
  return [];
}

// ============================================================================
// Инвестиции, биржа акций и обмен валют (с реальными котировками и курсами FX)
// ============================================================================
const SYMBOL_OF = { USD: '$', EUR: '€', KZT: 'KZT' };

function mapInvestState(s) {
  const r = s.rates;
  return {
    balances: Object.fromEntries(Object.entries(s.balances).map(([k, v]) => [k, moneyStr(v)])),
    rates: {
      USD_KZT: Number(r.usdKzt), USD_DELTA: Number(r.usdDelta),
      EUR_KZT: Number(r.eurKzt), EUR_DELTA: Number(r.eurDelta),
      RUB_KZT: Number(r.rubKzt), RUB_DELTA: Number(r.rubDelta),
      EUR_USD: Number(r.eurUsd),
      historyLabels: r.historyLabels,
      usdHistory: r.usdHistory.map(Number),
      eurHistory: r.eurHistory.map(Number),
      sourceLabel: r.sourceLabel,
      lastSyncedAt: r.lastSyncedAt,
    },
    stocks: s.stocks.map((x) => ({
      symbol: x.symbol, name: x.name, price: Number(x.price), change: Number(x.change),
      changePct: Number(x.changePct), history: x.history.map(Number),
    })),
    holdings: s.holdings.map((h) => ({ symbol: h.symbol, name: h.name, quantity: h.quantity, avgBuyPrice: Number(h.avgBuyPrice) })),
    investTransactions: s.investTransactions.map((o) => ({
      id: o.id, createdAt: o.createdAt, type: o.type, title: o.title, subtitle: o.subtitle,
      amount: moneyStr(o.amount), currency: SYMBOL_OF[o.currency] || o.currency,
    })),
  };
}

// Котировки, курсы, баланс и сделки хранит и считает сервер (/api/invest, таблицы stock_quotes, invest_balances,
// stock_holdings, invest_operations). Фронтенд только показывает ответ.
export async function syncRealMarketQuotes() {
  return mapInvestState(await request('/invest/quotes'));
}

/** Публичные котировки для страницы входа (без авторизации). */
export async function getPublicMarketState() {
  const m = await request('/live-market', { noAuthRedirect: true });
  return { ...mapInvestState({ balances: {}, rates: m.rates, stocks: m.stocks, holdings: [], investTransactions: [] }), ratesLive: m.ratesLive, stocksNote: m.stocksNote };
}

export async function getInvestState() {
  return mapInvestState(await request('/invest'));
}

export async function tickMarketQuotes() {
  return syncRealMarketQuotes();
}

export async function tradeStock({ symbol, side, quantity }) {
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty <= 0) throw new Error(translateError('Укажите целое количество акций (минимум 1).'));
  return mapInvestState(await request('/invest/trade', { method: 'POST', body: JSON.stringify({ symbol, side, quantity: qty }) }));
}

export async function exchangeCurrency({ fromCurrency, toCurrency, amount }) {
  const res = await request('/invest/exchange', {
    method: 'POST',
    body: JSON.stringify({ fromCurrency, toCurrency, amount: String(amount) }),
  });
  return { invest: mapInvestState(res.invest), received: moneyStr(res.received) };
}

export async function depositInvestAccount({ currency, amount, sourceAccountId }) {
  if (!sourceAccountId) throw new Error(translateError('Выберите банковский счёт для списания.'));
  return mapInvestState(await request('/invest/deposit', {
    method: 'POST',
    body: JSON.stringify({ currency, amount: String(amount), sourceAccountId: Number(sourceAccountId) }),
  }));
}

// ============================================================================
// Поддержка и сброс учебных данных
// ============================================================================
function mapTicket(x) {
  return { dbId: x.dbId, id: x.id, topic: x.topic, message: x.message, status: x.status, answer: x.answer, answeredAt: x.answeredAt, createdAt: x.createdAt, messages: x.messages || [] };
}

/** Обращение сохраняется в таблице support_tickets (MySQL). */
export async function submitSupportTicket({ topic, message }) {
  return mapTicket(await request('/support/tickets', { method: 'POST', body: JSON.stringify({ topic, message }) }));
}

/** Клиент дописывает сообщение в своё обращение (таблица ticket_messages). */
export async function addSupportTicketMessage(ticketDbId, text) {
  return mapTicket(await request(`/support/tickets/${ticketDbId}/messages`, { method: 'POST', body: JSON.stringify({ text }) }));
}

export async function getMySupportTickets() {
  return (await request('/support/tickets')).map(mapTicket);
}

// ============================================================================
// Центр безопасности (ORDA Shield)
// ============================================================================
// ---- ORDA Shield: всё хранится и проверяется на сервере (/api/security, таблицы security_settings, security_events, user_sessions) ----
function mapSecurityState(s) {
  return {
    pinEnabled: s.pinEnabled,
    pinSet: s.pinSet,
    twoFactorEnabled: s.twoFactorEnabled,
    twoFactorThreshold: Number(s.twoFactorThreshold),
    autoLockMinutes: s.autoLockMinutes,
    blockOnlinePayments: s.blockOnlinePayments,
    blockInternational: s.blockInternational,
    lastPasswordChangeAt: s.passwordChangedAt,
    auditLog: (s.auditLog || []).map((e) => ({ ...e })),
    sessions: (s.sessions || []).map((x) => ({ id: x.id, device: x.device, location: x.location, lastActive: x.lastActive, current: x.current })),
  };
}

export async function getSecurityState() {
  return mapSecurityState(await request('/security'));
}

export async function updateSecuritySettings(patch = {}) {
  const body = {};
  for (const k of ['pinEnabled', 'pinCode', 'twoFactorEnabled', 'autoLockMinutes', 'blockOnlinePayments', 'blockInternational']) {
    if (patch[k] !== undefined) body[k] = patch[k];
  }
  if (patch.twoFactorThreshold !== undefined) body.twoFactorThreshold = String(patch.twoFactorThreshold);
  return mapSecurityState(await request('/security/settings', { method: 'PUT', body: JSON.stringify(body) }));
}

/** Проверка PIN на сервере: при неверном PIN бросает ошибку с остатком попыток или временем блокировки. */
export async function verifySecurityPin(pin) {
  await request('/security/pin/verify', { method: 'POST', body: JSON.stringify({ pin: String(pin || '').trim() }) });
  return true;
}

export async function changeUserPassword({ currentPassword, newPassword }) {
  await request('/security/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
  return true;
}

export async function logSecurityEvent({ type = 'INFO', title, details = '', level = 'INFO' }) {
  await request('/security/events', { method: 'POST', body: JSON.stringify({ type, title, details, level }) });
}

export async function terminateOtherSessions() {
  await request('/security/sessions/terminate-others', { method: 'POST' });
  return getSecurityState();
}

/** Запрашивает у сервера одноразовый код 2FA (в учебном проекте SMS нет, код приходит в ответе). */
export async function requestSecurityOtp() {
  return request('/security/otp', { method: 'POST' });
}

// ============================================================================
// Административный кабинет и управление защитой ORDA Shield
// ============================================================================
export async function getAdminDashboardData() {
  const [dash, tickets, events, personal, me] = await Promise.all([
    request('/admin/dashboard'),
    request('/admin/support/tickets'),
    request('/admin/security-events'),
    getSecurityState(),
    getCurrentUser(),
  ]);
  const clientRows = dash.clients.map((u) => ({ ...u, username: u.email }));
  return {
    user: me,
    clients: clientRows.filter((u) => u.role !== 'ADMIN'),
    admins: clientRows.filter((u) => u.role === 'ADMIN'),
    accounts: dash.cards.map((c) => ({ id: c.id, accountNumber: c.accountNumber, currency: c.currency, balance: c.balance })),
    cards: dash.cards.map((c) => ({
      id: c.id,
      maskedNumber: `•••• •••• •••• ${c.last4}`,
      holderName: String(c.holderName || '').toUpperCase(),
      accountNumber: c.accountNumber,
      status: c.status,
      dailyLimit: String(c.dailyLimit),
    })),
    transactions: dash.operations.map((o) => ({
      createdAt: o.createdAt,
      title: o.description || o.type,
      txCode: `TX-${String(o.uuid).slice(0, 8).toUpperCase()}`,
      counterparty: o.status,
      accountNumber: o.accounts,
      direction: o.type === 'DEPOSIT' ? 'IN' : 'OUT',
      amount: String(o.amount),
    })),
    // Настройки Shield — самого администратора; журнал — события всех клиентов из таблицы security_events.
    security: {
      ...personal,
      auditLog: events.map((e) => ({
        id: e.id, createdAt: e.createdAt, type: e.type, title: e.title, level: e.level,
        details: [e.userEmail, e.details].filter(Boolean).join(' · '),
      })),
    },
    tickets: tickets.map((x) => ({ dbId: x.dbId, id: x.id, topic: x.topic, message: x.message, messages: x.messages || [], status: x.status,
      answer: x.answer, createdAt: x.createdAt, userEmail: x.userEmail })),
    loginGuard: { fails: dash.stats.lockedUsers, lockedUntil: 0, isLocked: dash.stats.lockedUsers > 0 },
    flow: (dash.flow || []).map((p) => ({ month: p.month, income: Number(p.income), expenses: Number(p.expenses) })),
    stats: {
      totalLiquidityKzt: String(dash.stats.totalLiquidityKzt),
      totalVolumeKzt: String(dash.stats.totalVolumeKzt),
      clientsCount: dash.stats.clientsCount,
      accountsCount: dash.stats.accountsCount,
      cardsCount: dash.stats.cardsCount,
      frozenCardsCount: dash.stats.frozenCardsCount,
      warningEvents: dash.stats.warningEvents,
      txCount: dash.stats.txCount,
      openTickets: dash.stats.openTickets,
    },
  };
}

export async function adminToggleCardFreeze(cardId, currentlyBlocked) {
  await request(`/admin/cards/${cardId}/${currentlyBlocked ? 'unblock' : 'block'}`, { method: 'POST' });
}

export async function adminUpdateCardLimit(cardId, dailyLimit) {
  const num = Number(dailyLimit);
  if (!Number.isFinite(num) || num < 1000) throw new Error(translateError('Минимальный дневной лимит — 1 000 ₸.'));
  await request(`/admin/cards/${cardId}/limit`, { method: 'PUT', body: JSON.stringify({ dailyLimit: num.toFixed(2) }) });
}

export async function adminUnlockLoginGuard() {
  return request('/admin/users/unlock-logins', { method: 'POST' });
}

export async function adminReplyTicket(ticketDbId, answer) {
  return request(`/admin/support/tickets/${ticketDbId}/reply`, { method: 'POST', body: JSON.stringify({ answer }) });
}

export async function adminCloseTicket(ticketDbId) {
  return request(`/admin/support/tickets/${ticketDbId}/close`, { method: 'POST' });
}

export async function adminSetUserActive(userId, active) {
  return request(`/admin/users/${userId}/${active ? 'unblock' : 'block'}`, { method: 'POST' });
}

export async function getAvailableAiModels() {
  try {
    const res = await fetch('/api/ai-models');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.models) ? data.models : [];
  } catch {
    return [];
  }
}

export async function askOrdaAi({
  message,
  lang = 'ru',
  history = [],
  contextOverride = null,
  onChunk = null,
}) {
  // Данные клиента сервер берёт из БД сам; из браузера контекст не отправляется (приватность и защита от подмены).
  const snapshot = {};
  const wantStream = typeof onChunk === 'function';

  const sendRequest = async (useStream) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const res = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message,
          lang,
          history,
          context: snapshot,
          stream: useStream,
        }),
      });
      return res;
    } finally {
      clearTimeout(timer);
    }
  };

  let res;
  try {
    res = await sendRequest(wantStream);
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(translateError('Сервер ORDA AI не успел ответить. Попробуйте ещё раз.'));
    }
    throw new Error(translateError('Не удалось связаться с сервером ORDA AI.'));
  }

  const ctype = res.headers.get('content-type') || '';
  if (wantStream && res.ok && ctype.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullReply = '';
    let resolvedModel = null;

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonPart = line.slice(5).trim();
          if (!jsonPart) continue;
          try {
            const evt = JSON.parse(jsonPart);
            if (evt.type === 'delta' && typeof evt.text === 'string') {
              fullReply += evt.text;
              onChunk(fullReply);
            } else if (evt.type === 'done' && evt.model) {
              resolvedModel = evt.model;
            }
          } catch {
            // ignore partial event line
          }
        }
      }
    } catch {
      // fall through to JSON retry below if stream broke early
    }

    if (fullReply.trim()) {
      return { ok: true, reply: fullReply.trim(), model: resolvedModel };
    }

    // Automatic JSON fallback if SSE stream closed without text
    res = await sendRequest(false);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    throw new Error(translateError('Сервер ORDA AI вернул некорректный ответ.'));
  }
  if (!res.ok || !data?.ok || !data?.reply) {
    throw new Error(translateError(data?.error || `Ошибка сервера ORDA AI (${res.status}).`));
  }
  if (wantStream) onChunk(data.reply);
  return { ok: true, reply: data.reply, model: data.model || null };
}

