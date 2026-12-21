// Экран «Мой банк»: все продукты клиента одним списком (карты, счета, депозиты, кредиты).
// Данные берутся с сервера теми же функциями, что и на остальных страницах.
import {
  getCurrentUser,
  getAccounts,
  getCards,
  getSavingsAccounts,
  getActiveCredits,
  getBonusesSummary,
  getExpenseAnalytics,
} from './api.js';
import { translateDynamic } from './i18n.js';
import { formatMoney, escapeHtml } from './utils.js';
import { renderShell, refreshNotificationsBadge } from './layout.js';
import { mt, icon } from './mobile-app.js';

const rootEl = document.getElementById('mybank-content-root');

const state = {
  user: null,
  accounts: [],
  cards: [],
  deposits: [],
  credits: [],
  bonuses: null,
  analytics: null,
  loading: true,
  error: '',
};

const CURRENCY_SIGN = { KZT: '₸', USD: '$', EUR: '€', RUB: '₽' };

function shell() {
  renderShell({
    activeNavId: 'mybank',
    user: state.user || { fullName: '...', initials: 'Р' },
    onLanguageChange: renderPage,
  });
}

function addRow(href, title, sub) {
  return `
    <a href="${href}" class="orda-m-row orda-m-row--add">
      <span class="orda-m-row-icon orda-m-row-icon--plus">+</span>
      <span class="orda-m-row-main">
        <strong>${escapeHtml(title)}</strong>
        ${sub ? `<small>${escapeHtml(sub)}</small>` : ''}
      </span>
    </a>`;
}

function section(title, rowsHtml) {
  return `
    <section class="orda-m-block">
      ${title ? `<div class="orda-m-block-title">${escapeHtml(title)}</div>` : ''}
      <div class="orda-m-list">${rowsHtml}</div>
    </section>`;
}

function renderAnalytics() {
  const cats = state.analytics?.categories || [];
  const total = state.analytics?.totalExpenses;
  if (!cats.length && !total) return '';
  const bar = cats
    .filter((c) => Number(c.percent) > 0)
    .map((c) => `<span style="flex:${Number(c.percent)};background:${escapeHtml(c.color)};"></span>`)
    .join('');
  return `
    <a href="/analytics.html" class="orda-m-block orda-m-analytics">
      <div class="orda-m-block-head">
        <strong>${escapeHtml(mt('analytics'))}</strong>
        ${icon('chevron', 16)}
      </div>
      <div class="orda-m-analytics-line">${escapeHtml(mt('analyticsLine'))}: <strong class="tabular">${formatMoney(total || 0)}</strong></div>
      <div class="orda-m-analytics-bar">${bar || '<span style="flex:1;background:var(--orda-border, #E2E8F6);"></span>'}</div>
    </a>`;
}

function renderPage() {
  if (!rootEl) return;
  document.title = `ORDA Digital — ${mt('myBank')}`;
  shell();
  refreshNotificationsBadge();

  if (state.loading) {
    rootEl.innerHTML = `
      <h1 class="orda-m-page-title">${escapeHtml(mt('myBank'))}</h1>
      <div class="orda-skeleton" style="height:90px;border-radius:20px;margin-bottom:14px;"></div>
      <div class="orda-skeleton" style="height:220px;border-radius:20px;margin-bottom:14px;"></div>
      <div class="orda-skeleton" style="height:160px;border-radius:20px;"></div>`;
    return;
  }

  if (state.error) {
    rootEl.innerHTML = `
      <h1 class="orda-m-page-title">${escapeHtml(mt('myBank'))}</h1>
      <div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>`;
    return;
  }

  const accountById = new Map(state.accounts.map((a) => [a.id, a]));

  const bonusesHtml = state.bonuses
    ? section(
        '',
        `<a href="/bonuses.html" class="orda-m-row">
          <span class="orda-m-row-icon orda-m-row-icon--gold">${icon('gift', 22)}</span>
          <span class="orda-m-row-main"><strong>${escapeHtml(mt('bonuses'))}</strong><small>${escapeHtml(mt('bonusRate'))}</small></span>
          <span class="orda-m-row-sum tabular">${formatMoney(state.bonuses.balanceBonuses, 'Б')}</span>
        </a>`
      )
    : '';

  const cardsRows = state.cards
    .map((c) => {
      const acc = accountById.get(c.accountId);
      const last4 = String(c.maskedNumber || '').slice(-4);
      const sign = CURRENCY_SIGN[acc?.currency] || '₸';
      const frozen = c.status === 'FROZEN' || c.status === 'BLOCKED';
      return `
        <a href="/cards.html" class="orda-m-row">
          <span class="orda-m-minicard orda-m-minicard--${escapeHtml(c.variant || 'blue')}">
            <span>${escapeHtml(last4)}</span>
          </span>
          <span class="orda-m-row-main">
            <strong>ORDA VISA · ${escapeHtml(translateDynamic(acc?.title || ''))}</strong>
            <small>•••• ${escapeHtml(last4)}${frozen ? ` · ${escapeHtml(mt('frozen'))}` : ''}</small>
          </span>
          <span class="orda-m-row-sum tabular">${acc ? formatMoney(acc.balance, sign) : ''}</span>
        </a>`;
    })
    .join('');

  const accountRows = state.accounts
    .map((a) => {
      const sign = CURRENCY_SIGN[a.currency] || a.currency || '₸';
      return `
        <a href="/cards.html" class="orda-m-row">
          <span class="orda-m-row-icon">${escapeHtml(sign)}</span>
          <span class="orda-m-row-main">
            <strong>${escapeHtml(translateDynamic(a.title || a.ownerLabel || ''))}</strong>
            <small>${escapeHtml(a.accountNumber || '')}</small>
          </span>
          <span class="orda-m-row-sum tabular">${formatMoney(a.balance, sign)}</span>
        </a>`;
    })
    .join('');

  const depositRows = state.deposits
    .map(
      (d) => `
        <a href="/savings.html" class="orda-m-row">
          <span class="orda-m-row-icon">${icon('piggy', 22)}</span>
          <span class="orda-m-row-main">
            <strong>${escapeHtml(translateDynamic(d.name || ''))}</strong>
            <small>${escapeHtml(String(d.annualRate || '').replace('.', ','))}% ${escapeHtml(mt('rate'))} · ${escapeHtml(d.accountNumber || '')}</small>
          </span>
          <span class="orda-m-row-sum tabular">${formatMoney(d.balance)}</span>
        </a>`
    )
    .join('');

  const creditRows = state.credits
    .map(
      (c) => `
        <a href="/credits.html" class="orda-m-row">
          <span class="orda-m-row-icon">${icon('credit', 22)}</span>
          <span class="orda-m-row-main">
            <strong>${escapeHtml(translateDynamic(c.programName || c.productName || ''))}</strong>
            <small>${escapeHtml(mt('debt'))}: ${formatMoney(c.remainingDebt)}${c.monthlyPayment ? ` · ${formatMoney(c.monthlyPayment)} ${escapeHtml(mt('perMonth'))}` : ''}</small>
          </span>
        </a>`
    )
    .join('');

  rootEl.innerHTML = `
    <div class="orda-m-mybank">
      <h1 class="orda-m-page-title">${escapeHtml(mt('myBank'))}</h1>
      ${bonusesHtml}
      ${renderAnalytics()}
      ${section(mt('cards'), cardsRows + addRow('/cards.html', mt('openCard')))}
      ${section(mt('currentAccounts'), accountRows + addRow('/cards.html', mt('openAccount')))}
      ${section(mt('deposits'), depositRows + addRow('/savings.html', mt('openDeposit'), mt('openDepositSub')))}
      ${section(mt('credits'), creditRows + addRow('/credits.html', mt('openCredit'), mt('openCreditSub')))}
    </div>
  `;
}

async function init() {
  renderPage();
  try {
    const [user, accounts, cards] = await Promise.all([getCurrentUser(), getAccounts(), getCards()]);
    state.user = user;
    state.accounts = accounts || [];
    state.cards = cards || [];
    // Необязательные блоки: если какой-то запрос не удался, остальная страница всё равно показывается.
    const [deposits, credits, bonuses, analytics] = await Promise.all([
      getSavingsAccounts().catch(() => []),
      getActiveCredits().catch(() => []),
      getBonusesSummary().catch(() => null),
      getExpenseAnalytics('THIS_MONTH').catch(() => null),
    ]);
    state.deposits = Array.isArray(deposits) ? deposits : [];
    state.credits = Array.isArray(credits) ? credits : [];
    state.bonuses = bonuses;
    state.analytics = analytics;
  } catch (err) {
    state.error = err.message || 'Error';
  }
  state.loading = false;
  renderPage();
}

init();
