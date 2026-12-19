// Единый клиент REST API Spring Boot для всех страниц ORDA Digital.
// Переключите USE_MOCK = false после подключения контроллеров на бэкенде.

import {
  MOCK_USER,
  MOCK_ACCOUNTS,
  MOCK_EXPENSE_CATEGORIES,
  MOCK_SERVICE_CATEGORIES,
  MOCK_PAYMENT_TEMPLATES,
  MOCK_RECENT_PAYMENTS,
  MOCK_CARDS,
  MOCK_HOME_TRANSACTIONS,
  MOCK_EXPENSE_ANALYTICS,
  MOCK_CREDIT_SUMMARY,
  MOCK_CREDIT_PROGRAMS,
  MOCK_ACTIVE_CREDITS,
  MOCK_DEPOSIT_PRODUCTS,
  MOCK_SAVINGS_ACCOUNTS,
  MOCK_SAVINGS_GOALS,
  MOCK_ALL_TRANSACTIONS,
  MOCK_EDUCATION_CONTRACTS,
  MOCK_BONUSES,
  MOCK_NOTIFICATIONS,
  MOCK_INVEST_STATE,
} from './mock-data.js';

import { getLang } from './i18n.js';

export const USE_MOCK = true;

function getLangSafe() {
  const l = String(getLang() || 'ru').toLowerCase();
  return ['kk', 'ru', 'en'].includes(l) ? l : 'ru';
}
const API_BASE = '/api';

// Разделы, подключённые к настоящему Spring Boot бэкенду. Остальное (инвестиции, безопасность, ИИ,
// поддержка, админ-аналитика) остаётся на мок-данных в localStorage.
export const REAL = true;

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

const STORAGE_KEY = 'orda_digital_sim_store_v4';

function buildCardForAccount(acc, existingCards = [], idx = 0) {
  const usedLast4 = new Set(existingCards.map((c) => String(c.maskedNumber || '').slice(-4)));
  let last4 = String(acc.accountNumber || '').replace(/\D/g, '').slice(-4);
  if (!last4 || last4.length < 4 || usedLast4.has(last4)) {
    do {
      last4 = String(Math.floor(1000 + Math.random() * 9000));
    } while (usedLast4.has(last4));
  }
  const midBlock = String(Math.floor(1000 + Math.random() * 8999));
  const ibanDigits = String(acc.accountNumber || '').replace(/\D/g, '').padStart(8, '4').slice(0, 8);
  const variants = ['blue', 'emerald', 'gold'];
  return {
    id: Date.now() + idx + Math.floor(Math.random() * 500),
    accountId: acc.id,
    accountNumber: acc.accountNumber,
    iban: `KZ${Math.floor(10 + Math.random() * 89)}91400220${ibanDigits}`,
    bik: 'ORDKAZ22',
    maskedNumber: `•••• •••• •••• ${last4}`,
    fullNumber: `4400 4302 ${midBlock} ${last4}`,
    expiry: '12/30',
    holderName: (mockStoreUserFallbackName() || 'РУСТЕМ А.').toUpperCase(),
    type: 'VIRTUAL_VISA',
    variant: variants[idx % variants.length],
    status: 'ACTIVE',
    dailyLimit: '250000.00',
  };
}

function mockStoreUserFallbackName() {
  return MOCK_USER.fullName || 'РУСТЕМ А.';
}

function ensureCardsForAccounts(store) {
  if (!Array.isArray(store.accounts)) store.accounts = structuredClone(MOCK_ACCOUNTS);
  if (!Array.isArray(store.cards)) store.cards = structuredClone(MOCK_CARDS);
  store.accounts.forEach((acc, idx) => {
    const hasCard = store.cards.some(
      (c) => Number(c.accountId) === Number(acc.id) || c.accountNumber === acc.accountNumber
    );
    if (!hasCard) {
      store.cards.push(buildCardForAccount(acc, store.cards, idx));
    }
  });
}

function createDefaultSecurity() {
  return {
    pinEnabled: true,
    pinCode: '1234',
    twoFactorEnabled: true,
    twoFactorThreshold: 20000,
    autoLockMinutes: 5,
    blockOnlinePayments: false,
    blockInternational: false,
    biometricReady: true,
    lastPasswordChangeAt: new Date(Date.now() - 86400 * 14 * 1000).toISOString(),
    auditLog: [
      {
        id: 1,
        createdAt: new Date(Date.now() - 3600 * 4 * 1000).toISOString(),
        type: 'LOGIN_SUCCESS',
        title: 'Успешный вход в кабинет ORDA Digital',
        details: 'Сессия защищена · Chrome / Актау',
        level: 'INFO',
      },
      {
        id: 2,
        createdAt: new Date(Date.now() - 86400 * 2 * 1000).toISOString(),
        type: '2FA_POLICY',
        title: 'Активировано 2FA-подтверждение крупных переводов',
        details: 'Порог OTP-проверки: от 20 000 ₸ и SWIFT',
        level: 'OK',
      },
    ],
    sessions: [
      {
        id: 'sess-current',
        device: 'Chrome · ORDA Digital Web',
        location: 'Актау, Казахстан',
        lastActive: new Date().toISOString(),
        current: true,
      },
      {
        id: 'sess-mobile',
        device: 'ORDA Mobile App (iOS)',
        location: 'Актау, Казахстан',
        lastActive: new Date(Date.now() - 3600 * 2 * 1000).toISOString(),
        current: false,
      },
    ],
  };
}

function ensureSecurityState(store) {
  const def = createDefaultSecurity();
  if (!store.security || typeof store.security !== 'object') {
    store.security = def;
  } else {
    store.security = { ...def, ...store.security };
    if (!Array.isArray(store.security.auditLog)) store.security.auditLog = def.auditLog;
    if (!Array.isArray(store.security.sessions) || store.security.sessions.length === 0) {
      store.security.sessions = def.sessions;
    }
  }
}

function ensureDefaultUsers(store) {
  if (!Array.isArray(store.registeredUsers)) store.registeredUsers = [];
  const builtins = [
    {
      id: 1,
      username: 'rustem',
      email: 'rustem.student@ordabank.kz',
      password: 'orda2026',
      fullName: 'Рустем А.',
      firstName: 'Рүстем',
      phone: '+7 701 884 12 04',
      initials: 'Р',
      role: 'CLIENT',
    },
    {
      id: 9001,
      username: 'Rustem.1262004@gmail.com',
      email: 'Rustem.1262004@gmail.com',
      password: 'orda2026',
      fullName: 'Рустем А. · Admin',
      firstName: 'Рустем (Admin)',
      phone: '+7 701 884 12 04',
      initials: 'RA',
      role: 'ADMIN',
    },
    {
      id: 9002,
      username: 'admin@ordabank.kz',
      email: 'admin@ordabank.kz',
      password: 'orda2026',
      fullName: 'Администратор ORDA',
      firstName: 'Admin',
      phone: '+7 7292 55 01 01',
      initials: 'AD',
      role: 'ADMIN',
    },
  ];
  builtins.forEach((b) => {
    const exists = store.registeredUsers.some(
      (u) =>
        String(u.username || '').toLowerCase() === b.username.toLowerCase() ||
        (u.email && String(u.email).toLowerCase() === b.email.toLowerCase())
    );
    if (!exists) {
      store.registeredUsers.push(b);
    }
  });
}

// В режиме REAL демо-суммы мока (вклады, кредиты, бонусы) не должны превращаться в настоящие деньги.
function resetDemoSeedsForRealMode(store) {
  if (!REAL || store.realInit) return;
  store.realInit = true;
  store.savingsAccounts = [];
  store.savingsGoals = [];
  store.activeCredits = [];
  store.creditSummary = { ...store.creditSummary, hasActiveCredit: false, remainingDebt: '0.00', nextPaymentDate: null };
  if (store.bonuses) {
    store.bonuses.balanceBonuses = '0.00';
    store.bonuses.thisMonthEarned = '0.00';
  }
  store.educationContracts = (store.educationContracts || []).map((c) => c);
}

function loadMockStore() {
  const defaults = {
    user: structuredClone(MOCK_USER),
    accounts: structuredClone(MOCK_ACCOUNTS),
    categories: structuredClone(MOCK_EXPENSE_CATEGORIES),
    templates: structuredClone(MOCK_PAYMENT_TEMPLATES),
    payments: structuredClone(MOCK_RECENT_PAYMENTS),
    cards: structuredClone(MOCK_CARDS),
    homeTransactions: structuredClone(MOCK_HOME_TRANSACTIONS),
    analytics: structuredClone(MOCK_EXPENSE_ANALYTICS),
    creditSummary: structuredClone(MOCK_CREDIT_SUMMARY),
    activeCredits: structuredClone(MOCK_ACTIVE_CREDITS),
    savingsAccounts: structuredClone(MOCK_SAVINGS_ACCOUNTS),
    savingsGoals: structuredClone(MOCK_SAVINGS_GOALS),
    allTransactions: structuredClone(MOCK_ALL_TRANSACTIONS),
    educationContracts: structuredClone(MOCK_EDUCATION_CONTRACTS),
    bonuses: structuredClone(MOCK_BONUSES),
    notifications: structuredClone(MOCK_NOTIFICATIONS),
    invest: structuredClone(MOCK_INVEST_STATE),
    security: createDefaultSecurity(),
    tickets: [],
    registeredUsers: [],
  };

  ensureDefaultUsers(defaults);

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      resetDemoSeedsForRealMode(defaults);
      ensureCardsForAccounts(defaults);
      ensureSecurityState(defaults);
      ensureDefaultUsers(defaults);
      return defaults;
    }
    const merged = { ...defaults, ...JSON.parse(saved) };
    resetDemoSeedsForRealMode(merged);
    ensureCardsForAccounts(merged);
    ensureSecurityState(merged);
    ensureDefaultUsers(merged);
    migrateAdminBlockedCards(merged);
    return merged;
  } catch {
    ensureCardsForAccounts(defaults);
    ensureSecurityState(defaults);
    ensureDefaultUsers(defaults);
    return defaults;
  }
}

function migrateAdminBlockedCards(store) {
  if (!Array.isArray(store.cards)) return;
  const audit = Array.isArray(store.security?.auditLog) ? store.security.auditLog : [];
  for (const card of store.cards) {
    if (card.status === 'BLOCKED') {
      card.frozenBy = 'ADMIN';
      continue;
    }
    if (card.status !== 'FROZEN' || card.frozenBy === 'CLIENT') {
      continue;
    }
    const lastEvent = audit.find((ev) => {
      if (!ev || !ev.type) return false;
      const type = String(ev.type);
      const isCardAdminEvent =
        type === 'ADMIN_FREEZE_CARD' ||
        type === 'ADMIN_UNFREEZE_CARD' ||
        type === 'ADMIN_BLOCK_CARD' ||
        type === 'ADMIN_UNBLOCK_CARD';
      if (!isCardAdminEvent) return false;
      const text = `${ev.title || ''} ${ev.details || ''}`;
      return (
        (card.maskedNumber && text.includes(card.maskedNumber)) ||
        (card.accountNumber && text.includes(card.accountNumber))
      );
    });
    if (lastEvent && (lastEvent.type === 'ADMIN_FREEZE_CARD' || lastEvent.type === 'ADMIN_BLOCK_CARD')) {
      card.status = 'BLOCKED';
      card.frozenBy = 'ADMIN';
    }
  }
}

const mockStore = loadMockStore();

function saveMockStore() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mockStore));
  } catch {
    // ignore storage quota
  }
}

function pushNotification({
  type = 'IN',
  titleKey = '',
  msgKey = '',
  amount = null,
  currency = '₸',
  account = '',
  titleText = '',
  msgText = '',
  smartCategory = 'tx',
  actionHref = '',
  smartKey = '',
}) {
  if (!Array.isArray(mockStore.notifications)) mockStore.notifications = [];
  if (smartKey && mockStore.notifications.some((n) => n.smartKey === smartKey)) {
    return false;
  }
  mockStore.notifications.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    type,
    smartCategory,
    actionHref,
    smartKey,
    titleKey,
    msgKey,
    titleText,
    msgText,
    amount: amount !== null && amount !== undefined ? Number(amount).toFixed(2) : null,
    currency,
    account,
    createdAt: new Date().toISOString(),
    read: false,
  });
  if (mockStore.notifications.length > 35) {
    mockStore.notifications = mockStore.notifications.slice(0, 35);
  }
  return true;
}

export function evaluateSmartNotifications() {
  if (!USE_MOCK) return;
  const dayKey = new Date().toISOString().slice(0, 10);
  let changed = false;

  // 1. Умный контроль лимитов бюджета (>= 75% и >= 100%)
  for (const cat of mockStore.categories || []) {
    const limit = Number(cat.monthlyLimit || 0);
    const spent = Number(cat.spentThisMonth || 0);
    if (limit <= 0) continue;
    const pct = Math.round((spent / limit) * 100);
    if (pct >= 100) {
      changed =
        pushNotification({
          type: 'WARN',
          smartCategory: 'smart',
          actionHref: '/limits.html',
          smartKey: `budget-over-${cat.id}-${dayKey}`,
          titleKey: 'notif.smartBudgetOverTitle',
          msgKey: 'notif.smartBudgetOverMsg',
          amount: pct,
          currency: '%',
          account: cat.name,
        }) || changed;
    } else if (pct >= 75) {
      changed =
        pushNotification({
          type: 'INFO',
          smartCategory: 'smart',
          actionHref: '/limits.html',
          smartKey: `budget-warn-${cat.id}-${dayKey}`,
          titleKey: 'notif.smartBudgetWarnTitle',
          msgKey: 'notif.smartBudgetWarnMsg',
          amount: pct,
          currency: '%',
          account: cat.name,
        }) || changed;
    }
  }

  // 2. Умный совет по выгодному курсу валют (когда USD снизился или заметная волатильность)
  const usdRate = Number(mockStore.invest?.rates?.USD_KZT || 0);
  const usdDelta = Number(mockStore.invest?.rates?.USD_DELTA || 0);
  if (usdRate > 0 && Math.abs(usdDelta) >= 2.0) {
    changed =
      pushNotification({
        type: 'IN',
        smartCategory: 'smart',
        actionHref: '/invest.html?tab=exchange',
        smartKey: `fx-move-${dayKey}`,
        titleKey: 'notif.smartFxTitle',
        msgKey: 'notif.smartFxMsg',
        amount: usdRate,
        currency: '₸',
        account: `${usdDelta > 0 ? '+' : ''}${usdDelta.toFixed(2)} ₸`,
      }) || changed;
  }

  // 3. Умное напоминание о бонусах ORDA (если накоплено >= 3000 Б к выводу 1:1)
  const bonusBal = Number(mockStore.bonuses?.balanceBonuses || 0);
  if (bonusBal >= 3000) {
    changed =
      pushNotification({
        type: 'IN',
        smartCategory: 'smart',
        actionHref: '/bonuses.html',
        smartKey: `bonus-ready-${dayKey}`,
        titleKey: 'notif.smartBonusTitle',
        msgKey: 'notif.smartBonusMsg',
        amount: bonusBal,
        currency: '₸',
        account: 'ORDA Bonus',
      }) || changed;
  }

  if (changed) saveMockStore();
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
    throw new Error('Требуется авторизация');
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
    const err = new Error(serverMsg);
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
    type: t.type === 'EXTERNAL_TRANSFER' || t.type === 'INTERNATIONAL_TRANSFER' || t.type === 'SAVINGS' ? 'TRANSFER' : t.type,
    title: txTitle(t),
    counterparty: incoming ? t.fromAccountNumber || '' : t.toAccountNumber || '',
    accountNumber,
    categoryName:
      t.categoryName ||
      (t.type === 'INTERNATIONAL_TRANSFER' ? 'Международные переводы' : t.type === 'DEPOSIT' ? 'Пополнение' : t.type === 'FEE' ? 'Комиссии' : t.type === 'SAVINGS' ? 'Накопления' : 'Переводы'),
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
  const hhmm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `Сегодня, ${hhmm}`;
  return `${d.toLocaleDateString('ru-RU')}, ${hhmm}`;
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

const ANALYTICS_COLORS = ['#2347D6', '#E8B04A', '#16A34A', '#7C3AED', '#E5484D', '#0EA5E9'];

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
      color: ANALYTICS_COLORS[i % ANALYTICS_COLORS.length],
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
let realWrapDepth = 0;

async function withRealBalances(label, fn) {
  const real = await realAccounts();
  const saved = mockStore.accounts;
  mockStore.accounts = structuredClone(real);
  const before = new Map(real.map((a) => [a.id, toCents(a.balance)]));
  let result;
  realWrapDepth += 1;
  try {
    result = await fn();
  } catch (err) {
    mockStore.accounts = saved;
    throw err;
  } finally {
    realWrapDepth -= 1;
  }
  const after = mockStore.accounts;
  mockStore.accounts = saved;
  for (const acc of after) {
    const delta = toCents(acc.balance) - (before.get(acc.id) ?? 0);
    if (delta > 0) {
      await request('/transactions/deposit', {
        method: 'POST',
        body: JSON.stringify({ accountId: acc.id, amount: fromCents(delta), description: label }),
      });
    } else if (delta < 0) {
      await request('/transactions/withdraw', {
        method: 'POST',
        body: JSON.stringify({ accountId: acc.id, amount: fromCents(-delta), description: label }),
      });
    }
  }
  return result;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowTxCode(prefix = 'TX') {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${d}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// ============================================================================
// Авторизация и профиль
// ============================================================================
export async function getCurrentUser() {
  if (REAL) return mapBackendUser(await request('/auth/me'));
  if (USE_MOCK) return structuredClone(mockStore.user);
  return request('/auth/me');
}

const LOGIN_GUARD_KEY = 'orda_login_guard_v1';

function getLoginGuardState() {
  try {
    return JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveLoginGuardState(data) {
  try {
    localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota
  }
}

function recordAuditEvent(type, title, details, level = 'INFO') {
  ensureSecurityState(mockStore);
  mockStore.security.auditLog.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    createdAt: new Date().toISOString(),
    type,
    title,
    details,
    level,
  });
  if (mockStore.security.auditLog.length > 40) {
    mockStore.security.auditLog = mockStore.security.auditLog.slice(0, 40);
  }
}

export async function loginSession({ username, password }) {
  if (REAL) {
    const email = String(username || '').trim();
    if (!email || !password) throw new Error('Введите email и пароль.');
    const u = await request('/auth/login', {
      method: 'POST',
      noAuthRedirect: true,
      body: JSON.stringify({ email, password }),
    });
    sessionStorage.removeItem('orda_screen_locked');
    // Локальные (мок) данные не должны переходить от одного пользователя к другому в этом браузере.
    localStorage.removeItem(STORAGE_KEY);
    return mapBackendUser(u);
  }
  if (USE_MOCK) {
    await sleep(240);
    const guard = getLoginGuardState();
    const now = Date.now();
    if (guard.lockedUntil && now < guard.lockedUntil) {
      const secLeft = Math.ceil((guard.lockedUntil - now) / 1000);
      throw new Error(`Слишком много неверных попыток входа. Повторите через ${secLeft} сек.`);
    }

    const cleanUser = String(username || '').trim();
    if (!cleanUser || !password || password.length < 4) {
      throw new Error('Введите логин и пароль (минимум 4 символа).');
    }
    const users = Array.isArray(mockStore.registeredUsers) ? mockStore.registeredUsers : [];
    const matched = users.find(
      (u) =>
        String(u.username || '').toLowerCase() === cleanUser.toLowerCase() ||
        (u.email && String(u.email).toLowerCase() === cleanUser.toLowerCase())
    );
    if (matched) {
      if (matched.password !== password) {
        const nextFails = Number(guard.fails || 0) + 1;
        if (nextFails >= 5) {
          saveLoginGuardState({ fails: 0, lockedUntil: now + 30_000 });
          recordAuditEvent('LOGIN_LOCKOUT', 'Блокировка подбора пароля (30 сек)', `Логин: ${cleanUser}`, 'WARN');
          pushNotification({
            type: 'WARN',
            smartCategory: 'security',
            actionHref: '/admin.html#shield',
            titleKey: 'notif.secLockoutTitle',
            msgKey: 'notif.secLockoutMsg',
            account: cleanUser,
          });
          saveMockStore();
          throw new Error('Защита ORDA Shield: 5 неверных попыток. Вход временно заблокирован на 30 сек.');
        }
        saveLoginGuardState({ fails: nextFails, lockedUntil: 0 });
        recordAuditEvent('LOGIN_FAIL', 'Неудачная попытка входа', `Логин: ${cleanUser} (попытка ${nextFails}/5)`, 'WARN');
        pushNotification({
          type: 'WARN',
          smartCategory: 'security',
          actionHref: '/admin.html#shield',
          titleKey: 'notif.secFailTitle',
          msgKey: 'notif.secFailMsg',
          account: `${cleanUser} (${nextFails}/5)`,
        });
        saveMockStore();
        throw new Error(`Неверный логин или пароль. Осталось попыток: ${5 - nextFails}.`);
      }
      saveLoginGuardState({ fails: 0, lockedUntil: 0 });
      const resolvedRole = matched.role === 'ADMIN' ? 'ADMIN' : 'CLIENT';
      mockStore.user = {
        ...mockStore.user,
        id: matched.id || 1,
        username: matched.username,
        email: matched.email || matched.username,
        fullName: matched.fullName,
        firstName: matched.firstName,
        initials: matched.initials,
        role: resolvedRole,
        phone: matched.phone || '',
      };
      recordAuditEvent(
        resolvedRole === 'ADMIN' ? 'ADMIN_LOGIN' : 'LOGIN_SUCCESS',
        resolvedRole === 'ADMIN' ? 'Вход в панель администратора' : 'Успешная авторизация',
        `Пользователь: ${matched.fullName} (${matched.username})`,
        'OK'
      );
      saveMockStore();
    } else {
      saveLoginGuardState({ fails: 0, lockedUntil: 0 });
      mockStore.user = {
        ...mockStore.user,
        username: cleanUser,
        role: 'CLIENT',
      };
      recordAuditEvent('LOGIN_SUCCESS', 'Вход в клиентский кабинет', `Логин: ${cleanUser}`, 'OK');
      saveMockStore();
    }
    sessionStorage.removeItem('orda_screen_locked');
    evaluateSmartNotifications();
    return structuredClone(mockStore.user);
  }
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function registerSession({ fullName, email, password }) {
  if (REAL) {
    const cleanEmail = String(email || '').trim();
    if (String(fullName || '').trim().length < 2) throw new Error('Укажите имя и фамилию (минимум 2 символа).');
    if (!cleanEmail.includes('@')) throw new Error('Укажите корректный email.');
    if (!password || password.length < 8) throw new Error('Пароль должен содержать минимум 8 символов.');
    await request('/auth/register', {
      method: 'POST',
      noAuthRedirect: true,
      body: JSON.stringify({ email: cleanEmail, password, fullName: fullName.trim(), language: getLangSafe() }),
    });
    const user = await loginSession({ username: cleanEmail, password });
    return user;
  }
  if (USE_MOCK) {
    const username = email;
    const phone = '';
    await sleep(340);
    const cleanName = String(fullName || '').trim();
    const cleanPhone = String(phone || '').trim();
    const cleanUser = String(username || '').trim();
    if (cleanName.length < 2) {
      throw new Error('Укажите имя и фамилию (минимум 2 символа).');
    }
    if (cleanPhone.length < 7) {
      throw new Error('Укажите корректный номер телефона.');
    }
    if (cleanUser.length < 3) {
      throw new Error('Логин должен содержать минимум 3 символа.');
    }
    if (!password || password.length < 4) {
      throw new Error('Пароль должен содержать минимум 4 символа.');
    }
    if (!Array.isArray(mockStore.registeredUsers)) {
      mockStore.registeredUsers = [];
    }
    const exists = mockStore.registeredUsers.some(
      (u) => u.username.toLowerCase() === cleanUser.toLowerCase()
    );
    if (exists) {
      throw new Error('Пользователь с таким логином уже зарегистрирован.');
    }
    const firstName = cleanName.split(/\s+/)[0];
    const initials = firstName[0].toUpperCase();
    const newProfile = {
      id: Date.now(),
      username: cleanUser,
      password,
      fullName: cleanName,
      firstName,
      phone: cleanPhone,
      initials,
      role: 'CLIENT',
    };
    mockStore.registeredUsers.push(newProfile);
    mockStore.user = {
      id: newProfile.id,
      fullName: newProfile.fullName,
      firstName: newProfile.firstName,
      initials: newProfile.initials,
      role: 'CLIENT',
      phone: newProfile.phone,
    };
    if (Array.isArray(mockStore.accounts) && mockStore.accounts[0]) {
      mockStore.accounts[0].ownerLabel = firstName;
    }
    if (Array.isArray(mockStore.cards)) {
      mockStore.cards.forEach((c) => {
        c.holderName = cleanName.toUpperCase();
      });
    }
    pushNotification({
      type: 'INFO',
      titleKey: 'notif.supportTitle',
      titleText: 'ORDA Digital',
      msgText: `Добро пожаловать, ${firstName}! Ваш кабинет и карта ORDA VISA активированы.`,
    });
    saveMockStore();
    return structuredClone(mockStore.user);
  }
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, phone, username, password }),
  });
}

export async function logoutSession() {
  if (REAL) {
    localStorage.removeItem(STORAGE_KEY);
    return request('/auth/logout', { method: 'POST' }).catch(() => ({ ok: true }));
  }
  if (USE_MOCK) return { ok: true };
  return request('/auth/logout', { method: 'POST' });
}

export async function updateUserProfile({ fullName }) {
  if (USE_MOCK) {
    await sleep(240);
    if (!fullName || fullName.trim().length < 2) {
      throw new Error('Укажите корректное имя.');
    }
    mockStore.user.fullName = fullName.trim();
    mockStore.user.firstName = fullName.trim().split(' ')[0];
    mockStore.user.initials = fullName.trim()[0].toUpperCase();
    saveMockStore();
    return structuredClone(mockStore.user);
  }
  return request('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify({ fullName }),
  });
}

// ============================================================================
// Счета и карты
// ============================================================================
export async function getAccounts() {
  if (REAL) return realAccounts();
  if (USE_MOCK) {
    await sleep(110);
    return structuredClone(mockStore.accounts);
  }
  return request('/accounts');
}

export async function openNewAccount({ title, currency = 'KZT', initialDeposit = 0 }) {
  if (REAL) {
    const deposit = initialDeposit === '' || initialDeposit == null ? '0' : String(initialDeposit);
    if (!(Number(deposit) >= 0)) throw new Error('Первоначальный взнос должен быть 0 или больше.');
    const created = await request('/accounts', {
      method: 'POST',
      body: JSON.stringify({ name: (title || '').trim() || `Новый счёт ${currency}`, currency, initialDeposit: deposit }),
    });
    return mapBackendAccount(created);
  }
  if (USE_MOCK) {
    await sleep(280);
    const cur = ['KZT', 'USD', 'EUR'].includes(currency) ? currency : 'KZT';
    const deposit = Number(initialDeposit === '' || initialDeposit === null || initialDeposit === undefined ? 0 : initialDeposit);
    if (!Number.isFinite(deposit) || deposit < 0) {
      throw new Error('Первоначальный взнос должен быть 0 или больше.');
    }

    const usedLast4 = new Set(mockStore.cards.map((c) => String(c.maskedNumber || '').slice(-4)));
    let accDigits = '';
    do {
      accDigits = String(Math.floor(10000000 + Math.random() * 89999999));
    } while (usedLast4.has(accDigits.slice(-4)));

    const num = `ACC${accDigits}`;
    const cleanTitle = (title || '').trim() || `Новый счёт ${cur}`;
    const acc = {
      id: Date.now(),
      accountNumber: num,
      ownerLabel: cleanTitle,
      title: `${cleanTitle} · ${cur}`,
      currency: cur,
      balance: deposit.toFixed(2),
      status: 'ACTIVE',
    };
    mockStore.accounts.push(acc);

    const card = buildCardForAccount(acc, mockStore.cards, mockStore.cards.length);
    card.holderName = (mockStore.user?.fullName || 'РУСТЕМ А.').toUpperCase();
    mockStore.cards.push(card);

    if (deposit > 0) {
      const sym = cur === 'USD' ? '$' : cur === 'EUR' ? '€' : '₸';
      const tx = {
        id: Date.now() + 2,
        txCode: nowTxCode('OPN'),
        createdAt: new Date().toISOString(),
        type: 'DEPOSIT',
        title: `Открытие счёта «${cleanTitle}»`,
        counterparty: 'Первоначальный взнос',
        accountNumber: acc.accountNumber,
        categoryName: 'Пополнение',
        direction: 'IN',
        amount: deposit.toFixed(2),
        fee: '0.00',
        status: 'COMPLETED',
      };
      mockStore.allTransactions.unshift(tx);
      mockStore.homeTransactions.unshift({
        id: tx.id,
        title: tx.title,
        subtitle: `Счёт ${acc.accountNumber}`,
        dateLabel: 'Только что',
        direction: 'IN',
        amount: deposit.toFixed(2),
        status: 'COMPLETED',
      });
      pushNotification({
        type: 'IN',
        titleKey: 'notif.topupTitle',
        msgKey: 'notif.topupDynamic',
        amount: deposit,
        currency: sym,
        account: acc.accountNumber,
      });
    }

    saveMockStore();
    return { ...structuredClone(acc), card: structuredClone(card) };
  }
  return request('/accounts', {
    method: 'POST',
    body: JSON.stringify({ title, currency, initialDeposit }),
  });
}

export async function topUpAccount({ accountId, amount }) {
  if (REAL) {
    return request('/transactions/deposit', {
      method: 'POST',
      body: JSON.stringify({ accountId: Number(accountId), amount: String(amount), description: 'Пополнение счёта' }),
    });
  }
  if (USE_MOCK) {
    await sleep(320);
    const acc = mockStore.accounts.find((a) => a.id === Number(accountId));
    const val = Number(amount);
    if (!acc) throw new Error('Счёт не найден.');
    if (!Number.isFinite(val) || val <= 0) throw new Error('Сумма должна быть больше нуля.');

    acc.balance = (Number(acc.balance) + val).toFixed(2);
    const tx = {
      id: Date.now(),
      txCode: nowTxCode('DEP'),
      createdAt: new Date().toISOString(),
      type: 'DEPOSIT',
      title: 'Пополнение счёта',
      counterparty: 'Внешняя карта / Касса',
      accountNumber: acc.accountNumber,
      categoryName: 'Пополнение',
      direction: 'IN',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    };
    mockStore.allTransactions.unshift(tx);
    mockStore.homeTransactions.unshift({
      id: tx.id,
      title: tx.title,
      subtitle: `Счёт ${acc.accountNumber}`,
      dateLabel: 'Только что',
      direction: 'IN',
      amount: val.toFixed(2),
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'IN',
      titleKey: 'notif.topupTitle',
      msgKey: 'notif.topupDynamic',
      amount: val,
      currency: '₸',
      account: acc.accountNumber,
    });
    saveMockStore();
    return { account: structuredClone(acc), transaction: tx };
  }
  return request(`/accounts/${accountId}/deposit`, {
    method: 'POST',
    body: JSON.stringify({ amount }),
  });
}

export async function withdrawCash({ accountId, amount }) {
  if (REAL) {
    return request('/transactions/withdraw', {
      method: 'POST',
      body: JSON.stringify({ accountId: Number(accountId), amount: String(amount), description: 'Снятие наличных' }),
    });
  }
  if (USE_MOCK) {
    await sleep(320);
    const acc = mockStore.accounts.find((a) => a.id === Number(accountId));
    const val = Number(amount);
    if (!acc) throw new Error('Счёт не найден.');
    if (!Number.isFinite(val) || val <= 0) throw new Error('Сумма должна быть больше нуля.');
    if (val > Number(acc.balance)) throw new Error('Недостаточно средств для снятия.');

    acc.balance = (Number(acc.balance) - val).toFixed(2);
    const tx = {
      id: Date.now(),
      txCode: nowTxCode('WDR'),
      createdAt: new Date().toISOString(),
      type: 'WITHDRAWAL',
      title: 'Снятие наличных в банкомате',
      counterparty: 'Банкомат ORDA Актау',
      accountNumber: acc.accountNumber,
      categoryName: 'Наличные',
      direction: 'OUT',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    };
    mockStore.allTransactions.unshift(tx);
    mockStore.homeTransactions.unshift({
      id: tx.id,
      title: tx.title,
      subtitle: `Счёт ${acc.accountNumber}`,
      dateLabel: 'Только что',
      direction: 'OUT',
      amount: val.toFixed(2),
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'OUT',
      titleKey: 'notif.withdrawTitle',
      msgKey: 'notif.withdrawDynamic',
      amount: val,
      currency: '₸',
      account: acc.accountNumber,
    });
    saveMockStore();
    return { account: structuredClone(acc), transaction: tx };
  }
  return request(`/accounts/${accountId}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ amount }),
  });
}

export async function getCards() {
  if (REAL) {
    const [accounts, cards, me] = await Promise.all([realAccounts(), request('/cards'), request('/auth/me').catch(() => null)]);
    const byId = new Map(accounts.map((a) => [a.id, a]));
    return cards.map((c, i) => mapBackendCard(c, byId.get(c.accountId), me?.fullName, i));
  }
  if (USE_MOCK) {
    await sleep(100);
    return structuredClone(mockStore.cards);
  }
  return request('/cards');
}

export async function toggleCardFreeze(cardId, nextStatus) {
  if (REAL) {
    const card = (await getCards()).find((c) => c.id === Number(cardId));
    if (!card) throw new Error('Карта не найдена.');
    if (card.status === 'BLOCKED') throw new Error('Карта заблокирована банком. Обратитесь в поддержку.');
    await request(`/cards/${cardId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus === 'ACTIVE' ? 'ACTIVE' : 'FROZEN' }),
    });
    return (await getCards()).find((c) => c.id === card.id);
  }
  if (USE_MOCK) {
    await sleep(240);
    const card = mockStore.cards.find((c) => c.id === Number(cardId));
    if (!card) throw new Error('Карта не найдена.');
    if (card.status === 'BLOCKED' || card.frozenBy === 'ADMIN') {
      throw new Error('Карта заблокирована администратором банка. Самостоятельная разморозка недоступна — обратитесь в поддержку.');
    }
    const target = nextStatus === 'ACTIVE' ? 'ACTIVE' : 'FROZEN';
    card.status = target;
    card.frozenBy = target === 'FROZEN' ? 'CLIENT' : null;
    recordAuditEvent(
      target === 'FROZEN' ? 'CLIENT_FREEZE_CARD' : 'CLIENT_UNFREEZE_CARD',
      target === 'FROZEN'
        ? `Клиент заморозил карту ${card.maskedNumber}`
        : `Клиент разморозил карту ${card.maskedNumber}`,
      `Счёт ${card.accountNumber}`,
      'INFO'
    );
    saveMockStore();
    return structuredClone(card);
  }
  return request(`/cards/${cardId}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status: nextStatus }),
  });
}

export async function updateCardLimit(cardId, dailyLimit) {
  if (REAL) {
    const num = Number(dailyLimit);
    if (!Number.isFinite(num) || num < 1000) throw new Error('Минимальный дневной лимит — 1 000,00 ₸.');
    await request(`/cards/${cardId}/limit`, { method: 'PUT', body: JSON.stringify({ dailyLimit: num.toFixed(2) }) });
    return (await getCards()).find((c) => c.id === Number(cardId));
  }
  if (USE_MOCK) {
    await sleep(240);
    const num = Number(dailyLimit);
    if (!Number.isFinite(num) || num < 1000) {
      throw new Error('Минимальный дневной лимит — 1 000,00 ₸.');
    }
    const card = mockStore.cards.find((c) => c.id === Number(cardId));
    if (!card) throw new Error('Карта не найдена.');
    card.dailyLimit = num.toFixed(2);
    saveMockStore();
    return structuredClone(card);
  }
  return request(`/cards/${cardId}/limit`, {
    method: 'PUT',
    body: JSON.stringify({ dailyLimit }),
  });
}

// ============================================================================
// Переводы (@Transactional)
// ============================================================================
export async function getTransferTariffs() {
  if (!REAL) return null;
  const list = await request('/transfers/tariffs');
  return Object.fromEntries(list.map((x) => [x.method, { percent: Number(x.percent), minimum: Number(x.minimum), label: x.label }]));
}

export async function getInternationalCountries() {
  if (!REAL) return [];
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
  if (!from) throw new Error('Счёт списания не найден.');
  if (payload.method === 'international') return realInternationalTransfer(payload, from);
  // Заморозку карты и дневной лимит проверяет сервер (CardService), сообщение придёт в ошибке запроса.
  let method;
  if (payload.method === 'own') method = 'OWN';
  else if (payload.method === 'client') method = payload.channel === 'card' ? 'CARD' : 'PHONE';
  else if (payload.method === 'iban') method = 'ACCOUNT';
  else if (payload.method === 'other-bank') {
    if (payload.channel === 'phone') throw new Error('Перевод в другой банк возможен только по номеру карты.');
    method = 'EXTERNAL';
  } else throw new Error('Этот способ перевода пока недоступен.');

  const body = {
    method,
    fromAccountId: Number(payload.fromAccountId),
    amount: String(payload.amount),
    description: payload.comment || null,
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
  if (REAL) return realTransfer(payload);
  if (USE_MOCK) {
    await sleep(340);
    ensureSecurityState(mockStore);
    if (payload.method === 'international' && mockStore.security.blockInternational) {
      recordAuditEvent('BLOCKED_INTL', 'Заблокирована попытка SWIFT-перевода', 'Ограничение включено в Центре безопасности', 'WARN');
      saveMockStore();
      throw new Error('Международные переводы заблокированы настройками ORDA Shield. Разрешите их в разделе «Защита».');
    }

    const fromAcc = mockStore.accounts.find((a) => a.id === Number(payload.fromAccountId));
    if (!fromAcc) throw new Error('Счёт списания не найден.');

    const linkedCard = (mockStore.cards || []).find(
      (c) => Number(c.accountId) === Number(fromAcc.id) || c.accountNumber === fromAcc.accountNumber
    );
    if (linkedCard?.status === 'BLOCKED') {
      throw new Error('Операция отклонена: карта счёта заблокирована администратором банка.');
    }
    if (linkedCard?.status === 'FROZEN') {
      throw new Error('Операция отклонена: карта счёта заморожена. Разморозьте её для перевода.');
    }

    const amount = Number(payload.amount);
    const fee = Number(payload.previewFee || 0);
    const total = amount + fee;

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Сумма перевода должна быть больше нуля.');
    }
    if (total > Number(fromAcc.balance)) {
      throw new Error(`Недостаточно средств на счёте ${fromAcc.accountNumber}.`);
    }

    let recipientLabel = payload.recipient || '';
    if (payload.method === 'own') {
      const toAcc = mockStore.accounts.find((a) => a.id === Number(payload.toAccountId));
      if (!toAcc) throw new Error('Счёт зачисления не найден.');
      if (toAcc.id === fromAcc.id) throw new Error('Выберите другой счёт зачисления.');
      toAcc.balance = (Number(toAcc.balance) + amount).toFixed(2);
      recipientLabel = `${toAcc.ownerLabel} (${toAcc.accountNumber})`;
    }

    fromAcc.balance = (Number(fromAcc.balance) - total).toFixed(2);

    const txPrefix = payload.method === 'international' ? 'SWF' : 'TRN';
    const tx = {
      id: Date.now(),
      txCode: nowTxCode(txPrefix),
      createdAt: new Date().toISOString(),
      type: 'TRANSFER',
      title: payload.methodTitle || 'Перевод средств',
      counterparty: recipientLabel,
      accountNumber: fromAcc.accountNumber,
      categoryName: payload.method === 'international' ? 'Международные переводы' : 'Переводы',
      direction: 'OUT',
      amount: amount.toFixed(2),
      fee: fee.toFixed(2),
      status: 'COMPLETED',
      comment: payload.comment || '',
      newBalance: fromAcc.balance,
      intlDetails: payload.intlDetails || null,
    };

    mockStore.allTransactions.unshift(tx);
    mockStore.homeTransactions.unshift({
      id: tx.id,
      title: `${tx.title} → ${recipientLabel}`,
      subtitle: `Счёт ${fromAcc.accountNumber}`,
      dateLabel: 'Только что',
      direction: 'OUT',
      amount: amount.toFixed(2),
      status: 'COMPLETED',
    });
    if (payload.method === 'own') {
      const toAcc = mockStore.accounts.find((a) => a.id === Number(payload.toAccountId));
      pushNotification({
        type: 'IN',
        titleKey: 'notif.incomingTransferTitle',
        msgKey: 'notif.incomingTransferDynamic',
        amount,
        currency: '₸',
        account: toAcc?.accountNumber || recipientLabel,
      });
    } else {
      pushNotification({
        type: 'OUT',
        titleKey: 'notif.outgoingTransferTitle',
        msgKey: 'notif.outgoingTransferDynamic',
        amount,
        currency: '₸',
        account: recipientLabel,
      });
    }
    if (payload.method === 'international' || total >= Number(mockStore.security.twoFactorThreshold || 20000)) {
      recordAuditEvent(
        payload.method === 'international' ? 'TRANSFER_SWIFT' : 'TRANSFER_VERIFIED',
        payload.method === 'international' ? 'Подтверждён международный перевод' : 'Подтверждён крупный перевод (2FA)',
        `${recipientLabel} · ${amount.toFixed(2)} ₸ (комиссия ${fee.toFixed(2)} ₸)`,
        'OK'
      );
    }
    saveMockStore();
    return tx;
  }

  return request('/transfers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================================
// Транзакции, аналитика и бюджеты
// ============================================================================
export async function getHomeTransactions(limit = 5) {
  if (REAL) {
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
  if (USE_MOCK) {
    await sleep(110);
    return structuredClone(mockStore.homeTransactions.slice(0, limit));
  }
  return request(`/transactions?limit=${limit}`);
}

export async function getAllTransactions() {
  if (REAL) return realAllTransactions();
  if (USE_MOCK) {
    await sleep(140);
    return structuredClone(mockStore.allTransactions);
  }
  return request('/transactions');
}

export async function getExpenseAnalytics(period = 'THIS_MONTH') {
  if (REAL) return realExpenseAnalytics(period);
  if (USE_MOCK) {
    await sleep(110);
    return structuredClone(mockStore.analytics[period] || mockStore.analytics.THIS_MONTH);
  }
  return request(`/analytics/expenses?period=${encodeURIComponent(period)}`);
}

export async function getExpenseCategories() {
  if (REAL) return realExpenseCategories();
  if (USE_MOCK) return structuredClone(mockStore.categories);
  return request('/categories');
}

export async function updateCategoryLimit(categoryId, monthlyLimit) {
  if (REAL) {
    if (!(Number(monthlyLimit) >= 0)) throw new Error('Лимит не может быть отрицательным.');
    await saveBudgetLimits([{ id: categoryId, limit: monthlyLimit }]);
    return (await realExpenseCategories()).find((c) => c.id === Number(categoryId));
  }
  if (USE_MOCK) {
    await sleep(220);
    const val = Number(monthlyLimit);
    if (!Number.isFinite(val) || val < 0) throw new Error('Лимит не может быть отрицательным.');
    const cat = mockStore.categories.find((c) => c.id === Number(categoryId));
    if (!cat) throw new Error('Категория не найдена.');
    cat.monthlyLimit = val.toFixed(2);
    saveMockStore();
    return structuredClone(cat);
  }
  return request(`/categories/${categoryId}/limit`, {
    method: 'PUT',
    body: JSON.stringify({ monthlyLimit }),
  });
}

export async function createExpenseCategory({ name, monthlyLimit = '50000.00' }) {
  if (REAL) {
    const created = await request('/categories', { method: 'POST', body: JSON.stringify({ name: String(name || '').trim() }) });
    if (Number(monthlyLimit) > 0) await saveBudgetLimits([{ id: created.id, limit: monthlyLimit }]);
    return (await realExpenseCategories()).find((c) => c.id === created.id);
  }
  if (USE_MOCK) {
    await sleep(200);
    const trimmed = String(name || '').trim();
    if (trimmed.length < 2) throw new Error('Введите название категории (минимум 2 символа).');
    const exists = mockStore.categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) throw new Error('Такая категория уже существует.');
    const limitVal = Number(monthlyLimit);
    const cat = {
      id: Date.now(),
      code: `CAT_${Date.now()}`,
      name: trimmed,
      monthlyLimit: (Number.isFinite(limitVal) && limitVal >= 0 ? limitVal : 50000).toFixed(2),
      spentThisMonth: '0.00',
    };
    mockStore.categories.push(cat);
    saveMockStore();
    return structuredClone(cat);
  }
  return request('/categories', {
    method: 'POST',
    body: JSON.stringify({ name, monthlyLimit }),
  });
}

export async function updateExpenseCategoryName(categoryId, name) {
  if (REAL) {
    await request(`/categories/${categoryId}`, { method: 'PUT', body: JSON.stringify({ name: String(name || '').trim() }) });
    return (await realExpenseCategories()).find((c) => c.id === Number(categoryId));
  }
  if (USE_MOCK) {
    await sleep(180);
    const trimmed = String(name || '').trim();
    if (trimmed.length < 2) throw new Error('Введите корректное название категории.');
    const cat = mockStore.categories.find((c) => c.id === Number(categoryId));
    if (!cat) throw new Error('Категория не найдена.');
    cat.name = trimmed;
    saveMockStore();
    return structuredClone(cat);
  }
  return request(`/categories/${categoryId}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
}

export async function saveAllCategoryLimits(updates) {
  if (REAL) {
    for (const item of updates || []) {
      if (!(Number(item.monthlyLimit) >= 0)) throw new Error('Лимит не может быть отрицательным.');
    }
    await saveBudgetLimits((updates || []).map((u) => ({ id: u.id, limit: u.monthlyLimit })));
    return realExpenseCategories();
  }
  if (USE_MOCK) {
    await sleep(220);
    for (const item of updates || []) {
      const val = Number(item.monthlyLimit);
      if (!Number.isFinite(val) || val < 0) {
        throw new Error('Лимит не может быть отрицательным.');
      }
      const cat = mockStore.categories.find((c) => c.id === Number(item.id));
      if (cat) {
        cat.monthlyLimit = val.toFixed(2);
      }
    }
    saveMockStore();
    return structuredClone(mockStore.categories);
  }
  return request('/categories/limits', {
    method: 'PUT',
    body: JSON.stringify({ updates }),
  });
}

// ============================================================================
// Платежи
// ============================================================================
export async function getServiceCatalog() {
  if (REAL) {
    const ids = await ensureServiceCategories();
    return structuredClone(MOCK_SERVICE_CATEGORIES).map((c) => ({
      ...c,
      defaultExpenseCategoryId: ids[c.defaultExpenseCategoryId] ?? c.defaultExpenseCategoryId,
    }));
  }
  return structuredClone(MOCK_SERVICE_CATEGORIES);
}

export async function getPaymentTemplates() {
  // Шаблоны платежей хранятся локально в браузере; демо-шаблоны мока ссылаются на несуществующие категории.
  if (REAL) return structuredClone(mockStore.templates.filter((x) => x.real));
  if (USE_MOCK) return structuredClone(mockStore.templates);
  return request('/payment-templates');
}

export async function createPaymentTemplate(tpl) {
  if (USE_MOCK) {
    await sleep(140);
    const exists = mockStore.templates.some(
      (x) => x.providerId === tpl.providerId && x.requisite === tpl.requisite
    );
    if (exists) return structuredClone(mockStore.templates);
    mockStore.templates.unshift({
      real: REAL,
      id: Date.now(),
      title: tpl.title || tpl.providerName || 'Мой шаблон',
      categoryId: tpl.categoryId,
      providerId: tpl.providerId,
      requisite: tpl.requisite,
      amount: Number(tpl.amount || 0).toFixed(2),
      expenseCategoryId: Number(tpl.expenseCategoryId || 1),
    });
    if (mockStore.templates.length > 8) {
      mockStore.templates = mockStore.templates.slice(0, 8);
    }
    saveMockStore();
    return structuredClone(mockStore.templates);
  }
  return request('/payment-templates', {
    method: 'POST',
    body: JSON.stringify(tpl),
  });
}

export async function getRecentPayments() {
  if (REAL) return realRecentPayments();
  if (USE_MOCK) {
    await sleep(120);
    return structuredClone(mockStore.payments);
  }
  return request('/transactions?type=PAYMENT&limit=10');
}

export async function createPayment(payload) {
  if (REAL) {
    const amount = toCents(payload.amount);
    const fee = toCents(payload.previewFee);
    if (!(amount > 0)) throw new Error('Сумма платежа должна быть больше нуля.');
    const accounts = await realAccounts();
    const acc = accounts.find((a) => a.id === Number(payload.accountId));
    if (!acc) throw new Error('Счёт списания не найден.');
    // Платёж и комиссия списываются одной операцией, чтобы баланс не мог разойтись с историей.
    const tx = await request('/transactions/withdraw', {
      method: 'POST',
      body: JSON.stringify({
        accountId: acc.id,
        amount: fromCents(amount + fee),
        categoryId: Number(payload.expenseCategoryId) || null,
        description: `${PAYMENT_PREFIX}${payload.providerName} · ${payload.requisite}`,
      }),
    });
    const after = (await realAccounts()).find((a) => a.id === acc.id);
    const cat = (await realExpenseCategories()).find((c) => c.id === Number(payload.expenseCategoryId));
    return {
      id: tx.id,
      txCode: `TX-${String(tx.uuid || tx.id).slice(0, 8).toUpperCase()}`,
      createdAt: tx.createdAt || new Date().toISOString(),
      providerName: payload.providerName,
      requisite: payload.requisite,
      accountNumber: acc.accountNumber,
      expenseCategoryName: cat ? cat.name : 'Прочее',
      amount: fromCents(amount),
      fee: fromCents(fee),
      status: 'COMPLETED',
      newBalance: after ? after.balance : '0.00',
    };
  }
  if (USE_MOCK) {
    await sleep(360);
    const acc = mockStore.accounts.find((a) => a.id === Number(payload.accountId));
    if (!acc) throw new Error('Счёт списания не найден.');

    const amount = Number(payload.amount);
    const fee = Number(payload.previewFee || 0);
    const total = amount + fee;

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Сумма платежа должна быть больше нуля.');
    }
    if (total > Number(acc.balance)) {
      throw new Error(`Недостаточно средств на счёте ${acc.accountNumber}.`);
    }

    acc.balance = (Number(acc.balance) - total).toFixed(2);
    const expCat = mockStore.categories.find((c) => c.id === Number(payload.expenseCategoryId));
    if (expCat) {
      expCat.spentThisMonth = (Number(expCat.spentThisMonth) + amount).toFixed(2);
    }

    const txRecord = {
      id: Date.now(),
      txCode: nowTxCode('PAY'),
      createdAt: new Date().toISOString(),
      providerName: payload.providerName,
      requisite: payload.requisite,
      accountNumber: acc.accountNumber,
      expenseCategoryName: expCat ? expCat.name : 'Прочее',
      amount: amount.toFixed(2),
      fee: fee.toFixed(2),
      status: 'COMPLETED',
      newBalance: acc.balance,
    };

    mockStore.payments.unshift(txRecord);
    mockStore.allTransactions.unshift({
      id: txRecord.id,
      txCode: txRecord.txCode,
      createdAt: txRecord.createdAt,
      type: 'PAYMENT',
      title: payload.providerName,
      counterparty: payload.requisite,
      accountNumber: acc.accountNumber,
      categoryName: txRecord.expenseCategoryName,
      direction: 'OUT',
      amount: txRecord.amount,
      fee: txRecord.fee,
      status: 'COMPLETED',
    });
    mockStore.homeTransactions.unshift({
      id: txRecord.id,
      title: payload.providerName,
      subtitle: `Счёт ${acc.accountNumber}`,
      dateLabel: 'Только что',
      direction: 'OUT',
      amount: txRecord.amount,
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'OUT',
      titleKey: 'notif.paymentTitle',
      msgKey: 'notif.paymentDynamic',
      amount,
      currency: '₸',
      account: payload.providerName,
    });
    saveMockStore();
    return txRecord;
  }

  return request('/payments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ============================================================================
// Кредиты
// ============================================================================
export async function getCreditSummary() {
  if (USE_MOCK) {
    await sleep(100);
    return structuredClone(mockStore.creditSummary);
  }
  return request('/credits/summary');
}

export async function getCreditPrograms() {
  if (USE_MOCK) return structuredClone(MOCK_CREDIT_PROGRAMS);
  return request('/credits/programs');
}

export async function getActiveCredits() {
  if (USE_MOCK) return structuredClone(mockStore.activeCredits);
  return request('/credits');
}

export async function applyForCredit({ programName, rate, amount, months, accountId }) {
  if (REAL && !realWrapDepth) return withRealBalances('Выдача кредита', () => applyForCredit({ programName, rate, amount, months, accountId }));
  if (USE_MOCK) {
    await sleep(400);
    const val = Number(amount);
    const m = Number(months);
    const acc = mockStore.accounts.find((a) => a.id === Number(accountId));
    if (!acc) throw new Error('Выберите счёт зачисления.');
    if (!Number.isFinite(val) || val < 10000) throw new Error('Минимальная сумма кредита — 10 000 ₸.');
    if (!Number.isFinite(m) || m < 3) throw new Error('Минимальный срок — 3 месяца.');

    const r = Number(rate) / 100 / 12;
    const monthlyPayment = r > 0 ? (val * r) / (1 - Math.pow(1 + r, -m)) : val / m;

    acc.balance = (Number(acc.balance) + val).toFixed(2);

    const credit = {
      id: Date.now(),
      programName,
      rate: String(rate),
      principal: val.toFixed(2),
      remainingDebt: val.toFixed(2),
      monthlyPayment: monthlyPayment.toFixed(2),
      monthsTotal: m,
      monthsPaid: 0,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    mockStore.activeCredits.unshift(credit);

    const totalDebt = mockStore.activeCredits.reduce((s, c) => s + Number(c.remainingDebt), 0);
    mockStore.creditSummary = {
      hasActiveCredit: totalDebt > 0,
      productName: credit.programName,
      productSubtitle: `Ставка ${rate}% годовых`,
      remainingDebt: totalDebt.toFixed(2),
      nextPaymentDate: 'Через 30 дней',
    };

    mockStore.allTransactions.unshift({
      id: Date.now() + 1,
      txCode: nowTxCode('CRD'),
      createdAt: new Date().toISOString(),
      type: 'DEPOSIT',
      title: `Выдача кредита: ${programName}`,
      counterparty: 'ORDA Кредитный центр',
      accountNumber: acc.accountNumber,
      categoryName: 'Кредиты',
      direction: 'IN',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'IN',
      titleKey: 'notif.creditTitle',
      msgKey: 'notif.creditDynamic',
      amount: val,
      currency: '₸',
      account: acc.accountNumber,
    });
    saveMockStore();
    return credit;
  }
  return request('/credits/apply', {
    method: 'POST',
    body: JSON.stringify({ programName, rate, amount, months, accountId }),
  });
}

// ============================================================================
// Накопления и копилки
// ============================================================================
export async function getDepositProducts() {
  if (REAL) {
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
  return structuredClone(MOCK_DEPOSIT_PRODUCTS);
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
  if (REAL) return (await request('/deposits')).map(mapDeposit);
  if (USE_MOCK) return structuredClone(mockStore.savingsAccounts);
  return request('/savings');
}

export async function getSavingsGoals() {
  if (REAL) return (await request('/savings/goals')).map(mapGoal);
  if (USE_MOCK) return structuredClone(mockStore.savingsGoals);
  return request('/savings/goals');
}

export async function openDeposit({ productId, sourceAccountId, amount, termMonths }) {
  if (REAL) {
    const d = await request('/deposits', {
      method: 'POST',
      body: JSON.stringify({ productId, sourceAccountId: Number(sourceAccountId), amount: String(amount), termMonths: termMonths ? Number(termMonths) : null }),
    });
    return mapDeposit(d);
  }
  if (USE_MOCK) {
    await sleep(360);
    const prod = MOCK_DEPOSIT_PRODUCTS.find((p) => p.id === productId);
    const acc = mockStore.accounts.find((a) => a.id === Number(sourceAccountId));
    const val = Number(amount);

    if (!prod || !acc) throw new Error('Продукт или счёт не найден.');
    if (!Number.isFinite(val) || val < Number(prod.minAmount)) {
      throw new Error(`Минимальный взнос — ${prod.minAmount} ₸.`);
    }
    if (val > Number(acc.balance)) {
      throw new Error(`Недостаточно средств на счёте ${acc.accountNumber}.`);
    }

    acc.balance = (Number(acc.balance) - val).toFixed(2);
    const savAcc = {
      id: Date.now(),
      productId: prod.id,
      name: prod.name,
      accountNumber: `SAV${Math.floor(10000000 + Math.random() * 89999999)}`,
      balance: val.toFixed(2),
      accruedInterest: '0.00',
      annualRate: prod.annualRate,
      termMonths: prod.isFlexible ? null : Number(termMonths),
      openedAt: new Date().toISOString(),
      canPartialWithdraw: prod.canPartialWithdraw,
      status: 'ACTIVE',
    };
    mockStore.savingsAccounts.unshift(savAcc);
    mockStore.allTransactions.unshift({
      id: Date.now() + 2,
      txCode: nowTxCode('SAV'),
      createdAt: new Date().toISOString(),
      type: 'TRANSFER',
      title: `Открытие вклада «${prod.name}»`,
      counterparty: savAcc.accountNumber,
      accountNumber: acc.accountNumber,
      categoryName: 'Накопления',
      direction: 'OUT',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    saveMockStore();
    return savAcc;
  }
  return request('/savings', {
    method: 'POST',
    body: JSON.stringify({ productId, sourceAccountId, amount, termMonths }),
  });
}

export async function transferSavings({ savingsId, checkingAccountId, amount, direction }) {
  if (REAL) {
    const action = direction === 'TOP_UP' ? 'top-up' : 'withdraw';
    const d = await request(`/deposits/${savingsId}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ accountId: Number(checkingAccountId), amount: String(amount) }),
    });
    return mapDeposit(d);
  }
  if (USE_MOCK) {
    await sleep(300);
    const sav = mockStore.savingsAccounts.find((s) => s.id === Number(savingsId));
    const chk = mockStore.accounts.find((a) => a.id === Number(checkingAccountId));
    const val = Number(amount);
    if (!sav || !chk) throw new Error('Счёт не найден.');
    if (!Number.isFinite(val) || val <= 0) throw new Error('Сумма должна быть больше нуля.');

    if (direction === 'TOP_UP') {
      if (val > Number(chk.balance)) throw new Error('Недостаточно средств на текущем счёте.');
      chk.balance = (Number(chk.balance) - val).toFixed(2);
      sav.balance = (Number(sav.balance) + val).toFixed(2);
    } else {
      if (val > Number(sav.balance)) throw new Error('Недостаточно средств на вкладе.');
      sav.balance = (Number(sav.balance) - val).toFixed(2);
      chk.balance = (Number(chk.balance) + val).toFixed(2);
    }

    mockStore.allTransactions.unshift({
      id: Date.now(),
      txCode: nowTxCode('SAV'),
      createdAt: new Date().toISOString(),
      type: 'TRANSFER',
      title: direction === 'TOP_UP' ? `Пополнение вклада «${sav.name}»` : `Вывод со вклада «${sav.name}»`,
      counterparty: direction === 'TOP_UP' ? sav.accountNumber : chk.accountNumber,
      accountNumber: direction === 'TOP_UP' ? chk.accountNumber : sav.accountNumber,
      categoryName: 'Накопления',
      direction: direction === 'TOP_UP' ? 'OUT' : 'IN',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    pushNotification({
      type: direction === 'TOP_UP' ? 'OUT' : 'IN',
      titleKey: direction === 'TOP_UP' ? 'notif.savTopupTitle' : 'notif.savWithdrawTitle',
      msgKey: direction === 'TOP_UP' ? 'notif.savTopupDynamic' : 'notif.savWithdrawDynamic',
      amount: val,
      currency: '₸',
      account: direction === 'TOP_UP' ? sav.name : chk.accountNumber,
    });
    saveMockStore();
    return structuredClone(sav);
  }
  return request(`/savings/${savingsId}/transfer`, {
    method: 'POST',
    body: JSON.stringify({ checkingAccountId, amount, direction }),
  });
}

export async function createSavingsGoal({ title, category, targetAmount }) {
  if (REAL) {
    const g = await request('/savings/goals', {
      method: 'POST',
      body: JSON.stringify({ title, category, targetAmount: String(targetAmount) }),
    });
    return mapGoal(g);
  }
  if (USE_MOCK) {
    await sleep(240);
    const val = Number(targetAmount);
    if (!title || title.trim().length < 2) throw new Error('Введите название цели.');
    if (!Number.isFinite(val) || val < 1000) throw new Error('Минимальная цель — 1 000 ₸.');
    const goal = {
      id: Date.now(),
      title: title.trim(),
      category: category || 'Образование',
      accountNumber: `GOAL${Math.floor(10000000 + Math.random() * 89999999)}`,
      currentAmount: '0.00',
      targetAmount: val.toFixed(2),
      annualRate: '13.5',
    };
    mockStore.savingsGoals.unshift(goal);
    saveMockStore();
    return goal;
  }
  return request('/savings/goals', {
    method: 'POST',
    body: JSON.stringify({ title, category, targetAmount }),
  });
}

export async function topUpSavingsGoal({ goalId, checkingAccountId, amount }) {
  if (REAL) {
    const g = await request(`/savings/goals/${goalId}/top-up`, {
      method: 'POST',
      body: JSON.stringify({ accountId: Number(checkingAccountId), amount: String(amount) }),
    });
    return mapGoal(g);
  }
  if (USE_MOCK) {
    await sleep(280);
    const goal = mockStore.savingsGoals.find((g) => g.id === Number(goalId));
    const chk = mockStore.accounts.find((a) => a.id === Number(checkingAccountId));
    const val = Number(amount);
    if (!goal || !chk) throw new Error('Счёт или цель не найдены.');
    if (!Number.isFinite(val) || val <= 0) throw new Error('Укажите сумму больше нуля.');
    if (val > Number(chk.balance)) throw new Error('Недостаточно средств на счёте.');

    chk.balance = (Number(chk.balance) - val).toFixed(2);
    goal.currentAmount = (Number(goal.currentAmount) + val).toFixed(2);
    mockStore.allTransactions.unshift({
      id: Date.now(),
      txCode: nowTxCode('GOL'),
      createdAt: new Date().toISOString(),
      type: 'TRANSFER',
      title: `Пополнение копилки «${goal.title}»`,
      counterparty: goal.accountNumber,
      accountNumber: chk.accountNumber,
      categoryName: 'Накопления',
      direction: 'OUT',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    saveMockStore();
    return structuredClone(goal);
  }
  return request(`/savings/goals/${goalId}/topup`, {
    method: 'POST',
    body: JSON.stringify({ checkingAccountId, amount }),
  });
}

// ============================================================================
// Обучение и Бонусы
// ============================================================================
export async function getEducationContracts() {
  if (USE_MOCK) return structuredClone(mockStore.educationContracts);
  return request('/education/contracts');
}

export async function payEducationContract({ contractId, accountId, amount }) {
  if (REAL && !realWrapDepth) return withRealBalances('Оплата обучения', () => payEducationContract({ contractId, accountId, amount }));
  if (USE_MOCK) {
    await sleep(340);
    const contract = mockStore.educationContracts.find((c) => c.id === Number(contractId));
    const acc = mockStore.accounts.find((a) => a.id === Number(accountId));
    const val = Number(amount);
    if (!contract || !acc) throw new Error('Договор или счёт не найден.');
    if (!Number.isFinite(val) || val <= 0) throw new Error('Сумма должна быть больше нуля.');
    if (val > Number(acc.balance)) throw new Error('Недостаточно средств на счёте.');

    acc.balance = (Number(acc.balance) - val).toFixed(2);
    contract.paidAmount = (Number(contract.paidAmount) + val).toFixed(2);
    if (Number(contract.paidAmount) >= Number(contract.totalFee)) {
      contract.status = 'PAID';
    }

    // Начисление 5% бонусов за образование
    const earned = val * 0.05;
    mockStore.bonuses.balanceBonuses = (Number(mockStore.bonuses.balanceBonuses) + earned).toFixed(2);

    mockStore.allTransactions.unshift({
      id: Date.now(),
      txCode: nowTxCode('EDU'),
      createdAt: new Date().toISOString(),
      type: 'PAYMENT',
      title: contract.institution,
      counterparty: contract.contractNumber,
      accountNumber: acc.accountNumber,
      categoryName: 'Образование',
      direction: 'OUT',
      amount: val.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'IN',
      titleKey: 'notif.eduBonusTitle',
      msgKey: 'notif.eduBonusDynamic',
      amount: earned,
      currency: 'Б',
      account: contract.contractNumber,
    });
    saveMockStore();
    return { contract: structuredClone(contract), bonusEarned: earned.toFixed(2) };
  }
  return request(`/education/contracts/${contractId}/pay`, {
    method: 'POST',
    body: JSON.stringify({ accountId, amount }),
  });
}

export async function getBonusesSummary() {
  if (USE_MOCK) return structuredClone(mockStore.bonuses);
  return request('/bonuses');
}

export async function toggleBonusCategory(categoryId) {
  if (USE_MOCK) {
    await sleep(160);
    const cat = mockStore.bonuses.categories.find((c) => c.id === categoryId);
    if (!cat) throw new Error('Категория не найдена.');
    cat.selected = !cat.selected;
    saveMockStore();
    return structuredClone(mockStore.bonuses);
  }
  return request(`/bonuses/categories/${categoryId}/toggle`, { method: 'PUT' });
}

export async function redeemBonuses({ accountId }) {
  if (REAL && !realWrapDepth) return withRealBalances('Обмен бонусов', () => redeemBonuses({ accountId }));
  if (USE_MOCK) {
    await sleep(320);
    const acc = mockStore.accounts.find((a) => a.id === Number(accountId));
    const bonusVal = Number(mockStore.bonuses.balanceBonuses);
    if (!acc) throw new Error('Счёт не найден.');
    if (bonusVal <= 0) throw new Error('Нет доступных бонусов для перевода.');

    acc.balance = (Number(acc.balance) + bonusVal).toFixed(2);
    mockStore.bonuses.balanceBonuses = '0.00';
    mockStore.allTransactions.unshift({
      id: Date.now(),
      txCode: nowTxCode('BNS'),
      createdAt: new Date().toISOString(),
      type: 'DEPOSIT',
      title: 'Конвертация бонусов ORDA',
      counterparty: 'Бонусный счёт',
      accountNumber: acc.accountNumber,
      categoryName: 'Бонусы',
      direction: 'IN',
      amount: bonusVal.toFixed(2),
      fee: '0.00',
      status: 'COMPLETED',
    });
    pushNotification({
      type: 'IN',
      titleKey: 'notif.bonusRedeemTitle',
      msgKey: 'notif.bonusRedeemDynamic',
      amount: bonusVal,
      currency: '₸',
      account: acc.accountNumber,
    });
    saveMockStore();
    return { redeemed: bonusVal.toFixed(2), accountNumber: acc.accountNumber };
  }
  return request('/bonuses/redeem', {
    method: 'POST',
    body: JSON.stringify({ accountId }),
  });
}

// ============================================================================
// Уведомления (с отслеживанием непрочитанных)
// ============================================================================
export async function getNotifications() {
  if (USE_MOCK) {
    evaluateSmartNotifications();
    return structuredClone(mockStore.notifications || []);
  }
  return request('/notifications');
}

export async function markAllNotificationsRead() {
  if (USE_MOCK) {
    if (Array.isArray(mockStore.notifications)) {
      mockStore.notifications = mockStore.notifications.map((n) => ({ ...n, read: true }));
      saveMockStore();
    }
    return structuredClone(mockStore.notifications || []);
  }
  return request('/notifications/read-all', { method: 'PUT' });
}

export async function clearNotifications() {
  if (USE_MOCK) {
    mockStore.notifications = [];
    saveMockStore();
    return [];
  }
  return request('/notifications', { method: 'DELETE' });
}

// ============================================================================
// Инвестиции, биржа акций и обмен валют (с реальными котировками и курсами FX)
// ============================================================================
let lastMarketSyncMs = 0;

export async function syncRealMarketQuotes(force = false) {
  if (!USE_MOCK) return request('/invest/quotes');

  const now = Date.now();
  if (!force && now - lastMarketSyncMs < 4000 && mockStore.invest?.rates?.lastSyncedAt) {
    return structuredClone(mockStore.invest);
  }

  const inv = mockStore.invest;
  let updatedAny = false;

  // 1) Локальный серверный прокси /api/live-market (реальные котировки Yahoo Finance + НБ РК + ExchangeRate)
  try {
    const res = await fetch('/api/live-market', {
      cache: 'no-store',
      signal: AbortSignal.timeout(5600),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.rates?.USD_KZT && data?.rates?.EUR_KZT) {
        const prevUsd = Number(inv.rates.USD_KZT) || data.rates.USD_KZT;
        const prevEur = Number(inv.rates.EUR_KZT) || data.rates.EUR_KZT;
        const prevRub = Number(inv.rates.RUB_KZT) || data.rates.RUB_KZT || 5.58;

        inv.rates.USD_KZT = data.rates.USD_KZT;
        inv.rates.USD_DELTA =
          data.rates.USD_DELTA !== undefined && data.rates.USD_DELTA !== null
            ? Number(data.rates.USD_DELTA)
            : Number((data.rates.USD_KZT - prevUsd).toFixed(2));
        inv.rates.EUR_KZT = data.rates.EUR_KZT;
        inv.rates.EUR_DELTA =
          data.rates.EUR_DELTA !== undefined && data.rates.EUR_DELTA !== null
            ? Number(data.rates.EUR_DELTA)
            : Number((data.rates.EUR_KZT - prevEur).toFixed(2));
        if (data.rates.RUB_KZT) {
          inv.rates.RUB_KZT = data.rates.RUB_KZT;
          inv.rates.RUB_DELTA =
            data.rates.RUB_DELTA !== undefined && data.rates.RUB_DELTA !== null
              ? Number(data.rates.RUB_DELTA)
              : Number((data.rates.RUB_KZT - prevRub).toFixed(2));
        }
        if (data.rates.nbkRates) {
          inv.rates.nbkRates = data.rates.nbkRates;
        }
        inv.rates.EUR_USD =
          data.rates.EUR_USD || Number((data.rates.EUR_KZT / data.rates.USD_KZT).toFixed(4));
        if (Array.isArray(data.rates.historyLabels) && data.rates.historyLabels.length >= 2) {
          inv.rates.historyLabels = data.rates.historyLabels;
          inv.rates.usdHistory = data.rates.usdHistory;
          inv.rates.eurHistory = data.rates.eurHistory;
        } else {
          if (Array.isArray(inv.rates.usdHistory) && inv.rates.usdHistory.length >= 2) {
            inv.rates.usdHistory[inv.rates.usdHistory.length - 1] = data.rates.USD_KZT;
          }
          if (Array.isArray(inv.rates.eurHistory) && inv.rates.eurHistory.length >= 2) {
            inv.rates.eurHistory[inv.rates.eurHistory.length - 1] = data.rates.EUR_KZT;
          }
        }
        inv.rates.lastSyncedAt = data.fetchedAt || new Date().toISOString();
        inv.rates.sourceLabel = data.source || 'Yahoo Finance & NBK Real-Time · Live';
        updatedAny = true;
      }
      if (data?.stocks && Object.keys(data.stocks).length > 0) {
        inv.stocks = inv.stocks.map((st) => {
          const live = data.stocks[st.symbol];
          if (!live || !live.price) return st;
          return {
            ...st,
            price: live.price,
            change: live.change,
            changePct: live.changePct,
            history: live.history && live.history.length >= 2 ? live.history : st.history,
          };
        });
        updatedAny = true;
      }
    }
  } catch {
    // fallback below
  }

  // 2) Прямой CORS-запрос курсов валют (работает и в автономном Spring Boot static)
  if (!updatedAny) {
    try {
      const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (fxRes.ok) {
        const fx = await fxRes.json();
        if (fx?.rates?.KZT && fx?.rates?.EUR) {
          const usdKzt = Number(Number(fx.rates.KZT).toFixed(2));
          const eurPerUsd = Number(fx.rates.EUR);
          const rubPerUsd = Number(fx.rates.RUB || 0);
          const eurKzt = eurPerUsd > 0 ? Number((usdKzt / eurPerUsd).toFixed(2)) : inv.rates.EUR_KZT;
          const rubKzt = rubPerUsd > 0 ? Number((usdKzt / rubPerUsd).toFixed(2)) : inv.rates.RUB_KZT;
          const eurUsd = eurPerUsd > 0 ? Number((1 / eurPerUsd).toFixed(4)) : inv.rates.EUR_USD;

          if (usdKzt !== inv.rates.USD_KZT) {
            inv.rates.USD_DELTA = Number((usdKzt - inv.rates.USD_KZT).toFixed(2));
          }
          if (eurKzt !== inv.rates.EUR_KZT) {
            inv.rates.EUR_DELTA = Number((eurKzt - inv.rates.EUR_KZT).toFixed(2));
          }
          if (rubKzt && rubKzt !== inv.rates.RUB_KZT) {
            inv.rates.RUB_DELTA = Number((rubKzt - (inv.rates.RUB_KZT || rubKzt)).toFixed(2));
          }
          inv.rates.USD_KZT = usdKzt;
          inv.rates.EUR_KZT = eurKzt;
          if (rubKzt) inv.rates.RUB_KZT = rubKzt;
          inv.rates.EUR_USD = eurUsd;
          if (Array.isArray(inv.rates.usdHistory) && inv.rates.usdHistory.length >= 2) {
            inv.rates.usdHistory[inv.rates.usdHistory.length - 1] = usdKzt;
          }
          if (Array.isArray(inv.rates.eurHistory) && inv.rates.eurHistory.length >= 2) {
            inv.rates.eurHistory[inv.rates.eurHistory.length - 1] = eurKzt;
          }
          inv.rates.lastSyncedAt = new Date().toISOString();
          inv.rates.sourceLabel = 'ExchangeRate-API Live';
          updatedAny = true;
        }
      }
    } catch {
      // keep verified real baseline rates
    }
  }

  if (updatedAny) {
    lastMarketSyncMs = now;
    evaluateSmartNotifications();
    saveMockStore();
  }
  return structuredClone(inv);
}

export async function getInvestState() {
  if (USE_MOCK) {
    await sleep(60);
    await syncRealMarketQuotes(false);
    return structuredClone(mockStore.invest);
  }
  return request('/invest');
}

export async function tickMarketQuotes() {
  if (USE_MOCK) {
    return syncRealMarketQuotes(true);
  }
  return request('/invest/quotes');
}

export async function tradeStock({ symbol, side, quantity }) {
  if (USE_MOCK) {
    await sleep(260);
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Укажите целое количество акций (минимум 1).');

    const inv = mockStore.invest;
    const stock = inv.stocks.find((s) => s.symbol === symbol);
    if (!stock) throw new Error('Тикер не найден.');

    const totalUsd = Number((stock.price * qty).toFixed(2));
    const usdBal = Number(inv.balances.USD || 0);
    let holding = inv.holdings.find((h) => h.symbol === symbol);

    if (side === 'BUY') {
      if (totalUsd > usdBal) {
        throw new Error(`Недостаточно USD на инвест-счёте (доступно ${usdBal.toFixed(2)} $).`);
      }
      inv.balances.USD = (usdBal - totalUsd).toFixed(2);
      if (holding) {
        const totalQty = holding.quantity + qty;
        const avg = (holding.quantity * holding.avgBuyPrice + totalUsd) / totalQty;
        holding.quantity = totalQty;
        holding.avgBuyPrice = Number(avg.toFixed(2));
      } else {
        inv.holdings.push({
          symbol: stock.symbol,
          name: stock.name,
          quantity: qty,
          avgBuyPrice: stock.price,
        });
      }
      inv.investTransactions.unshift({
        id: Date.now(),
        createdAt: new Date().toISOString(),
        type: 'BUY',
        title: 'Покупка',
        subtitle: `${stock.symbol} · ${qty} шт. × ${stock.price.toFixed(2)} $`,
        amount: (-totalUsd).toFixed(2),
        currency: '$',
      });
      pushNotification({
        type: 'OUT',
        titleKey: 'notif.stockBuyTitle',
        msgKey: 'notif.stockDynamic',
        amount: totalUsd,
        currency: '$',
        account: `${stock.symbol} × ${qty}`,
      });
    } else {
      if (!holding || holding.quantity < qty) {
        throw new Error(`Недостаточно акций ${stock.symbol} в портфеле.`);
      }
      inv.balances.USD = (usdBal + totalUsd).toFixed(2);
      holding.quantity -= qty;
      if (holding.quantity <= 0) {
        inv.holdings = inv.holdings.filter((h) => h.symbol !== symbol);
      }
      inv.investTransactions.unshift({
        id: Date.now(),
        createdAt: new Date().toISOString(),
        type: 'SELL',
        title: 'Продажа',
        subtitle: `${stock.symbol} · ${qty} шт. × ${stock.price.toFixed(2)} $`,
        amount: totalUsd.toFixed(2),
        currency: '$',
      });
      pushNotification({
        type: 'IN',
        titleKey: 'notif.stockSellTitle',
        msgKey: 'notif.stockDynamic',
        amount: totalUsd,
        currency: '$',
        account: `${stock.symbol} × ${qty}`,
      });
    }

    saveMockStore();
    return structuredClone(inv);
  }
  return request('/invest/trade', {
    method: 'POST',
    body: JSON.stringify({ symbol, side, quantity }),
  });
}

export async function exchangeCurrency({ fromCurrency, toCurrency, amount }) {
  if (USE_MOCK) {
    await sleep(280);
    if (fromCurrency === toCurrency) throw new Error('Выберите разные валюты для обмена.');
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) throw new Error('Укажите сумму обмена больше нуля.');

    const inv = mockStore.invest;
    const avail = Number(inv.balances[fromCurrency] || 0);
    if (val > avail) {
      throw new Error(`Недостаточно средств на счёте ${fromCurrency}.`);
    }

    const { USD_KZT, EUR_KZT } = inv.rates;
    const toKzt = (cur, v) => (cur === 'KZT' ? v : cur === 'USD' ? v * USD_KZT : v * EUR_KZT);
    const fromKzt = (cur, kzt) => (cur === 'KZT' ? kzt : cur === 'USD' ? kzt / USD_KZT : kzt / EUR_KZT);

    const received = Number(fromKzt(toCurrency, toKzt(fromCurrency, val)).toFixed(2));
    if (received <= 0) throw new Error('Слишком маленькая сумма для конвертации.');

    inv.balances[fromCurrency] = (avail - val).toFixed(2);
    inv.balances[toCurrency] = (Number(inv.balances[toCurrency] || 0) + received).toFixed(2);

    const sym = (c) => (c === 'USD' ? '$' : c === 'EUR' ? '€' : 'KZT');
    inv.investTransactions.unshift({
      id: Date.now(),
      createdAt: new Date().toISOString(),
      type: 'EXCHANGE',
      title: 'Обмен валют',
      subtitle: `${val.toFixed(2)} ${fromCurrency} → ${received.toFixed(2)} ${toCurrency}`,
      amount: received.toFixed(2),
      currency: sym(toCurrency),
    });

    pushNotification({
      type: 'IN',
      titleKey: 'notif.fxTitle',
      msgKey: 'notif.fxDynamic',
      amount: received,
      currency: sym(toCurrency),
      account: `${fromCurrency} → ${toCurrency}`,
    });

    saveMockStore();
    return { invest: structuredClone(inv), received: received.toFixed(2) };
  }
  return request('/invest/exchange', {
    method: 'POST',
    body: JSON.stringify({ fromCurrency, toCurrency, amount }),
  });
}

export async function depositInvestAccount({ currency, amount, sourceAccountId = null }) {
  if (USE_MOCK) {
    await sleep(280);
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) throw new Error('Сумма пополнения должна быть больше нуля.');

    const inv = mockStore.invest;
    if (sourceAccountId) {
      const bankAcc = mockStore.accounts.find((a) => a.id === Number(sourceAccountId));
      if (!bankAcc) throw new Error('Банковский счёт не найден.');
      const kztNeeded =
        currency === 'KZT'
          ? val
          : currency === 'USD'
          ? val * inv.rates.USD_KZT
          : val * inv.rates.EUR_KZT;
      if (kztNeeded > Number(bankAcc.balance)) {
        throw new Error(`Недостаточно тенге на счёте ${bankAcc.accountNumber}.`);
      }
      bankAcc.balance = (Number(bankAcc.balance) - kztNeeded).toFixed(2);
      mockStore.allTransactions.unshift({
        id: Date.now(),
        txCode: nowTxCode('INV'),
        createdAt: new Date().toISOString(),
        type: 'TRANSFER',
        title: `Перевод на инвест-счёт (${currency})`,
        counterparty: `ORDA Invest ${currency}`,
        accountNumber: bankAcc.accountNumber,
        categoryName: 'Инвестиции',
        direction: 'OUT',
        amount: kztNeeded.toFixed(2),
        fee: '0.00',
        status: 'COMPLETED',
      });
    }

    inv.balances[currency] = (Number(inv.balances[currency] || 0) + val).toFixed(2);
    const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : 'KZT';
    inv.investTransactions.unshift({
      id: Date.now() + 1,
      createdAt: new Date().toISOString(),
      type: 'DEPOSIT',
      title: 'Пополнение',
      subtitle: `Инвестиционный счёт ${currency}`,
      amount: val.toFixed(2),
      currency: sym,
    });

    pushNotification({
      type: 'IN',
      titleKey: 'notif.investDepTitle',
      msgKey: 'notif.investDepDynamic',
      amount: val,
      currency: sym,
      account: `Invest ${currency}`,
    });

    saveMockStore();
    return structuredClone(inv);
  }
  return request('/invest/deposit', {
    method: 'POST',
    body: JSON.stringify({ currency, amount, sourceAccountId }),
  });
}

// ============================================================================
// Поддержка и сброс учебных данных
// ============================================================================
export async function submitSupportTicket({ topic, message }) {
  if (USE_MOCK) {
    await sleep(280);
    if (!message || message.trim().length < 5) {
      throw new Error('Опишите ваш вопрос (минимум 5 символов).');
    }
    const ticket = {
      id: `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
      topic,
      message: message.trim(),
      createdAt: new Date().toISOString(),
      status: 'OPEN',
    };
    mockStore.tickets.unshift(ticket);
    pushNotification({
      type: 'INFO',
      titleKey: 'notif.supportTitle',
      msgKey: 'notif.supportDynamic',
      account: ticket.id,
    });
    saveMockStore();
    return ticket;
  }
  return request('/support/tickets', {
    method: 'POST',
    body: JSON.stringify({ topic, message }),
  });
}

export function getOrdaAiSnapshot() {
  return {
    client: mockStore.user,
    accounts: (mockStore.accounts || []).map((a) => ({
      accountNumber: a.accountNumber,
      title: a.ownerLabel,
      currency: a.currency,
      balance: a.balance,
    })),
    cards: (mockStore.cards || []).map((c) => ({
      maskedNumber: c.maskedNumber,
      status: c.status,
      dailyLimit: c.dailyLimit,
    })),
    recentTransactions: (mockStore.allTransactions || []).slice(0, 18).map((tx) => ({
      date: tx.createdAt,
      type: tx.type,
      title: tx.title,
      counterparty: tx.counterparty,
      category: tx.categoryName,
      direction: tx.direction,
      amount: tx.amount,
      fee: tx.fee,
      status: tx.status,
    })),
    budgetCategories: (mockStore.categories || []).map((c) => ({
      name: c.name,
      spentThisMonth: c.spentThisMonth,
      monthlyLimit: c.monthlyLimit,
    })),
    savingsAccounts: mockStore.savingsAccounts || [],
    savingsGoals: mockStore.savingsGoals || [],
    activeCredits: mockStore.activeCredits || [],
    bonuses: {
      balanceBonuses: mockStore.bonuses?.balanceBonuses,
      thisMonthEarned: mockStore.bonuses?.thisMonthEarned,
    },
    liveMarket: {
      rates: {
        USD_KZT: mockStore.invest?.rates?.USD_KZT,
        EUR_KZT: mockStore.invest?.rates?.EUR_KZT,
        RUB_KZT: mockStore.invest?.rates?.RUB_KZT,
      },
      investBalances: mockStore.invest?.balances,
      holdings: mockStore.invest?.holdings,
      stocks: (mockStore.invest?.stocks || []).map((s) => ({
        symbol: s.symbol,
        price: s.price,
        changePct: s.changePct,
      })),
    },
  };
}

// ============================================================================
// Центр безопасности (ORDA Shield)
// ============================================================================
export async function getSecurityState() {
  ensureSecurityState(mockStore);
  return structuredClone(mockStore.security);
}

export async function updateSecuritySettings(patch = {}) {
  ensureSecurityState(mockStore);
  const sec = mockStore.security;
  if (typeof patch.pinEnabled === 'boolean') sec.pinEnabled = patch.pinEnabled;
  if (typeof patch.pinCode === 'string' && /^\d{4}$/.test(patch.pinCode)) {
    sec.pinCode = patch.pinCode;
    recordAuditEvent('PIN_CHANGED', 'Обновлён 4-значный PIN-код экрана', 'Параметры блокировки сохранены', 'OK');
  }
  if (typeof patch.twoFactorEnabled === 'boolean') {
    sec.twoFactorEnabled = patch.twoFactorEnabled;
    recordAuditEvent('2FA_TOGGLE', patch.twoFactorEnabled ? 'Включена 2FA-защита переводов' : 'Отключена 2FA-защита переводов', 'Настройка OTP подтверждения', patch.twoFactorEnabled ? 'OK' : 'WARN');
  }
  if (patch.twoFactorThreshold !== undefined) {
    const val = Number(patch.twoFactorThreshold);
    if (Number.isFinite(val) && val >= 0) sec.twoFactorThreshold = val;
  }
  if (patch.autoLockMinutes !== undefined) {
    const mins = Number(patch.autoLockMinutes);
    if (Number.isFinite(mins) && mins >= 1) sec.autoLockMinutes = mins;
  }
  if (typeof patch.blockOnlinePayments === 'boolean') {
    sec.blockOnlinePayments = patch.blockOnlinePayments;
    recordAuditEvent('ONLINE_GUARD', patch.blockOnlinePayments ? 'Интернет-платежи ограничены' : 'Интернет-платежи разрешены', 'Контроль операций по картам', 'INFO');
  }
  if (typeof patch.blockInternational === 'boolean') {
    sec.blockInternational = patch.blockInternational;
    recordAuditEvent('SWIFT_GUARD', patch.blockInternational ? 'Заблокированы SWIFT-переводы' : 'Разрешены SWIFT-переводы', 'Контроль трансграничных операций', 'INFO');
  }
  saveMockStore();
  return structuredClone(sec);
}

export function verifySecurityPin(pin) {
  ensureSecurityState(mockStore);
  const ok = String(pin || '').trim() === String(mockStore.security.pinCode || '1234');
  if (!ok) {
    recordAuditEvent('PIN_FAIL', 'Неверный PIN при разблокировке экрана', 'Попытка снятия блокировки', 'WARN');
    saveMockStore();
  } else {
    sessionStorage.removeItem('orda_screen_locked');
  }
  return ok;
}

export async function changeUserPassword({ currentPassword, newPassword }) {
  await sleep(240);
  ensureSecurityState(mockStore);
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Новый пароль должен содержать минимум 6 символов.');
  }
  const username = mockStore.user?.username || 'rustem';
  const users = Array.isArray(mockStore.registeredUsers) ? mockStore.registeredUsers : [];
  const target = users.find((u) => u.username.toLowerCase() === username.toLowerCase()) || users[0];
  if (target && target.password !== currentPassword) {
    recordAuditEvent('PWD_FAIL', 'Неверный текущий пароль при попытке смены', `Пользователь: ${username}`, 'WARN');
    saveMockStore();
    throw new Error('Текущий пароль указан неверно.');
  }
  if (target) target.password = newPassword;
  mockStore.security.lastPasswordChangeAt = new Date().toISOString();
  recordAuditEvent('PWD_CHANGED', 'Пароль входа успешно обновлён', 'Усилена защита учётной записи', 'OK');
  pushNotification({
    type: 'INFO',
    titleText: 'ORDA Shield',
    msgText: 'Пароль от личного кабинета успешно обновлён.',
  });
  saveMockStore();
  return true;
}

export async function logSecurityEvent({ type = 'INFO', title, details = '', level = 'INFO' }) {
  recordAuditEvent(type, title, details, level);
  saveMockStore();
  return structuredClone(mockStore.security.auditLog);
}

export async function terminateOtherSessions() {
  await sleep(200);
  ensureSecurityState(mockStore);
  const removed = mockStore.security.sessions.filter((s) => !s.current).length;
  mockStore.security.sessions = mockStore.security.sessions.filter((s) => s.current);
  recordAuditEvent('SESSIONS_REVOKED', 'Завершены сторонние активные сессии', `Закрыто сеансов: ${removed}`, 'OK');
  saveMockStore();
  return structuredClone(mockStore.security);
}

// ============================================================================
// Административный кабинет и управление защитой ORDA Shield
// ============================================================================
export async function getAdminDashboardData() {
  await sleep(100);
  ensureSecurityState(mockStore);
  ensureDefaultUsers(mockStore);

  const usdRate = Number(mockStore.invest?.rates?.USD_KZT || 462.71);
  const eurRate = Number(mockStore.invest?.rates?.EUR_KZT || 495.69);
  const totalLiquidityKzt = (mockStore.accounts || []).reduce((sum, acc) => {
    const val = Number(acc.balance || 0);
    if (acc.currency === 'USD') return sum + val * usdRate;
    if (acc.currency === 'EUR') return sum + val * eurRate;
    return sum + val;
  }, 0);

  const totalVolumeKzt = (mockStore.allTransactions || []).reduce(
    (sum, tx) => sum + Number(tx.amount || 0),
    0
  );
  const frozenCardsCount = (mockStore.cards || []).filter(
    (c) => c.status === 'FROZEN' || c.status === 'BLOCKED'
  ).length;
  const auditLog = mockStore.security?.auditLog || [];
  const warningEvents = auditLog.filter((a) => a.level === 'WARN').length;
  const guard = getLoginGuardState();

  return {
    user: structuredClone(mockStore.user),
    clients: structuredClone(mockStore.registeredUsers || []).filter((u) => u.role !== 'ADMIN'),
    admins: structuredClone(mockStore.registeredUsers || []).filter((u) => u.role === 'ADMIN'),
    accounts: structuredClone(mockStore.accounts || []),
    cards: structuredClone(mockStore.cards || []),
    transactions: structuredClone(mockStore.allTransactions || []).slice(0, 25),
    security: structuredClone(mockStore.security),
    tickets: structuredClone(mockStore.tickets || []),
    loginGuard: {
      fails: Number(guard.fails || 0),
      lockedUntil: Number(guard.lockedUntil || 0),
      isLocked: Boolean(guard.lockedUntil && Date.now() < guard.lockedUntil),
    },
    stats: {
      totalLiquidityKzt: totalLiquidityKzt.toFixed(2),
      totalVolumeKzt: totalVolumeKzt.toFixed(2),
      clientsCount: (mockStore.registeredUsers || []).filter((u) => u.role !== 'ADMIN').length,
      accountsCount: (mockStore.accounts || []).length,
      cardsCount: (mockStore.cards || []).length,
      frozenCardsCount,
      warningEvents,
      txCount: (mockStore.allTransactions || []).length,
    },
  };
}

export async function adminToggleCardFreeze(cardId) {
  if (mockStore.user?.role !== 'ADMIN') {
    throw new Error('Действие доступно только администратору.');
  }
  const card = (mockStore.cards || []).find((c) => Number(c.id) === Number(cardId));
  if (!card) throw new Error('Карта не найдена.');
  const nextStatus = card.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
  card.status = nextStatus;
  card.frozenBy = nextStatus === 'BLOCKED' ? 'ADMIN' : null;
  recordAuditEvent(
    nextStatus === 'BLOCKED' ? 'ADMIN_BLOCK_CARD' : 'ADMIN_UNBLOCK_CARD',
    nextStatus === 'BLOCKED'
      ? `Администратор заблокировал карту ${card.maskedNumber}`
      : `Администратор разблокировал карту ${card.maskedNumber}`,
    `Счёт ${card.accountNumber}`,
    nextStatus === 'BLOCKED' ? 'WARN' : 'OK'
  );
  pushNotification({
    type: nextStatus === 'BLOCKED' ? 'WARN' : 'INFO',
    smartCategory: 'security',
    actionHref: '/cards.html',
    titleText: 'ORDA Shield · Admin',
    msgText:
      nextStatus === 'BLOCKED'
        ? `Карта ${card.maskedNumber} заблокирована администратором. Снять блокировку может только банк.`
        : `Карта ${card.maskedNumber} разблокирована администратором и снова активна.`,
  });
  saveMockStore();
  return structuredClone(card);
}

export async function adminUpdateCardLimit(cardId, dailyLimit) {
  const num = Number(dailyLimit);
  if (!Number.isFinite(num) || num < 1000) {
    throw new Error('Минимальный дневной лимит — 1 000 ₸.');
  }
  const card = (mockStore.cards || []).find((c) => Number(c.id) === Number(cardId));
  if (!card) throw new Error('Карта не найдена.');
  card.dailyLimit = num.toFixed(2);
  recordAuditEvent(
    'ADMIN_LIMIT_UPDATE',
    `Администратор изменил дневной лимит ${card.maskedNumber}`,
    `Новый лимит: ${num.toLocaleString('ru-RU')} ₸`,
    'INFO'
  );
  saveMockStore();
  return structuredClone(card);
}

export async function adminUnlockLoginGuard() {
  saveLoginGuardState({ fails: 0, lockedUntil: 0 });
  recordAuditEvent('ADMIN_UNLOCK_GUARD', 'Сброшен счётчик блокировки входа (Brute-Force Guard)', 'Доступ к авторизации восстановлен администратором', 'OK');
  saveMockStore();
  return true;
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
  modelPreference = null,
  onChunk = null,
}) {
  let snapshot = {};
  try {
    snapshot = contextOverride || getOrdaAiSnapshot() || {};
  } catch {
    snapshot = {};
  }
  const rawModel = String(modelPreference || localStorage.getItem('orda_ai_model') || 'claude-haiku').toLowerCase();
  const chosenModel = rawModel === 'openrouter' ? 'openrouter' : 'claude-haiku';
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
          modelPreference: chosenModel,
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
      throw new Error('Сервер ORDA AI не успел ответить. Попробуйте ещё раз.');
    }
    throw new Error('Не удалось связаться с сервером ORDA AI.');
  }

  const ctype = res.headers.get('content-type') || '';
  if (wantStream && res.ok && ctype.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullReply = '';
    let resolvedModel = chosenModel;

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
    throw new Error('Сервер ORDA AI вернул некорректный ответ.');
  }
  if (!res.ok || !data?.ok || !data?.reply) {
    throw new Error(data?.error || `Ошибка сервера ORDA AI (${res.status}).`);
  }
  if (wantStream) onChunk(data.reply);
  return { ok: true, reply: data.reply, model: data.model || chosenModel };
}

export function resetAllDemoData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem('orda_digital_sim_store_v3');
  localStorage.removeItem('orda_digital_sim_store_v2');
  localStorage.removeItem(LOGIN_GUARD_KEY);
  sessionStorage.removeItem('orda_screen_locked');
  window.location.reload();
}
