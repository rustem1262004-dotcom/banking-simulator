import {
  getCurrentUser,
  getAccounts,
  getAccountSummary,
  getCards,
  toggleCardFreeze,
  getHomeTransactions,
  getExpenseAnalytics,
  getCreditSummary,
  getInvestState,
  tickMarketQuotes,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, escapeHtml, getStockLogoSvg } from './utils.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge, ORDA_LOGO_HTML } from './layout.js';

const state = {
  user: null,
  accounts: [],
  cards: [],
  transactions: [],
  analytics: null,
  credit: null,
  invest: null,
  period: 'THIS_MONTH',
  balanceHidden: false,
  cardNumberRevealed: false,
  loading: true,
  loadError: null,
  chartInstance: null,
  liveTimer: null,
};

async function init() {
  try {
    state.loading = true;
    renderLoading();

    const [user, accounts, cards, transactions, analytics, credit, invest, summary] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getCards(),
      getHomeTransactions(5),
      getExpenseAnalytics(state.period),
      getCreditSummary(),
      getInvestState(),
      getAccountSummary().catch(() => null),
    ]);

    state.user = user;
    state.accounts = accounts;
    state.cards = cards;
    state.transactions = transactions;
    state.analytics = analytics;
    state.credit = credit;
    state.invest = invest;
    state.summary = summary;
    state.loading = false;
    state.loadError = null;

    renderPage();

    if (state.liveTimer) clearInterval(state.liveTimer);
    state.liveTimer = setInterval(refreshHomeMarketLive, 18000);

  } catch (err) {
    state.loading = false;
    state.loadError = err.message || 'Error';
    renderShell({
      activeNavId: 'home',
      user: { fullName: '', initials: '' },
      onLanguageChange: () => renderPage(),
    });
    renderError();
  }
}

async function refreshHomeMarketLive() {
  if (document.hidden || state.loading) return;
  try {
    state.invest = await tickMarketQuotes();
    const balEl = document.getElementById('home-total-balance-value');
    if (balEl && !state.balanceHidden) {
      balEl.textContent = formatMoney(getTotalBalanceString());
    }
    const stripWrap = document.getElementById('home-market-strip-wrap');
    if (stripWrap) {
      stripWrap.innerHTML = renderMarketStripHtml();
    }
    refreshNotificationsBadge();
  } catch {
    // ignore transient network errors
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !state.loading) {
    refreshHomeMarketLive();
  }
});

function renderLoading() {
  renderShell({
    activeNavId: 'home',
    user: { fullName: '...', initials: '·' },
    onLanguageChange: () => renderPage(),
  });

  const root = document.getElementById('home-content-root');
  if (!root) return;
  root.innerHTML = `
    <div class="orda-home-hero">
      <div class="orda-skeleton" style="height:206px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:206px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:206px; border-radius:20px;"></div>
    </div>
    <div class="orda-skeleton" style="height:124px; border-radius:20px; margin-bottom:22px;"></div>
    <div class="orda-home-bottom">
      <div class="orda-skeleton" style="height:280px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:280px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:280px; border-radius:20px;"></div>
    </div>
  `;
}

function renderError() {
  const root = document.getElementById('home-content-root');
  if (!root) return;
  root.innerHTML = `
    <div class="orda-card">
      <div class="orda-alert orda-alert--error">
        <span>${escapeHtml(state.loadError)}</span>
      </div>
      <button type="button" class="orda-btn-secondary" id="home-retry-btn">${escapeHtml(t('common.retry'))}</button>
    </div>
  `;
  document.getElementById('home-retry-btn')?.addEventListener('click', init);
}

function getTotalBalanceString() {
  if (state.summary) return state.summary.totalKzt; // сервер уже пересчитал все счета по текущему курсу
  const usdRate = Number(state.invest?.rates?.USD_KZT || 463.02);
  const eurRate = Number(state.invest?.rates?.EUR_KZT || 496.17);
  const sum = state.accounts.reduce((acc, item) => {
    const val = Number(item.balance || 0);
    if (item.currency === 'USD') return acc + val * usdRate;
    if (item.currency === 'EUR') return acc + val * eurRate;
    return acc + val;
  }, 0);
  return sum.toFixed(2);
}

function renderMarketStripHtml() {
  if (!state.invest) return '';
  const r = state.invest.rates;
  const aapl = state.invest.stocks.find((s) => s.symbol === 'AAPL') || state.invest.stocks[0];
  const nvda = state.invest.stocks.find((s) => s.symbol === 'NVDA') || state.invest.stocks[2];
  const kspi = state.invest.stocks.find((s) => s.symbol === 'KSPI') || state.invest.stocks[3];
  const syncClock = r.lastSyncedAt
    ? new Date(r.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';

  const chips = [
    {
      href: '/invest.html?tab=exchange',
      label: 'USD / KZT',
      val: `${Number(r.USD_KZT).toFixed(2)} ₸`,
      delta: r.USD_DELTA,
      unit: ' ₸',
    },
    {
      href: '/invest.html?tab=exchange',
      label: 'EUR / KZT',
      val: `${Number(r.EUR_KZT).toFixed(2)} ₸`,
      delta: r.EUR_DELTA,
      unit: ' ₸',
    },
    r.RUB_KZT && {
      href: '/invest.html?tab=exchange',
      label: 'RUB / KZT',
      val: `${Number(r.RUB_KZT).toFixed(2)} ₸`,
      delta: r.RUB_DELTA || 0,
      unit: ' ₸',
    },
    aapl && {
      href: '/invest.html',
      symbol: aapl.symbol,
      label: `${aapl.symbol} · ${aapl.name}`,
      val: `$${aapl.price.toFixed(2)}`,
      delta: aapl.changePct,
      unit: '%',
    },
    nvda && {
      href: '/invest.html',
      symbol: nvda.symbol,
      label: `${nvda.symbol} · ${nvda.name}`,
      val: `$${nvda.price.toFixed(2)}`,
      delta: nvda.changePct,
      unit: '%',
    },
    kspi && {
      href: '/invest.html',
      symbol: kspi.symbol,
      label: `${kspi.symbol} · ${kspi.name}`,
      val: `$${kspi.price.toFixed(2)}`,
      delta: kspi.changePct,
      unit: '%',
    },
  ].filter(Boolean);

  return `
    <section class="orda-card" style="margin-bottom:22px; padding:18px 24px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; margin-bottom:14px;">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:2px;">${escapeHtml(t('home.fxStripTitle'))}</h2>
          <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('home.fxStripSub'))}${r.sourceLabel ? ` · ${escapeHtml(translateDynamic(r.sourceLabel))}` : ''}${syncClock ? ` (${escapeHtml(syncClock)})` : ''}</div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a href="/invest.html?tab=exchange" class="orda-btn-secondary" style="height:38px;">${escapeHtml(t('nav.exchange'))}</a>
          <a href="/invest.html" class="orda-btn-gold" style="height:38px; padding:0 16px;">${escapeHtml(t('home.openExchangeBtn'))}</a>
        </div>
      </div>

      <div class="orda-fx-strip-grid is-6">
        ${chips
          .map((c) => {
            const up = Number(c.delta) >= 0;
            return `
              <a href="${c.href}" class="orda-account-item" style="padding:12px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px;">
                <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                  ${c.symbol ? getStockLogoSvg(c.symbol, 32) : ''}
                  <div style="min-width:0;">
                    <div style="font-size:12px; color:var(--orda-text-muted); font-weight:600;">${escapeHtml(c.label)}</div>
                    <div class="tabular" style="font-size:16px; font-weight:700; color:var(--orda-text); margin-top:2px;">${escapeHtml(c.val)}</div>
                  </div>
                </div>
                <span class="orda-pill ${up ? 'orda-pill--success' : 'orda-pill--error'} tabular" style="font-size:11.5px;">
                  ${up ? '+' : ''}${Number(c.delta).toFixed(2)}${c.unit}
                </span>
              </a>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderPromosStripHtml() {
  const cards = [
    {
      href: '/credits.html?program=student-edu',
      pill: '0·0·12',
      pillClass: 'is-red',
      bonus: `10% ${t('ui.bonusSym')}`,
      title: t('home.promo1Title'),
      desc: t('home.promo1Desc'),
      cta: t('home.promo1Cta'),
      accent: 'is-warm',
    },
    {
      href: '/education.html',
      pill: `5% ${t('ui.bonusSym')}`,
      pillClass: 'is-green',
      bonus: '0 ₸',
      title: t('home.promo2Title'),
      desc: t('home.promo2Desc'),
      cta: t('home.promo2Cta'),
      accent: 'is-royal',
    },
    {
      href: '/savings.html?tab=open',
      pill: '16,0%',
      pillClass: 'is-gold',
      bonus: 'ORDA',
      title: t('home.promo3Title'),
      desc: t('home.promo3Desc'),
      cta: t('home.promo3Cta'),
      accent: 'is-emerald',
    },
    {
      href: '/bonuses.html',
      pill: `10% ${t('ui.bonusSym')}`,
      pillClass: 'is-green',
      bonus: `1 ${t('ui.bonusSym')} = 1 ₸`,
      title: t('home.promo4Title'),
      desc: t('home.promo4Desc'),
      cta: t('home.promo4Cta'),
      accent: 'is-violet',
    },
  ];

  return `
    <section class="orda-card orda-promos-section" style="margin-bottom:22px;">
      <div class="orda-card-head" style="margin-bottom:14px;">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:2px;">${escapeHtml(t('home.promosTitle'))}</h2>
          <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('home.promosSub'))}</div>
        </div>
        <a href="/bonuses.html" class="orda-link-more">${escapeHtml(t('home.promosAllLink'))}</a>
      </div>

      <div class="orda-promo-hero-strip">
        <div class="orda-promo-hero-copy">
          <div class="orda-promo-hero-eyebrow">${escapeHtml(t('home.promoHeroEyebrow'))}</div>
          <div class="orda-promo-hero-title">${escapeHtml(t('home.promoHeroTitle'))}</div>
          <div class="orda-promo-hero-sub">${escapeHtml(t('home.promoHeroSub'))}</div>
        </div>
        <div class="orda-promo-hero-badges">
          <span class="orda-promo-big-num">0·0·12</span>
          <a href="/bonuses.html" class="orda-btn-gold" style="height:40px; padding:0 16px;">${escapeHtml(t('home.promoHeroBtn'))}</a>
        </div>
      </div>

      <div class="orda-promos-grid">
        ${cards
          .map(
            (c) => `
          <a href="${c.href}" class="orda-offer-tile ${c.accent}">
            <div class="orda-offer-badges">
              <span class="orda-offer-badge ${c.pillClass}">${escapeHtml(c.pill)}</span>
              <span class="orda-offer-badge is-sub">${escapeHtml(c.bonus)}</span>
            </div>
            <div class="orda-offer-title">${escapeHtml(c.title)}</div>
            <div class="orda-offer-desc">${escapeHtml(c.desc)}</div>
            <div class="orda-offer-cta">${escapeHtml(c.cta)}</div>
          </a>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderPage() {
  document.title = t('home.pageTitle');
  renderShell({
    activeNavId: 'home',
    user: state.user || { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  const root = document.getElementById('home-content-root');
  if (!root) return;

  const primaryCard = state.cards[0];
  const isAdminBlocked = primaryCard?.status === 'BLOCKED';
  const isFrozen = primaryCard?.status === 'FROZEN' || isAdminBlocked;
  const variantClass =
    primaryCard?.variant === 'emerald'
      ? 'is-variant-emerald'
      : primaryCard?.variant === 'gold'
      ? 'is-variant-gold'
      : '';
  const totalBalance = getTotalBalanceString();
  const deltaNum = Number(state.analytics?.monthlyDelta || 0);
  const deltaClass = deltaNum < 0 ? 'is-negative' : 'is-positive';

  const cardNumberText = state.cardNumberRevealed
    ? primaryCard?.fullNumber || '•••• •••• •••• 3626'
    : primaryCard?.maskedNumber || '•••• •••• •••• 3626';

  const txRowsHtml =
    state.transactions.length === 0
      ? `<div class="orda-empty-state" style="padding:20px 0;"><p>${escapeHtml(t('home.emptyTx'))}</p></div>`
      : state.transactions
          .map((tx) => {
            const isIn = tx.direction === 'IN';
            return `
              <div class="orda-tx-row">
                <div class="orda-tx-left">
                  <div class="orda-tx-icon ${isIn ? 'orda-tx-icon--in' : 'orda-tx-icon--out'}">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      ${
                        isIn
                          ? '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>'
                          : '<path d="M7 17L17 7M7 7h10v10"/>'
                      }
                    </svg>
                  </div>
                  <div style="min-width:0;">
                    <div class="orda-tx-title">${escapeHtml(translateDynamic(tx.title))}</div>
                    <div class="orda-tx-meta">${escapeHtml(translateDynamic(tx.subtitle))}</div>
                  </div>
                </div>
                <div class="orda-tx-right">
                  <div class="orda-tx-sum ${isIn ? 'is-in' : ''}">
                    ${escapeHtml(formatMoney(isIn ? tx.amount : -Number(tx.amount), '₸', isIn))}
                  </div>
                  <div class="orda-tx-date">${escapeHtml(translateDynamic(tx.dateLabel))}</div>
                </div>
              </div>
            `;
          })
          .join('');

  const categories = state.analytics?.categories || [];
  const legendHtml = categories
    .map(
      (cat) => `
      <div class="orda-legend-row">
        <span class="orda-legend-name">
          <span class="orda-legend-dot" style="background:${escapeHtml(cat.color)};"></span>
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(translateDynamic(cat.name))}</span>
        </span>
        <span style="font-weight:600; color:var(--orda-text); white-space:nowrap;">${Number(cat.percent).toFixed(1).replace('.', ',')} %</span>
      </div>
    `
    )
    .join('');

  const credit = state.credit || {
    hasActiveCredit: false,
    productName: t('home.eduCreditName'),
    productSubtitle: t('home.eduCreditSub'),
    remainingDebt: '0.00',
  };

  root.innerHTML = `
    <section class="orda-home-hero">
      <div class="orda-balance-card">
        <div class="orda-balance-top">
          <span>${escapeHtml(t('home.totalBalance'))}</span>
          <button type="button" class="orda-eye-btn" id="home-toggle-balance" aria-label="Toggle balance">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              ${
                state.balanceHidden
                  ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M1 1l22 22"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>'
                  : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
              }
            </svg>
          </button>
        </div>

        <div class="orda-balance-value" id="home-total-balance-value">
          ${state.balanceHidden ? '•••••• ₸' : escapeHtml(formatMoney(totalBalance))}
        </div>

        <div class="orda-balance-bottom">
          <span class="orda-delta-pill ${deltaClass}">
            ${deltaNum < 0 ? '↘' : '↗'} ${escapeHtml(formatMoney(state.analytics?.monthlyDelta || 0))}
          </span>
          <span class="orda-balance-meta">
            ${escapeHtml(t('home.forMonth'))} (${escapeHtml(state.analytics?.monthlyDeltaPercent || '0')} %) · ${state.accounts.length} ${escapeHtml(t('common.accountsWord'))}
          </span>
        </div>
      </div>

      <div class="orda-virtual-card ${variantClass} ${isFrozen ? 'is-frozen' : ''}">
        <div class="orda-vcard-head">
          <div class="orda-vcard-brand">
            <span class="orda-vcard-logo">${ORDA_LOGO_HTML}</span>
            <span>ORDA<br/><span style="font-weight:400;">Digital</span></span>
          </div>
          <span class="orda-vcard-badge">
            ${escapeHtml(isAdminBlocked ? t('common.blockedByAdmin') : isFrozen ? t('home.cardFrozen') : t('home.virtualCard'))}
          </span>
        </div>

        <div class="orda-vcard-number-row">
          <button type="button" id="home-toggle-card-num" class="orda-vcard-number">
            ${escapeHtml(cardNumberText)}
          </button>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.9" stroke-linecap="round">
            <path d="M8.5 14.5A4 4 0 0 0 8.5 9.5M12 17a7.5 7.5 0 0 0 0-10M15.5 19.5a11 11 0 0 0 0-15"/>
          </svg>
        </div>

        <div class="orda-vcard-foot">
          <span style="font-size:14px; font-weight:600; opacity:0.9;">${escapeHtml(primaryCard?.expiry || '12/30')}</span>
          <span class="orda-vcard-visa">VISA</span>
        </div>
      </div>

      <div class="orda-card-actions-col">
        <button type="button" class="orda-side-action-btn" id="home-btn-requisites">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          <span>${escapeHtml(t('home.requisites'))}</span>
        </button>

        <a href="/limits.html" class="orda-side-action-btn" id="home-btn-limits">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <span>${escapeHtml(t('home.limits'))}</span>
        </a>

        <button type="button" class="orda-side-action-btn ${isFrozen ? 'is-frozen-active' : ''}" id="home-btn-freeze" ${isAdminBlocked ? 'disabled style="opacity:0.75;cursor:not-allowed;color:var(--orda-danger);border-color:rgba(220,38,38,0.35);"' : ''}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            ${
              isAdminBlocked
                ? '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
                : '<path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07"/>'
            }
          </svg>
          <span>${escapeHtml(isAdminBlocked ? t('common.blockedByAdminShort') : isFrozen ? t('home.unfreeze') : t('home.freeze'))}</span>
        </button>
      </div>
    </section>

    <section class="orda-card orda-quick-actions-card">
      <h2 class="orda-card-title">${escapeHtml(t('home.quickActions'))}</h2>
      <div class="orda-quick-grid">
        <a href="/transfers.html" class="orda-quick-tile">
          <span class="orda-quick-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
          </span>
          <span style="white-space:pre-line;">${escapeHtml(t('home.qaTransfer'))}</span>
        </a>

        <a href="/payments.html?category=mobile" class="orda-quick-tile">
          <span class="orda-quick-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>
            </svg>
          </span>
          <span style="white-space:pre-line;">${escapeHtml(t('home.qaMobile'))}</span>
        </a>

        <a href="/payments.html?category=education" class="orda-quick-tile orda-quick-tile--edu">
          <span class="orda-quick-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>
            </svg>
          </span>
          <span style="white-space:pre-line;">${escapeHtml(t('home.qaEdu'))}</span>
        </a>

        <a href="/payments.html" class="orda-quick-tile">
          <span class="orda-quick-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>
            </svg>
          </span>
          <span style="white-space:pre-line;">${escapeHtml(t('home.qaPay'))}</span>
        </a>

        <a href="/invest.html" class="orda-quick-tile">
          <span class="orda-quick-icon" style="color:var(--orda-gold-text); background:var(--orda-gold-soft);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/>
            </svg>
          </span>
          <span style="white-space:pre-line;">${escapeHtml(t('home.qaInvest'))}</span>
        </a>

      </div>
    </section>

    ${renderPromosStripHtml()}

    <div id="home-market-strip-wrap">${renderMarketStripHtml()}</div>

    <div class="orda-home-bottom">
      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('home.recentTx'))}</h2>
          <a href="/history.html" id="home-all-tx-link" class="orda-link-more">${escapeHtml(t('home.allTx'))}</a>
        </div>
        <div class="orda-tx-list">${txRowsHtml}</div>
      </section>

      <section class="orda-card" id="analytics" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div class="orda-card-head">
            <h2 class="orda-card-title">${escapeHtml(t('home.analytics'))}</h2>
            <div style="display:flex; align-items:center; gap:8px;">
              <select id="home-analytics-period" class="orda-period-select" aria-label="Period">
                <option value="THIS_MONTH" ${state.period === 'THIS_MONTH' ? 'selected' : ''}>${escapeHtml(t('home.periodThisMonth'))}</option>
                <option value="LAST_MONTH" ${state.period === 'LAST_MONTH' ? 'selected' : ''}>${escapeHtml(t('home.periodLastMonth'))}</option>
                <option value="QUARTER" ${state.period === 'QUARTER' ? 'selected' : ''}>${escapeHtml(t('home.periodQuarter'))}</option>
              </select>
              <a href="/analytics.html" class="orda-link-more">${escapeHtml(t('home.moreLink'))}</a>
            </div>
          </div>

          <div class="orda-analytics-body">
            <div class="orda-chart-box">
              <canvas id="home-expenses-chart"></canvas>
              <div class="orda-chart-center">
                <div class="orda-chart-total">${escapeHtml(formatMoney(state.analytics?.totalExpenses || 0))}</div>
                <div class="orda-chart-sub">${escapeHtml(t('home.expensesSub'))}</div>
              </div>
            </div>
            <div class="orda-legend">${legendHtml}</div>
          </div>
        </div>
      </section>

      <section class="orda-card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div class="orda-card-head">
            <h2 class="orda-card-title">${escapeHtml(t('home.creditTitle'))}</h2>
            <a href="/credits.html" id="home-credit-more" class="orda-link-more">${escapeHtml(t('home.moreLink'))}</a>
          </div>

          <div class="orda-credit-banner">
            <div class="orda-credit-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <div>
              <div style="font-size:14.5px; font-weight:700; color:var(--orda-text);">${escapeHtml(translateDynamic(credit.productName))}</div>
              <div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(credit.productSubtitle))}</div>
            </div>
          </div>
        </div>

        <div>
          <div class="orda-credit-debt-row">
            <div>
              <div style="font-size:12px; color:var(--orda-text-muted); margin-bottom:2px;">${escapeHtml(t('home.debtRemaining'))}</div>
              <div style="font-size:20px; font-weight:700; color:var(--orda-text);">${escapeHtml(formatMoney(credit.remainingDebt))}</div>
            </div>
            <span class="orda-pill ${credit.hasActiveCredit ? 'orda-pill--blue' : 'orda-pill--gold'}">
              ${escapeHtml(credit.hasActiveCredit ? t('home.activeCreditPill') : t('home.noActiveCredit'))}
            </span>
          </div>

          <button type="button" class="orda-btn-soft" id="home-apply-credit-btn">
            ${escapeHtml(t('home.applyCredit'))}
          </button>
        </div>
      </section>
    </div>
  `;

  bindHomeEvents();
  renderDoughnutChart();
}

function renderDoughnutChart() {
  const canvas = document.getElementById('home-expenses-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;

  if (state.chartInstance) {
    state.chartInstance.destroy();
    state.chartInstance = null;
  }

  const cats = state.analytics?.categories || [];
  if (!cats.length) return;

  state.chartInstance = new window.Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: cats.map((c) => translateDynamic(c.name)),
      datasets: [
        {
          data: cats.map((c) => Number(c.amount)),
          backgroundColor: cats.map((c) => c.color),
          borderWidth: 2,
          borderColor: '#FFFFFF',
          hoverOffset: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label}: ${formatMoney(ctx.raw)}`,
          },
        },
      },
    },
  });
}

function bindHomeEvents() {
  document.getElementById('home-toggle-balance')?.addEventListener('click', () => {
    state.balanceHidden = !state.balanceHidden;
    renderPage();
  });

  document.getElementById('home-toggle-card-num')?.addEventListener('click', () => {
    state.cardNumberRevealed = !state.cardNumberRevealed;
    renderPage();
  });

  document.getElementById('home-btn-requisites')?.addEventListener('click', openRequisitesModal);

  document.getElementById('home-btn-freeze')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const card = state.cards[0];
    if (!card) return;
    if (card.status === 'BLOCKED') {
      showGlobalNotice(t('common.blockedByAdmin'));
      return;
    }

    const nextStatus = card.status === 'FROZEN' ? 'ACTIVE' : 'FROZEN';
    btn.disabled = true;
    try {
      const updated = await toggleCardFreeze(card.id, nextStatus);
      state.cards[0] = updated;
      showGlobalNotice(updated.status === 'FROZEN' ? t('home.freezeNoticeOn') : t('home.freezeNoticeOff'));
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('home-analytics-period')?.addEventListener('change', async (e) => {
    state.period = e.target.value;
    try {
      state.analytics = await getExpenseAnalytics(state.period);
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message);
    }
  });

  document.getElementById('home-apply-credit-btn')?.addEventListener('click', () => {
    window.location.href = '/credits.html';
  });
}

function openRequisitesModal() {
  const card = state.cards[0];
  if (!card) return;
  const modal = document.getElementById('home-modal-backdrop');
  const box = document.getElementById('home-modal-content');
  if (!modal || !box) return;

  box.innerHTML = `
    <div class="orda-modal-head">
      <h3 class="orda-modal-title">${escapeHtml(t('home.modalRequisitesTitle'))}</h3>
      <button type="button" class="orda-icon-btn" id="home-modal-close" style="width:34px; height:34px;">✕</button>
    </div>
    <div class="orda-receipt-details" style="margin-top:0;">
      <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqAcc'))}</span><span>${escapeHtml(card.accountNumber)}</span></div>
      <div class="orda-receipt-line"><span>IBAN (KZ)</span><span>${escapeHtml(card.iban)}</span></div>
      <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqBik'))}</span><span>${escapeHtml(card.bik)}</span></div>
      <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqCard'))}</span><span>${escapeHtml(card.fullNumber)}</span></div>
      <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqOwner'))}</span><span>${escapeHtml(card.holderName)}</span></div>
    </div>
    <button type="button" class="orda-btn-primary" id="home-copy-req-btn">${escapeHtml(t('home.copyBtn'))}</button>
  `;

  modal.classList.add('is-open');
  document.getElementById('home-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('home-copy-req-btn')?.addEventListener('click', async () => {
    const text = `${card.accountNumber}\nIBAN: ${card.iban}\nBIC: ${card.bik}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard restrictions
    }
    showGlobalNotice(t('home.copiedMsg'));
    closeModal();
  });
}

function closeModal() {
  document.getElementById('home-modal-backdrop')?.classList.remove('is-open');
}

document.getElementById('home-modal-backdrop')?.addEventListener('click', (e) => {
  if (e.target.id === 'home-modal-backdrop') closeModal();
});

init();
