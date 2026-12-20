import { chartPalette } from './theme.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import {
  getCurrentUser,
  getAccounts,
  getInvestState,
  tickMarketQuotes,
  tradeStock,
  exchangeCurrency,
  depositInvestAccount,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml, getStockLogoSvg } from './utils.js';

const rootEl = document.getElementById('invest-content-root');
const modalBackdrop = document.getElementById('invest-modal-backdrop');
const modalContent = document.getElementById('invest-modal-content');

const state = {
  user: null,
  bankAccounts: [],
  invest: null,
  tab: 'stocks', // 'stocks' | 'exchange' | 'history' | 'account'
  liveActive: true,
  qtyBySymbol: {},
  fxFrom: 'KZT',
  fxTo: 'USD',
  fxAmount: '100000',
  historyFilter: 'ALL',
  depSource: 'bank', // пополнение только с банковского счёта: деньги списываются на сервере
  depBankAccountId: '',
  depCurrency: 'USD',
  depAmount: '250',
  loading: true,
  submitting: false,
  error: '',
  fxChart: null,
  modalChart: null,
  openModalSymbol: null,
  liveTimer: null,
};

function tabToNavId(tab) {
  if (tab === 'exchange') return 'exchange';
  if (tab === 'history') return 'investHistory';
  if (tab === 'account') return 'investAccount';
  return 'stocks';
}

function currencySymbol(cur) {
  return cur === 'USD' ? '$' : cur === 'EUR' ? '€' : '₸';
}

function calcConversion(amount, fromCur, toCur, rates) {
  const val = Number(String(amount).replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0 || fromCur === toCur) return 0;
  const toKzt = (c, v) => (c === 'KZT' ? v : c === 'USD' ? v * rates.USD_KZT : v * rates.EUR_KZT);
  const fromKzt = (c, k) => (c === 'KZT' ? k : c === 'USD' ? k / rates.USD_KZT : k / rates.EUR_KZT);
  return Number(fromKzt(toCur, toKzt(fromCur, val)).toFixed(2));
}

function calcPairRate(fromCur, toCur, rates) {
  if (fromCur === toCur) return 1;
  const toKzt = (c) => (c === 'KZT' ? 1 : c === 'USD' ? rates.USD_KZT : rates.EUR_KZT);
  return toKzt(fromCur) / toKzt(toCur);
}

function computePortfolioMetrics() {
  const inv = state.invest;
  if (!inv) return { marketValue: 0, investedCost: 0, pnl: 0, pnlPct: 0, totalCapitalKzt: 0 };

  let marketValue = 0;
  let investedCost = 0;
  for (const h of inv.holdings || []) {
    const stock = inv.stocks.find((s) => s.symbol === h.symbol);
    const curPrice = stock ? Number(stock.price) : Number(h.avgBuyPrice);
    marketValue += curPrice * h.quantity;
    investedCost += Number(h.avgBuyPrice) * h.quantity;
  }
  const pnl = marketValue - investedCost;
  const pnlPct = investedCost > 0 ? (pnl / investedCost) * 100 : 0;

  const cashKzt =
    Number(inv.balances.KZT || 0) +
    Number(inv.balances.USD || 0) * Number(inv.rates.USD_KZT) +
    Number(inv.balances.EUR || 0) * Number(inv.rates.EUR_KZT);
  const totalCapitalKzt = cashKzt + marketValue * Number(inv.rates.USD_KZT);

  return { marketValue, investedCost, pnl, pnlPct, totalCapitalKzt };
}

function buildSparklineSvg(history, isUp) {
  const pts = history && history.length >= 2 ? history : [10, 10];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 104;
  const h = 30;
  const pad = 3;
  const coords = pts
    .map((val, idx) => {
      const x = ((idx / (pts.length - 1)) * (w - pad * 2) + pad).toFixed(1);
      const y = (h - pad - ((val - min) / span) * (h - pad * 2)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
  const stroke = isUp ? '#16A34A' : '#DC2626';
  return `
    <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true">
      <polyline points="${coords}" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function openStockChartModal(symbol) {
  const stock = state.invest?.stocks.find((s) => s.symbol === symbol);
  if (!stock || !modalBackdrop || !modalContent) return;

  const isUp = Number(stock.change) >= 0;
  const holding = state.invest.holdings.find((h) => h.symbol === symbol);

  state.openModalSymbol = symbol;

  modalContent.innerHTML = `
    <div class="orda-modal-head">
      <div style="display:flex; align-items:center; gap:12px;">
        ${getStockLogoSvg(stock.symbol, 42)}
        <div>
          <h3 class="orda-modal-title">${escapeHtml(stock.symbol)} · ${escapeHtml(stock.name)}</h3>
          <div style="font-size:12.5px; color:var(--orda-text-muted); margin-top:2px;">${escapeHtml(t('invest.chartModalTitle'))}</div>
        </div>
      </div>
      <button type="button" class="orda-icon-btn" id="inv-modal-close" style="width:34px; height:34px;">✕</button>
    </div>

    <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px; flex-wrap:wrap;">
      <div>
        <div class="tabular" id="inv-modal-price" style="font-size:28px; font-weight:700; color:var(--orda-text);">${escapeHtml(formatMoney(stock.price, '$'))}</div>
        <span id="inv-modal-chg" class="orda-pill ${isUp ? 'orda-pill--success' : 'orda-pill--error'}" style="margin-top:4px;">
          ${isUp ? '+' : ''}${stock.change.toFixed(2)} (${isUp ? '+' : ''}${stock.changePct.toFixed(2)}%)
        </span>
      </div>
      <div style="text-align:right; font-size:13px; color:var(--orda-text-secondary);">
        <div>${escapeHtml(t('invest.inPortfolio', { qty: holding ? holding.quantity : 0 }))}</div>
        <div id="inv-modal-fx">1 USD = ${escapeHtml(state.invest.rates.USD_KZT.toFixed(2))} ₸</div>
      </div>
    </div>

    <div style="height:220px; position:relative; margin-bottom:18px;">
      <canvas id="invest-modal-chart"></canvas>
    </div>

    <div style="display:flex; gap:10px;">
      <button type="button" class="orda-btn-primary" id="inv-modal-buy1" style="flex:1; height:44px;">
        ${escapeHtml(t('invest.buyBtn'))} 1 ${escapeHtml(stock.symbol)} (${escapeHtml(formatMoney(stock.price, '$'))})
      </button>
      <button type="button" class="orda-btn-secondary" id="inv-modal-close-btn" style="height:44px;">${escapeHtml(t('common.close'))}</button>
    </div>
  `;

  modalBackdrop.classList.add('is-open');

  const closeModal = () => {
    state.openModalSymbol = null;
    if (state.modalChart) {
      state.modalChart.destroy();
      state.modalChart = null;
    }
    modalBackdrop.classList.remove('is-open');
  };

  document.getElementById('inv-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('inv-modal-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('inv-modal-buy1')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try {
      state.invest = await tradeStock({ symbol: stock.symbol, side: 'BUY', quantity: 1 });
      refreshNotificationsBadge();
      showGlobalNotice(t('invest.noticeTrade', { symbol: stock.symbol, qty: 1 }));
      closeModal();
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message);
      e.currentTarget.disabled = false;
    }
  });

  const canvas = document.getElementById('invest-modal-chart');
  if (canvas && typeof window.Chart !== 'undefined') {
    if (state.modalChart) state.modalChart.destroy();
    const hist = stock.history || [stock.price];
    state.modalChart = new window.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: hist.map((_, i) => `T-${hist.length - 1 - i}`),
        datasets: [
          {
            label: stock.symbol,
            data: hist,
            borderColor: isUp ? chartPalette()[2] : chartPalette()[0],
            backgroundColor: isUp ? 'rgba(22, 163, 74, 0.12)' : 'rgba(35, 71, 214, 0.12)',
            fill: true,
            tension: 0.32,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { ticks: { callback: (v) => `$${Number(v).toFixed(2)}` } },
        },
      },
    });
  }
}

modalBackdrop?.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) {
    state.openModalSymbol = null;
    if (state.modalChart) {
      state.modalChart.destroy();
      state.modalChart = null;
    }
    modalBackdrop.classList.remove('is-open');
  }
});

function formatSyncTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

function renderFxChart() {
  const canvas = document.getElementById('invest-fx-chart');
  if (!canvas || typeof window.Chart === 'undefined' || !state.invest) return;
  if (state.fxChart) {
    state.fxChart.destroy();
    state.fxChart = null;
  }

  const r = state.invest.rates;
  const usd = Number(r.USD_KZT);
  const eur = Number(r.EUR_KZT);
  const hasRealHist = Array.isArray(r.historyLabels) && r.historyLabels.length >= 2 && Array.isArray(r.usdHistory) && Array.isArray(r.eurHistory);
  const labels = hasRealHist ? [...r.historyLabels] : ['-6d', '-5d', '-4d', '-3d', '-2d', '-1d', 'Now'];
  const usdSeries = hasRealHist
    ? r.usdHistory.map((v, i, arr) => (i === arr.length - 1 ? usd : Number(v)))
    : [usd - 3.2, usd - 2.1, usd - 2.8, usd - 1.4, usd - 0.9, usd - r.USD_DELTA, usd].map((v) => Number(v.toFixed(2)));
  const eurSeries = hasRealHist
    ? r.eurHistory.map((v, i, arr) => (i === arr.length - 1 ? eur : Number(v)))
    : [eur - 4.1, eur - 2.6, eur - 3.0, eur - 1.1, eur + 0.5, eur - r.EUR_DELTA, eur].map((v) => Number(v.toFixed(2)));

  state.fxChart = new window.Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'USD / KZT',
          data: usdSeries,
          borderColor: chartPalette()[0],
          backgroundColor: 'rgba(35, 71, 214, 0.10)',
          fill: true,
          tension: 0.35,
        },
        {
          label: 'EUR / KZT',
          data: eurSeries,
          borderColor: '#E8B04A',
          backgroundColor: 'rgba(232, 176, 74, 0.08)',
          fill: false,
          tension: 0.35,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: {
        y: { ticks: { callback: (v) => `${Number(v).toFixed(0)} ₸` } },
      },
    },
  });
}

function renderStocksTab() {
  const inv = state.invest;
  const { marketValue, investedCost, pnl, pnlPct } = computePortfolioMetrics();
  const isPnlPos = pnl >= 0;

  return `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('invest.stocksTitle'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('invest.stocksSub'))}</p>
        </div>
      </div>

      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
        <span class="orda-pill ${state.liveActive ? 'orda-pill--success' : 'orda-pill--pending'}">
          ${escapeHtml(state.liveActive ? t('invest.liveActivePill') : t('invest.livePausedPill'))}
        </span>
        <button type="button" class="orda-btn-secondary" id="inv-toggle-live">
          ${escapeHtml(state.liveActive ? t('invest.pauseLive') : t('invest.resumeLive'))}
        </button>
        <button type="button" class="orda-btn-secondary" id="inv-refresh-now">
          ${escapeHtml(t('invest.refreshNow'))}
        </button>
      </div>
    </div>

    ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

    <!-- 3 KPI карточки как на референсе -->
    <div class="orda-grid-3" style="margin-bottom:22px;">
      <section class="orda-card" style="background:var(--orda-banner-grad); color:#fff; border:none;">
        <div style="font-size:13px; color:rgba(255,255,255,0.78);">${escapeHtml(t('invest.kpiAvailUsd'))}</div>
        <div class="tabular" id="inv-kpi-usd" style="font-size:30px; font-weight:700; margin:8px 0 6px;">${escapeHtml(formatMoney(inv.balances.USD, '$'))}</div>
        <div style="font-size:12.5px; color:rgba(255,255,255,0.74);">${escapeHtml(t('invest.kpiAvailUsdSub'))}</div>
      </section>

      <section class="orda-card">
        <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('invest.kpiHoldingsVal'))}</div>
        <div class="tabular" id="inv-kpi-market" style="font-size:30px; font-weight:700; margin:8px 0 6px; color:var(--orda-text);">${escapeHtml(formatMoney(marketValue, '$'))}</div>
        <div style="font-size:12.5px; color:var(--orda-text-muted);">${escapeHtml(t('invest.kpiHoldingsSub', { count: inv.holdings.length }))}</div>
      </section>

      <section class="orda-card">
        <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('invest.kpiPnl'))}</div>
        <div class="tabular" id="inv-kpi-pnl" style="font-size:30px; font-weight:700; margin:8px 0 6px; color:${isPnlPos ? 'var(--orda-success)' : 'var(--orda-danger)'};">
          ${isPnlPos ? '+' : ''}${escapeHtml(formatMoney(pnl, '$'))} (${isPnlPos ? '+' : ''}${pnlPct.toFixed(2)}%)
        </div>
        <div id="inv-kpi-pnl-sub" style="font-size:12.5px; color:var(--orda-text-muted);">${escapeHtml(t('invest.kpiPnlSub', { invested: formatMoney(investedCost, '$') }))}</div>
      </section>
    </div>

    <!-- Таблица котировок акций -->
    <section class="orda-card" style="margin-bottom:22px;">
      <div class="orda-card-head">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:2px;">${escapeHtml(t('invest.quotesHeader'))}</h2>
          <div style="font-size:12.5px; color:var(--orda-text-muted);" id="inv-sync-meta">${escapeHtml(t('invest.quotesTickerMeta'))}${inv.rates?.lastSyncedAt ? ` · ${escapeHtml(formatSyncTime(inv.rates.lastSyncedAt))}` : ''} · ${escapeHtml(t('invest.openChartHint'))}</div>
        </div>
      </div>

      <div class="orda-table-wrap">
        <table class="orda-table">
          <thead>
            <tr>
              <th>${escapeHtml(t('invest.colCompany'))}</th>
              <th>${escapeHtml(t('invest.colSpark'))}</th>
              <th>${escapeHtml(t('invest.colPrice'))}</th>
              <th>${escapeHtml(t('invest.colChange'))}</th>
              <th>${escapeHtml(t('invest.colTrade'))}</th>
            </tr>
          </thead>
          <tbody>
            ${inv.stocks
              .map((st) => {
                const isUp = Number(st.change) >= 0;
                const held = inv.holdings.find((h) => h.symbol === st.symbol);
                const qty = Number(state.qtyBySymbol[st.symbol] ?? 1);
                const estTotal = (qty > 0 ? qty : 0) * st.price;
                return `
                  <tr>
                    <td>
                      <div style="display:flex; align-items:center; gap:12px;">
                        ${getStockLogoSvg(st.symbol, 42)}
                        <div>
                          <div style="font-weight:700; color:var(--orda-text);">${escapeHtml(st.symbol)} · ${escapeHtml(st.name)}</div>
                          <div style="font-size:12px; color:var(--orda-text-muted);">${escapeHtml(t('invest.inPortfolio', { qty: held ? held.quantity : 0 }))}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <button type="button" data-open-chart="${escapeHtml(st.symbol)}" title="${escapeHtml(t('invest.openChartHint'))}" style="padding:4px; border-radius:8px;">
                        <span id="spark-${escapeHtml(st.symbol)}">${buildSparklineSvg(st.history, isUp)}</span>
                      </button>
                    </td>
                    <td class="tabular" id="price-${escapeHtml(st.symbol)}" style="font-weight:700; font-size:15px;">
                      ${escapeHtml(formatMoney(st.price, '$'))}
                    </td>
                    <td>
                      <span id="chg-${escapeHtml(st.symbol)}" class="orda-pill ${isUp ? 'orda-pill--success' : 'orda-pill--error'} tabular">
                        ${isUp ? '+' : ''}${st.change.toFixed(2)} (${isUp ? '+' : ''}${st.changePct.toFixed(2)}%)
                      </span>
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <input type="number" min="1" step="1" class="orda-input tabular" data-stock-qty="${escapeHtml(st.symbol)}" value="${escapeHtml(state.qtyBySymbol[st.symbol] ?? '1')}" style="width:74px; height:38px; padding:0 10px;" />
                        <span id="sum-${escapeHtml(st.symbol)}" class="tabular" style="font-size:12px; color:var(--orda-text-secondary); min-width:92px;">
                          ${escapeHtml(t('invest.sumPrefix'))} ${escapeHtml(formatMoney(estTotal, '$'))}
                        </span>
                        <button type="button" class="orda-btn-primary" data-trade-buy="${escapeHtml(st.symbol)}" style="width:auto; height:38px; padding:0 14px; font-size:13px; border-radius:10px;">
                          ${escapeHtml(t('invest.buyBtn'))}
                        </button>
                        <button type="button" class="orda-btn-secondary" data-trade-sell="${escapeHtml(st.symbol)}" ${!held || held.quantity <= 0 ? 'disabled' : ''} style="height:38px; padding:0 14px; font-size:13px;">
                          ${escapeHtml(t('invest.sellBtn'))}
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    <!-- Мой портфель -->
    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('invest.portfolioTitle'))}</h2>
        <span class="orda-pill orda-pill--blue">${inv.holdings.length}</span>
      </div>
      ${
        inv.holdings.length === 0
          ? `<div class="orda-empty-state"><p>${escapeHtml(t('invest.emptyPortfolio'))}</p></div>`
          : `<div class="orda-table-wrap">
              <table class="orda-table">
                <thead>
                  <tr>
                    <th>${escapeHtml(t('invest.colCompany'))}</th>
                    <th>${escapeHtml(t('invest.colQty'))}</th>
                    <th>${escapeHtml(t('invest.colAvgPrice'))}</th>
                    <th>${escapeHtml(t('invest.colCurrPrice'))}</th>
                    <th>${escapeHtml(t('invest.colValue'))}</th>
                    <th>${escapeHtml(t('invest.colResultUsd'))}</th>
                    <th>${escapeHtml(t('invest.colResultPct'))}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${inv.holdings
                    .map((h) => {
                      const st = inv.stocks.find((s) => s.symbol === h.symbol);
                      const curP = st ? st.price : h.avgBuyPrice;
                      const val = curP * h.quantity;
                      const diffUsd = val - h.avgBuyPrice * h.quantity;
                      const diffPct = h.avgBuyPrice > 0 ? ((curP - h.avgBuyPrice) / h.avgBuyPrice) * 100 : 0;
                      const isPos = diffUsd >= 0;
                      return `
                        <tr>
                          <td>
                            <div style="display:flex; align-items:center; gap:10px;">
                              ${getStockLogoSvg(h.symbol, 28)}
                              <div><strong>${escapeHtml(h.symbol)}</strong> · ${escapeHtml(h.name)}</div>
                            </div>
                          </td>
                          <td class="tabular">${h.quantity}</td>
                          <td class="tabular">${escapeHtml(formatMoney(h.avgBuyPrice, '$'))}</td>
                          <td class="tabular" id="port-price-${escapeHtml(h.symbol)}">${escapeHtml(formatMoney(curP, '$'))}</td>
                          <td class="tabular" id="port-val-${escapeHtml(h.symbol)}"><strong>${escapeHtml(formatMoney(val, '$'))}</strong></td>
                          <td class="tabular" id="port-pnl-${escapeHtml(h.symbol)}" style="font-weight:700; color:${isPos ? 'var(--orda-success)' : 'var(--orda-danger)'};">
                            ${isPos ? '+' : ''}${escapeHtml(formatMoney(diffUsd, '$'))}
                          </td>
                          <td>
                            <span id="port-pct-${escapeHtml(h.symbol)}" class="orda-pill ${isPos ? 'orda-pill--success' : 'orda-pill--error'} tabular">
                              ${isPos ? '+' : ''}${diffPct.toFixed(2)}%
                            </span>
                          </td>
                          <td style="text-align:right;">
                            <button type="button" class="orda-btn-secondary" data-quick-sell1="${escapeHtml(h.symbol)}" style="height:34px; padding:0 12px; font-size:12.5px;">
                              ${escapeHtml(t('invest.quickSellBtn'))}
                            </button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;
}

function renderExchangeTab() {
  const inv = state.invest;
  const r = inv.rates;
  const usdUp = r.USD_DELTA >= 0;
  const eurUp = r.EUR_DELTA >= 0;
  const previewOut = calcConversion(state.fxAmount, state.fxFrom, state.fxTo, r);
  const pairRate = calcPairRate(state.fxFrom, state.fxTo, r);

  const rubVal = Number(r.RUB_KZT || 5.58);
  const rubDelta = Number(r.RUB_DELTA || 0);
  const rubUp = rubDelta >= 0;

  return `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('invest.exchangeTitle'))}</h1>
          <p class="orda-page-subtitle" id="fx-sync-subtitle">${escapeHtml(t('invest.exchangeSub'))}${inv.rates?.sourceLabel ? ` · ${escapeHtml(translateDynamic(inv.rates.sourceLabel))}` : ''}${inv.rates?.lastSyncedAt ? ` (${escapeHtml(formatSyncTime(inv.rates.lastSyncedAt))})` : ''}</p>
        </div>
      </div>
      <button type="button" class="orda-btn-secondary" id="inv-refresh-now">${escapeHtml(t('invest.refreshNow'))}</button>
    </div>

    ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

    <div class="orda-grid-3" style="margin-bottom:22px;">
      <section class="orda-card">
        <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('invest.rateUsdLabel'))}</div>
        <div class="tabular" id="fx-usd-rate" style="font-size:26px; font-weight:700; margin:8px 0 6px;">1 USD = ${r.USD_KZT.toFixed(2)} KZT</div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <span id="fx-usd-delta" class="orda-pill ${usdUp ? 'orda-pill--success' : 'orda-pill--error'} tabular">
            ${usdUp ? '+' : ''}${r.USD_DELTA.toFixed(2)} KZT (${escapeHtml(t('invest.perTick'))})
          </span>
          <span id="fx-usd-nbk" class="tabular" style="font-size:11.5px; color:var(--orda-text-muted);">${r.nbkRates?.USD_KZT ? `${t('ui.nbk')}: ${Number(r.nbkRates.USD_KZT).toFixed(2)} ₸` : ''}</span>
        </div>
      </section>

      <section class="orda-card">
        <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('invest.rateEurLabel'))}</div>
        <div class="tabular" id="fx-eur-rate" style="font-size:26px; font-weight:700; margin:8px 0 6px;">1 EUR = ${r.EUR_KZT.toFixed(2)} KZT</div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <span id="fx-eur-delta" class="orda-pill ${eurUp ? 'orda-pill--success' : 'orda-pill--error'} tabular">
            ${eurUp ? '+' : ''}${r.EUR_DELTA.toFixed(2)} KZT (${escapeHtml(t('invest.perTick'))})
          </span>
          <span id="fx-eur-nbk" class="tabular" style="font-size:11.5px; color:var(--orda-text-muted);">${r.nbkRates?.EUR_KZT ? `${t('ui.nbk')}: ${Number(r.nbkRates.EUR_KZT).toFixed(2)} ₸` : ''}</span>
        </div>
      </section>

      <section class="orda-card">
        <div style="font-size:13px; color:var(--orda-text-secondary);">${escapeHtml(t('invest.rateRubLabel'))}</div>
        <div class="tabular" id="fx-rub-rate" style="font-size:26px; font-weight:700; margin:8px 0 6px;">1 RUB = ${rubVal.toFixed(2)} KZT</div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <span id="fx-rub-delta" class="orda-pill ${rubUp ? 'orda-pill--success' : 'orda-pill--error'} tabular">
            ${rubUp ? '+' : ''}${rubDelta.toFixed(2)} KZT (${escapeHtml(t('invest.perTick'))})
          </span>
          <span id="fx-rub-nbk" class="tabular" style="font-size:11.5px; color:var(--orda-text-muted);">${r.nbkRates?.RUB_KZT ? `${t('ui.nbk')}: ${Number(r.nbkRates.RUB_KZT).toFixed(2)} ₸` : ''}</span>
        </div>
      </section>
    </div>

    <div class="orda-grid-2">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('invest.convertTitle'))}</h2>

        <form id="fx-exchange-form" novalidate>
          <div style="display:grid; grid-template-columns:1fr auto 1fr; gap:12px; align-items:end; margin-bottom:16px;">
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="fx-from-sel">${escapeHtml(t('invest.fromCurLabel'))}</label>
              <select class="orda-select" id="fx-from-sel">
                <option value="KZT" ${state.fxFrom === 'KZT' ? 'selected' : ''}>KZT — ${escapeHtml(formatMoney(inv.balances.KZT, '₸'))}</option>
                <option value="USD" ${state.fxFrom === 'USD' ? 'selected' : ''}>USD — ${escapeHtml(formatMoney(inv.balances.USD, '$'))}</option>
                <option value="EUR" ${state.fxFrom === 'EUR' ? 'selected' : ''}>EUR — ${escapeHtml(formatMoney(inv.balances.EUR, '€'))}</option>
              </select>
            </div>

            <button type="button" class="orda-btn-secondary" id="fx-swap-btn" title="${escapeHtml(t('invest.swapBtn'))}" style="height:48px; padding:0 14px;">⇄</button>

            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="fx-to-sel">${escapeHtml(t('invest.toCurLabel'))}</label>
              <select class="orda-select" id="fx-to-sel">
                <option value="USD" ${state.fxTo === 'USD' ? 'selected' : ''}>USD — ${escapeHtml(formatMoney(inv.balances.USD, '$'))}</option>
                <option value="EUR" ${state.fxTo === 'EUR' ? 'selected' : ''}>EUR — ${escapeHtml(formatMoney(inv.balances.EUR, '€'))}</option>
                <option value="KZT" ${state.fxTo === 'KZT' ? 'selected' : ''}>KZT — ${escapeHtml(formatMoney(inv.balances.KZT, '₸'))}</option>
              </select>
            </div>
          </div>

          <div class="orda-field">
            <label class="orda-label" for="fx-amount-input">
              <span>${escapeHtml(t('invest.amountDebitLabel'))} (${escapeHtml(state.fxFrom)})</span>
              <span class="orda-label-hint" id="fx-preview-out">${escapeHtml(t('invest.amountCreditPreview', { amount: `${previewOut.toFixed(2)} ${state.fxTo}` }))}</span>
            </label>
            <input type="number" step="0.01" min="1" class="orda-input tabular" id="fx-amount-input" value="${escapeHtml(state.fxAmount)}" />
            <div class="orda-amount-chips">
              ${(state.fxFrom === 'KZT' ? [25000, 100000, 250000] : [50, 100, 500])
                .map((p) => `<button type="button" class="orda-chip" data-fx-preset="${p}">${p.toLocaleString('ru-RU')} ${currencySymbol(state.fxFrom)}</button>`)
                .join('')}
            </div>
          </div>

          <div style="font-size:12.5px; color:var(--orda-text-muted); margin-bottom:16px;" id="fx-avail-hint">
            ${escapeHtml(t('invest.availableHint', {
              avail: `${Number(inv.balances[state.fxFrom]).toFixed(2)} ${state.fxFrom}`,
              from: state.fxFrom,
              rate: pairRate.toFixed(4),
              to: state.fxTo,
            }))}
          </div>

          <button type="submit" class="orda-btn-primary" id="fx-submit-btn" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(t('invest.exchangeBtn'))}
          </button>
        </form>
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('invest.fxChartTitle'))}</h2>
          <span class="orda-pill orda-pill--gold" id="fx-eur-usd-pill">1 EUR = ${r.EUR_USD.toFixed(4)} USD</span>
        </div>
        <div style="height:260px; position:relative;">
          <canvas id="invest-fx-chart"></canvas>
        </div>
      </section>
    </div>
  `;
}

function renderHistoryTab() {
  const txs = state.invest.investTransactions || [];
  const filtered = state.historyFilter === 'ALL' ? txs : txs.filter((tx) => tx.type === state.historyFilter);

  return `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('invest.historyTitle'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('invest.historySub'))}</p>
        </div>
      </div>

      <div style="min-width:210px;">
        <select class="orda-select" id="inv-hist-filter" style="height:42px;">
          <option value="ALL" ${state.historyFilter === 'ALL' ? 'selected' : ''}>${escapeHtml(t('invest.typeAll'))}</option>
          <option value="BUY" ${state.historyFilter === 'BUY' ? 'selected' : ''}>${escapeHtml(t('invest.typeBuy'))}</option>
          <option value="SELL" ${state.historyFilter === 'SELL' ? 'selected' : ''}>${escapeHtml(t('invest.typeSell'))}</option>
          <option value="EXCHANGE" ${state.historyFilter === 'EXCHANGE' ? 'selected' : ''}>${escapeHtml(t('invest.typeExchange'))}</option>
          <option value="DEPOSIT" ${state.historyFilter === 'DEPOSIT' ? 'selected' : ''}>${escapeHtml(t('invest.typeDeposit'))}</option>
        </select>
      </div>
    </div>

    <section class="orda-card">
      ${
        filtered.length === 0
          ? `<div class="orda-empty-state"><p>${escapeHtml(t('invest.emptyHistoryInvest'))}</p></div>`
          : `<div class="orda-table-wrap">
              <table class="orda-table">
                <thead>
                  <tr>
                    <th>${escapeHtml(t('common.date'))}</th>
                    <th>${escapeHtml(t('invest.colType'))}</th>
                    <th>${escapeHtml(t('invest.colDetails'))}</th>
                    <th style="text-align:right;">${escapeHtml(t('common.sum'))}</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((tx) => {
                      const amt = Number(tx.amount);
                      const isPos = amt >= 0;
                      const pillCls =
                        tx.type === 'BUY'
                          ? 'orda-pill--blue'
                          : tx.type === 'SELL'
                          ? 'orda-pill--success'
                          : tx.type === 'EXCHANGE'
                          ? 'orda-pill--gold'
                          : 'orda-pill--success';
                      return `
                        <tr>
                          <td style="color:var(--orda-text-secondary); white-space:nowrap;">${escapeHtml(formatDateTime(tx.createdAt))}</td>
                          <td><span class="orda-pill ${pillCls}">${escapeHtml(translateDynamic(tx.title))}</span></td>
                          <td><strong>${escapeHtml(translateDynamic(tx.subtitle))}</strong></td>
                          <td class="tabular" style="text-align:right; font-weight:700; color:${isPos ? 'var(--orda-success)' : 'var(--orda-text)'};">
                            ${escapeHtml(formatMoney(amt, tx.currency === 'KZT' ? '₸' : tx.currency, isPos))}
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;
}

function renderAccountTab() {
  const inv = state.invest;
  const { totalCapitalKzt } = computePortfolioMetrics();
  const kztPreview =
    state.depCurrency === 'KZT'
      ? Number(state.depAmount) || 0
      : state.depCurrency === 'USD'
      ? (Number(state.depAmount) || 0) * inv.rates.USD_KZT
      : (Number(state.depAmount) || 0) * inv.rates.EUR_KZT;

  return `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('invest.accountTitle'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('invest.accountSub'))}</p>
        </div>
      </div>
    </div>

    ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

    <section class="orda-promo-banner" style="margin-bottom:22px;">
      <div style="font-size:13px; color:rgba(255,255,255,0.78);">${escapeHtml(t('invest.capitalKzt'))}</div>
      <div class="tabular" id="inv-capital-kzt" style="font-size:36px; font-weight:700; margin:6px 0 8px;">${escapeHtml(formatMoney(totalCapitalKzt, '₸'))}</div>
      <div style="font-size:13.5px; color:rgba(255,255,255,0.82);">${escapeHtml(t('invest.capitalSub'))}</div>
    </section>

    <div class="orda-grid-2">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('invest.curBalancesTitle'))}</h2>
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${['KZT', 'USD', 'EUR']
            .map((cur) => {
              const val = inv.balances[cur] || '0.00';
              return `
                <div class="orda-account-item" style="display:flex; align-items:center; justify-content:space-between;">
                  <div style="display:flex; align-items:center; gap:12px;">
                    <div style="width:42px; height:42px; border-radius:12px; background:var(--orda-blue-soft); color:var(--orda-blue); display:flex; align-items:center; justify-content:center; font-weight:700;">
                      ${cur}
                    </div>
                    <strong>${cur}</strong>
                  </div>
                  <div class="tabular" style="font-size:18px; font-weight:700;">${escapeHtml(formatMoney(val, currencySymbol(cur)))}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('invest.topupInvestTitle'))}</h2>
        <form id="inv-dep-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="inv-dep-source">${escapeHtml(t('invest.fundingSourceLabel'))}</label>
            <select class="orda-select" id="inv-dep-source">
              <option value="bank" ${state.depSource === 'bank' ? 'selected' : ''}>${escapeHtml(t('invest.fundingBank'))}</option>
            </select>
          </div>

          ${
            state.depSource === 'bank'
              ? `
            <div class="orda-field">
              <label class="orda-label" for="inv-dep-bank-acc">${escapeHtml(t('transfers.fromAccount'))}</label>
              <select class="orda-select" id="inv-dep-bank-acc">
                ${state.bankAccounts
                  .map(
                    (a) =>
                      `<option value="${a.id}" ${String(a.id) === String(state.depBankAccountId) ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${escapeHtml(formatMoney(a.balance))}</option>`
                  )
                  .join('')}
              </select>
            </div>
          `
              : ''
          }

          <div class="orda-grid-2" style="gap:12px;">
            <div class="orda-field">
              <label class="orda-label" for="inv-dep-cur">${escapeHtml(t('invest.curLabel'))}</label>
              <select class="orda-select" id="inv-dep-cur">
                <option value="USD" ${state.depCurrency === 'USD' ? 'selected' : ''}>USD ($)</option>
                <option value="EUR" ${state.depCurrency === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                <option value="KZT" ${state.depCurrency === 'KZT' ? 'selected' : ''}>KZT (₸)</option>
              </select>
            </div>

            <div class="orda-field">
              <label class="orda-label" for="inv-dep-amt">${escapeHtml(t('common.sum'))}</label>
              <input type="number" step="0.01" min="1" class="orda-input tabular" id="inv-dep-amt" value="${escapeHtml(state.depAmount)}" />
            </div>
          </div>

          ${
            state.depSource === 'bank'
              ? `<div class="orda-gold-callout" style="margin-bottom:16px;" id="inv-dep-kzt-preview">${escapeHtml(
                  t('invest.debitPreviewBank', { kzt: formatMoney(kztPreview) })
                )}</div>`
              : ''
          }

          <button type="submit" class="orda-btn-primary" id="inv-dep-submit" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(t('invest.topupBtn'))}
          </button>
        </form>
      </section>
    </div>
  `;
}

function renderPage() {
  if (!state.invest) return;
  document.title = t('invest.pageTitle');
  renderShell({
    mode: 'invest',
    activeNavId: tabToNavId(state.tab),
    user: state.user || { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
    onInvestTabSelect: (nextTab) => {
      state.tab = nextTab;
      state.error = '';
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextTab);
      window.history.replaceState({}, '', url);
      renderPage();
    },
  });

  if (state.tab === 'exchange') {
    rootEl.innerHTML = renderExchangeTab();
    renderFxChart();
  } else if (state.tab === 'history') {
    rootEl.innerHTML = renderHistoryTab();
  } else if (state.tab === 'account') {
    rootEl.innerHTML = renderAccountTab();
  } else {
    rootEl.innerHTML = renderStocksTab();
  }

  bindEvents();
}

function updateLiveQuotesDom() {
  if (!state.invest) return;
  const inv = state.invest;
  const { marketValue, investedCost, pnl, pnlPct, totalCapitalKzt } = computePortfolioMetrics();
  const isPnlPos = pnl >= 0;

  const usdKpi = document.getElementById('inv-kpi-usd');
  const mktKpi = document.getElementById('inv-kpi-market');
  const pnlKpi = document.getElementById('inv-kpi-pnl');
  const pnlSub = document.getElementById('inv-kpi-pnl-sub');
  if (usdKpi) usdKpi.textContent = formatMoney(inv.balances.USD, '$');
  if (mktKpi) mktKpi.textContent = formatMoney(marketValue, '$');
  if (pnlKpi) {
    pnlKpi.style.color = isPnlPos ? 'var(--orda-success)' : 'var(--orda-danger)';
    pnlKpi.textContent = `${isPnlPos ? '+' : ''}${formatMoney(pnl, '$')} (${isPnlPos ? '+' : ''}${pnlPct.toFixed(2)}%)`;
  }
  if (pnlSub) {
    pnlSub.textContent = t('invest.kpiPnlSub', { invested: formatMoney(investedCost, '$') });
  }

  for (const st of inv.stocks) {
    const isUp = Number(st.change) >= 0;
    const pEl = document.getElementById(`price-${st.symbol}`);
    const cEl = document.getElementById(`chg-${st.symbol}`);
    const spEl = document.getElementById(`spark-${st.symbol}`);
    const sEl = document.getElementById(`sum-${st.symbol}`);
    const qty = Number(state.qtyBySymbol[st.symbol] ?? 1);

    if (pEl) pEl.textContent = formatMoney(st.price, '$');
    if (cEl) {
      cEl.className = `orda-pill ${isUp ? 'orda-pill--success' : 'orda-pill--error'} tabular`;
      cEl.textContent = `${isUp ? '+' : ''}${st.change.toFixed(2)} (${isUp ? '+' : ''}${st.changePct.toFixed(2)}%)`;
    }
    if (spEl) spEl.innerHTML = buildSparklineSvg(st.history, isUp);
    if (sEl) sEl.textContent = `${t('invest.sumPrefix')} ${formatMoney((qty > 0 ? qty : 0) * st.price, '$')}`;
  }

  for (const h of inv.holdings || []) {
    const st = inv.stocks.find((s) => s.symbol === h.symbol);
    const curP = st ? st.price : h.avgBuyPrice;
    const val = curP * h.quantity;
    const diffUsd = val - h.avgBuyPrice * h.quantity;
    const diffPct = h.avgBuyPrice > 0 ? ((curP - h.avgBuyPrice) / h.avgBuyPrice) * 100 : 0;
    const isPos = diffUsd >= 0;

    const pp = document.getElementById(`port-price-${h.symbol}`);
    const pv = document.getElementById(`port-val-${h.symbol}`);
    const pn = document.getElementById(`port-pnl-${h.symbol}`);
    const pc = document.getElementById(`port-pct-${h.symbol}`);
    if (pp) pp.textContent = formatMoney(curP, '$');
    if (pv) pv.innerHTML = `<strong>${escapeHtml(formatMoney(val, '$'))}</strong>`;
    if (pn) {
      pn.style.color = isPos ? 'var(--orda-success)' : 'var(--orda-danger)';
      pn.textContent = `${isPos ? '+' : ''}${formatMoney(diffUsd, '$')}`;
    }
    if (pc) {
      pc.className = `orda-pill ${isPos ? 'orda-pill--success' : 'orda-pill--error'} tabular`;
      pc.textContent = `${isPos ? '+' : ''}${diffPct.toFixed(2)}%`;
    }
  }

  if (state.openModalSymbol && modalBackdrop?.classList.contains('is-open')) {
    const modalStock = inv.stocks.find((s) => s.symbol === state.openModalSymbol);
    if (modalStock) {
      const mUp = Number(modalStock.change) >= 0;
      const mp = document.getElementById('inv-modal-price');
      const mc = document.getElementById('inv-modal-chg');
      const mfx = document.getElementById('inv-modal-fx');
      const mbuy = document.getElementById('inv-modal-buy1');
      if (mp) mp.textContent = formatMoney(modalStock.price, '$');
      if (mc) {
        mc.className = `orda-pill ${mUp ? 'orda-pill--success' : 'orda-pill--error'}`;
        mc.textContent = `${mUp ? '+' : ''}${modalStock.change.toFixed(2)} (${mUp ? '+' : ''}${modalStock.changePct.toFixed(2)}%)`;
      }
      if (mfx) mfx.textContent = `1 USD = ${inv.rates.USD_KZT.toFixed(2)} ₸`;
      if (mbuy) mbuy.textContent = `${t('invest.buyBtn')} 1 ${modalStock.symbol} (${formatMoney(modalStock.price, '$')})`;
      if (state.modalChart && Array.isArray(modalStock.history)) {
        state.modalChart.data.labels = modalStock.history.map((_, i) => `T-${modalStock.history.length - 1 - i}`);
        state.modalChart.data.datasets[0].data = [...modalStock.history];
        state.modalChart.data.datasets[0].borderColor = mUp ? chartPalette()[2] : chartPalette()[0];
        state.modalChart.update('none');
      }
    }
  }

  const usdRate = document.getElementById('fx-usd-rate');
  const usdDelta = document.getElementById('fx-usd-delta');
  const eurRate = document.getElementById('fx-eur-rate');
  const eurDelta = document.getElementById('fx-eur-delta');
  const rubRate = document.getElementById('fx-rub-rate');
  const rubDelta = document.getElementById('fx-rub-delta');
  const usdNbk = document.getElementById('fx-usd-nbk');
  const eurNbk = document.getElementById('fx-eur-nbk');
  const rubNbk = document.getElementById('fx-rub-nbk');
  const syncMeta = document.getElementById('inv-sync-meta');
  const fxSub = document.getElementById('fx-sync-subtitle');
  const eurUsdPill = document.getElementById('fx-eur-usd-pill');

  if (syncMeta) {
    syncMeta.textContent = `${t('invest.quotesTickerMeta')}${inv.rates?.lastSyncedAt ? ` · ${formatSyncTime(inv.rates.lastSyncedAt)}` : ''} · ${t('invest.openChartHint')}`;
  }
  if (fxSub) {
    fxSub.textContent = `${t('invest.exchangeSub')}${inv.rates?.sourceLabel ? ` · ${translateDynamic(inv.rates.sourceLabel)}` : ''}${inv.rates?.lastSyncedAt ? ` (${formatSyncTime(inv.rates.lastSyncedAt)})` : ''}`;
  }
  if (eurUsdPill && inv.rates?.EUR_USD) {
    eurUsdPill.textContent = `1 EUR = ${Number(inv.rates.EUR_USD).toFixed(4)} USD`;
  }
  if (usdRate) usdRate.textContent = `1 USD = ${inv.rates.USD_KZT.toFixed(2)} KZT`;
  if (usdDelta) {
    const up = inv.rates.USD_DELTA >= 0;
    usdDelta.className = `orda-pill ${up ? 'orda-pill--success' : 'orda-pill--error'} tabular`;
    usdDelta.textContent = `${up ? '+' : ''}${inv.rates.USD_DELTA.toFixed(2)} KZT (${t('invest.perTick')})`;
  }
  if (usdNbk) {
    usdNbk.textContent = inv.rates?.nbkRates?.USD_KZT ? `${t('ui.nbk')}: ${Number(inv.rates.nbkRates.USD_KZT).toFixed(2)} ₸` : '';
  }
  if (eurRate) eurRate.textContent = `1 EUR = ${inv.rates.EUR_KZT.toFixed(2)} KZT`;
  if (eurDelta) {
    const up = inv.rates.EUR_DELTA >= 0;
    eurDelta.className = `orda-pill ${up ? 'orda-pill--success' : 'orda-pill--error'} tabular`;
    eurDelta.textContent = `${up ? '+' : ''}${inv.rates.EUR_DELTA.toFixed(2)} KZT (${t('invest.perTick')})`;
  }
  if (eurNbk) {
    eurNbk.textContent = inv.rates?.nbkRates?.EUR_KZT ? `${t('ui.nbk')}: ${Number(inv.rates.nbkRates.EUR_KZT).toFixed(2)} ₸` : '';
  }
  if (rubRate && inv.rates.RUB_KZT) rubRate.textContent = `1 RUB = ${Number(inv.rates.RUB_KZT).toFixed(2)} KZT`;
  if (rubDelta && inv.rates.RUB_DELTA !== undefined) {
    const d = Number(inv.rates.RUB_DELTA);
    const up = d >= 0;
    rubDelta.className = `orda-pill ${up ? 'orda-pill--success' : 'orda-pill--error'} tabular`;
    rubDelta.textContent = `${up ? '+' : ''}${d.toFixed(2)} KZT (${t('invest.perTick')})`;
  }
  if (rubNbk) {
    rubNbk.textContent = inv.rates?.nbkRates?.RUB_KZT ? `${t('ui.nbk')}: ${Number(inv.rates.nbkRates.RUB_KZT).toFixed(2)} ₸` : '';
  }

  // Пересчёт онлайн-конвертера валют и графика 7д при изменении курса
  const outEl = document.getElementById('fx-preview-out');
  if (outEl) {
    const previewOut = calcConversion(state.fxAmount, state.fxFrom, state.fxTo, inv.rates);
    outEl.textContent = t('invest.amountCreditPreview', { amount: `${previewOut.toFixed(2)} ${state.fxTo}` });
  }
  const availHintEl = document.getElementById('fx-avail-hint');
  if (availHintEl) {
    const pairRate = calcPairRate(state.fxFrom, state.fxTo, inv.rates);
    availHintEl.textContent = t('invest.availableHint', {
      avail: `${Number(inv.balances[state.fxFrom]).toFixed(2)} ${state.fxFrom}`,
      from: state.fxFrom,
      rate: pairRate.toFixed(4),
      to: state.fxTo,
    });
  }
  if (state.fxChart && state.tab === 'exchange') {
    const dsUsd = state.fxChart.data.datasets[0]?.data;
    const dsEur = state.fxChart.data.datasets[1]?.data;
    if (Array.isArray(dsUsd) && dsUsd.length > 0) dsUsd[dsUsd.length - 1] = Number(inv.rates.USD_KZT);
    if (Array.isArray(dsEur) && dsEur.length > 0) dsEur[dsEur.length - 1] = Number(inv.rates.EUR_KZT);
    state.fxChart.update('none');
  }

  // Пересчёт общего капитала и превью списания на вкладке «Инвест-счёт»
  const capEl = document.getElementById('inv-capital-kzt');
  if (capEl) capEl.textContent = formatMoney(totalCapitalKzt, '₸');

  const depPreEl = document.getElementById('inv-dep-kzt-preview');
  if (depPreEl) {
    const kzt =
      state.depCurrency === 'KZT'
        ? Number(state.depAmount) || 0
        : state.depCurrency === 'USD'
        ? (Number(state.depAmount) || 0) * inv.rates.USD_KZT
        : (Number(state.depAmount) || 0) * inv.rates.EUR_KZT;
    depPreEl.textContent = t('invest.debitPreviewBank', { kzt: formatMoney(kzt) });
  }
}

function bindEvents() {
  document.getElementById('inv-toggle-live')?.addEventListener('click', () => {
    state.liveActive = !state.liveActive;
    renderPage();
  });

  document.getElementById('inv-refresh-now')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      state.invest = await tickMarketQuotes();
      updateLiveQuotesDom();
    } finally {
      btn.disabled = false;
    }
  });

  rootEl.querySelectorAll('[data-open-chart]').forEach((btn) => {
    btn.addEventListener('click', () => openStockChartModal(btn.getAttribute('data-open-chart')));
  });

  rootEl.querySelectorAll('[data-stock-qty]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const sym = inp.getAttribute('data-stock-qty');
      state.qtyBySymbol[sym] = e.target.value;
      const st = state.invest.stocks.find((s) => s.symbol === sym);
      const sEl = document.getElementById(`sum-${sym}`);
      const qty = Number(e.target.value);
      if (st && sEl) {
        sEl.textContent = `${t('invest.sumPrefix')} ${formatMoney((qty > 0 ? qty : 0) * st.price, '$')}`;
      }
    });
  });

  rootEl.querySelectorAll('[data-trade-buy], [data-trade-sell]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const symbol = btn.getAttribute('data-trade-buy') || btn.getAttribute('data-trade-sell');
      const side = btn.hasAttribute('data-trade-buy') ? 'BUY' : 'SELL';
      const qty = Number(state.qtyBySymbol[symbol] ?? 1);
      state.error = '';
      btn.disabled = true;
      try {
        state.invest = await tradeStock({ symbol, side, quantity: qty });
        refreshNotificationsBadge();
        showGlobalNotice(t('invest.noticeTrade', { symbol, qty }));
        renderPage();
      } catch (err) {
        state.error = err.message;
        renderPage();
      }
    });
  });

  rootEl.querySelectorAll('[data-quick-sell1]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const symbol = btn.getAttribute('data-quick-sell1');
      btn.disabled = true;
      try {
        state.invest = await tradeStock({ symbol, side: 'SELL', quantity: 1 });
        refreshNotificationsBadge();
        showGlobalNotice(t('invest.noticeTrade', { symbol, qty: 1 }));
        renderPage();
      } catch (err) {
        state.error = err.message;
        renderPage();
      }
    });
  });

  // Обмен валют
  document.getElementById('fx-from-sel')?.addEventListener('change', (e) => {
    state.fxFrom = e.target.value;
    if (state.fxFrom === state.fxTo) {
      state.fxTo = state.fxFrom === 'USD' ? 'KZT' : 'USD';
    }
    renderPage();
  });

  document.getElementById('fx-to-sel')?.addEventListener('change', (e) => {
    state.fxTo = e.target.value;
    if (state.fxFrom === state.fxTo) {
      state.fxFrom = state.fxTo === 'KZT' ? 'USD' : 'KZT';
    }
    renderPage();
  });

  document.getElementById('fx-swap-btn')?.addEventListener('click', () => {
    const tmp = state.fxFrom;
    state.fxFrom = state.fxTo;
    state.fxTo = tmp;
    renderPage();
  });

  document.getElementById('fx-amount-input')?.addEventListener('input', (e) => {
    state.fxAmount = e.target.value;
    const previewOut = calcConversion(state.fxAmount, state.fxFrom, state.fxTo, state.invest.rates);
    const outEl = document.getElementById('fx-preview-out');
    if (outEl) {
      outEl.textContent = t('invest.amountCreditPreview', { amount: `${previewOut.toFixed(2)} ${state.fxTo}` });
    }
  });

  rootEl.querySelectorAll('[data-fx-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.fxAmount = chip.getAttribute('data-fx-preset');
      renderPage();
    });
  });

  document.getElementById('fx-exchange-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    state.error = '';
    state.submitting = true;
    renderPage();
    try {
      const res = await exchangeCurrency({
        fromCurrency: state.fxFrom,
        toCurrency: state.fxTo,
        amount: state.fxAmount,
      });
      state.invest = res.invest;
      refreshNotificationsBadge();
      showGlobalNotice(t('invest.noticeExchange', { received: `${res.received} ${state.fxTo}` }));
    } catch (err) {
      state.error = err.message;
    } finally {
      state.submitting = false;
      renderPage();
    }
  });

  // История
  document.getElementById('inv-hist-filter')?.addEventListener('change', (e) => {
    state.historyFilter = e.target.value;
    renderPage();
  });

  // Инвест-счёт пополнение
  document.getElementById('inv-dep-source')?.addEventListener('change', (e) => {
    state.depSource = e.target.value;
    renderPage();
  });
  document.getElementById('inv-dep-bank-acc')?.addEventListener('change', (e) => {
    state.depBankAccountId = e.target.value;
  });
  document.getElementById('inv-dep-cur')?.addEventListener('change', (e) => {
    state.depCurrency = e.target.value;
    renderPage();
  });
  document.getElementById('inv-dep-amt')?.addEventListener('input', (e) => {
    state.depAmount = e.target.value;
    const preEl = document.getElementById('inv-dep-kzt-preview');
    if (preEl && state.invest) {
      const r = state.invest.rates;
      const kzt =
        state.depCurrency === 'KZT'
          ? Number(state.depAmount) || 0
          : state.depCurrency === 'USD'
          ? (Number(state.depAmount) || 0) * r.USD_KZT
          : (Number(state.depAmount) || 0) * r.EUR_KZT;
      preEl.textContent = t('invest.debitPreviewBank', { kzt: formatMoney(kzt) });
    }
  });

  document.getElementById('inv-dep-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    state.error = '';
    state.submitting = true;
    renderPage();
    try {
      state.invest = await depositInvestAccount({
        currency: state.depCurrency,
        amount: state.depAmount,
        sourceAccountId: state.depSource === 'bank' ? state.depBankAccountId : null,
      });
      state.bankAccounts = await getAccounts();
      refreshNotificationsBadge();
      showGlobalNotice(t('invest.noticeDeposit'));
    } catch (err) {
      state.error = err.message;
    } finally {
      state.submitting = false;
      renderPage();
    }
  });
}

async function init() {
  const paramTab = new URLSearchParams(window.location.search).get('tab');
  if (['stocks', 'exchange', 'history', 'account'].includes(paramTab)) {
    state.tab = paramTab;
  }

  try {
    const [user, accounts, invest] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getInvestState(),
    ]);
    state.user = user;
    state.bankAccounts = accounts;
    state.invest = invest;
    state.depBankAccountId = accounts[0] ? String(accounts[0].id) : '';
    state.loading = false;

    renderPage();

    if (state.liveTimer) clearInterval(state.liveTimer);
    state.liveTimer = setInterval(async () => {
      if (!state.liveActive || document.hidden) return;
      try {
        state.invest = await tickMarketQuotes();
        updateLiveQuotesDom();
      } catch {
        // ignore transient sync errors
      }
    }, 12000);

    document.addEventListener('visibilitychange', async () => {
      if (!document.hidden && state.liveActive) {
        try {
          state.invest = await tickMarketQuotes();
          updateLiveQuotesDom();
        } catch {
          // ignore
        }
      }
    });
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
