import { renderShell, refreshNotificationsBadge, getTheme } from './layout.js';
import { getLang, t, translateDynamic } from './i18n.js';
import {
  getCurrentUser,
  getAccounts,
  getAllTransactions,
  getExpenseCategories,
  getSavingsAccounts,
  getSavingsGoals,
  getActiveCredits,
  getInvestState,
  syncRealMarketQuotes,
  askOrdaAi,
} from './api.js';
import { formatMoney, formatDateTime, escapeHtml } from './utils.js';

const rootEl = document.getElementById('analytics-content-root');

let cashflowChart = null;
let categoriesChart = null;

const state = {
  user: null,
  accounts: [],
  transactions: [],
  categories: [],
  savings: [],
  goals: [],
  credits: [],
  invest: null,
  period: 'ALL',
  accountFilter: 'ALL',
  aiAuditText: '',
  aiAuditLoading: false,
  aiAuditError: '',
};

function getFilteredTransactions() {
  const now = new Date();
  const curMonth = now.getMonth();
  const curYear = now.getFullYear();

  return (state.transactions || []).filter((tx) => {
    if (state.accountFilter !== 'ALL' && tx.accountNumber !== state.accountFilter) {
      return false;
    }
    if (state.period === 'ALL') return true;
    const dt = new Date(tx.createdAt);
    if (Number.isNaN(dt.getTime())) return true;
    if (state.period === 'THIS_MONTH') {
      return dt.getMonth() === curMonth && dt.getFullYear() === curYear;
    }
    if (state.period === 'LAST_30D') {
      const diffDays = (now.getTime() - dt.getTime()) / (1000 * 3600 * 24);
      return diffDays <= 30;
    }
    return true;
  });
}

function buildMetrics(filteredTx) {
  const completed = filteredTx.filter((tx) => tx.status !== 'FAILED');
  let inflow = 0;
  let outflow = 0;
  let feesTotal = 0;
  let expenseCount = 0;

  const categoryTotals = new Map();

  for (const tx of completed) {
    const amt = Number(tx.amount) || 0;
    const fee = Number(tx.fee) || 0;
    feesTotal += fee;

    if (tx.direction === 'IN') {
      inflow += amt;
    } else {
      outflow += amt + fee;
      expenseCount += 1;
      const cat = translateDynamic(tx.categoryName || tx.type || 'Прочее');
      categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + amt + fee);
    }
  }

  const net = inflow - outflow;
  const savingsRate = inflow > 0 ? Math.max(0, Math.round(((inflow - outflow) / inflow) * 100)) : 0;
  const avgExpense = expenseCount > 0 ? outflow / expenseCount : 0;

  const sortedCategories = Array.from(categoryTotals.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const topCategory = sortedCategories[0]?.name || t('common.noData');

  const transfers = completed.filter((tx) => tx.type === 'TRANSFER');
  const transferFees = transfers.reduce((s, tx) => s + (Number(tx.fee) || 0), 0);
  const freeTransfers = transfers.filter((tx) => (Number(tx.fee) || 0) === 0).length;
  const freeTransferPct = transfers.length > 0 ? Math.round((freeTransfers / transfers.length) * 100) : 100;

  const failedCount = filteredTx.filter((tx) => tx.status === 'FAILED').length;

  const depositsTotal = (state.savings || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const weightedYield =
    depositsTotal > 0
      ? (state.savings || []).reduce(
          (s, d) => s + (Number(d.balance) || 0) * (Number(d.annualRate) || 0),
          0,
        ) / depositsTotal
      : 0;

  const goalsCurrent = (state.goals || []).reduce((s, g) => s + (Number(g.currentAmount) || 0), 0);
  const goalsTarget = (state.goals || []).reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);
  const goalsPct = goalsTarget > 0 ? Math.min(100, Math.round((goalsCurrent / goalsTarget) * 100)) : 0;

  const invest = state.invest || { balances: {}, rates: {}, holdings: [] };
  const usdKzt = Number(invest.rates?.USD_KZT) || 463.02;
  const eurKzt = Number(invest.rates?.EUR_KZT) || 496.17;
  const rubKzt = Number(invest.rates?.RUB_KZT) || 5.58;

  const cashKzt =
    (Number(invest.balances?.KZT) || 0) +
    (Number(invest.balances?.USD) || 0) * usdKzt +
    (Number(invest.balances?.EUR) || 0) * eurKzt +
    (Number(invest.balances?.RUB) || 0) * rubKzt;

  let stockCostUsd = 0;
  let stockValueUsd = 0;
  for (const h of invest.holdings || []) {
    const q = Number(h.quantity) || 0;
    const avg = Number(h.avgBuyPrice ?? h.avgPrice) || 0;
    const cur =
      Number(invest.stocks?.find((s) => s.symbol === h.symbol)?.price) || avg;
    stockCostUsd += q * avg;
    stockValueUsd += q * cur;
  }
  const stockPnlUsd = stockValueUsd - stockCostUsd;
  const investCapitalKzt = cashKzt + stockValueUsd * usdKzt;

  return {
    inflow,
    outflow,
    net,
    feesTotal,
    savingsRate,
    avgExpense,
    topCategory,
    sortedCategories,
    transfersCount: transfers.length,
    transferFees,
    freeTransferPct,
    failedCount,
    depositsTotal,
    weightedYield,
    goalsCurrent,
    goalsTarget,
    goalsPct,
    investCapitalKzt,
    holdingsCount: (invest.holdings || []).length,
    stockValueUsd,
    stockPnlUsd,
    usdKzt,
    eurKzt,
    rubKzt,
  };
}

function renderCharts(metrics) {
  if (typeof window.Chart === 'undefined') return;

  const isDark = getTheme() === 'dark';
  const tickColor = isDark ? '#A6B6DB' : '#4A5780';
  const gridColor = isDark ? 'rgba(166, 182, 219, 0.12)' : 'rgba(74, 87, 128, 0.1)';

  const barCanvas = document.getElementById('analytics-cashflow-chart');
  if (barCanvas) {
    if (cashflowChart) cashflowChart.destroy();
    cashflowChart = new window.Chart(barCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: [t('analytics.incomeBar'), t('analytics.expenseBar'), t('analytics.depositsTotal')],
        datasets: [
          {
            data: [metrics.inflow, metrics.outflow, metrics.depositsTotal],
            backgroundColor: ['#16A34A', '#2347D6', '#E8B04A'],
            borderRadius: 10,
            barThickness: 42,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => formatMoney(ctx.raw || 0),
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, font: { weight: '600' } },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              callback: (v) => `${Math.round(Number(v) / 1000)}k`,
            },
          },
        },
      },
    });
  }

  const pieCanvas = document.getElementById('analytics-categories-chart');
  if (pieCanvas) {
    if (categoriesChart) categoriesChart.destroy();
    const cats = metrics.sortedCategories.length
      ? metrics.sortedCategories
      : [{ name: t('common.noData'), amount: 1 }];
    const palette = ['#2347D6', '#E8B04A', '#16A34A', '#7C3AED', '#0891B2', '#DC2626'];
    categoriesChart = new window.Chart(pieCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: cats.map((c) => c.name),
        datasets: [
          {
            data: cats.map((c) => c.amount),
            backgroundColor: cats.map((_, idx) => palette[idx % palette.length]),
            borderWidth: 0,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: tickColor,
              boxWidth: 12,
              padding: 14,
              font: { size: 12, weight: '600' },
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${formatMoney(ctx.raw || 0)}`,
            },
          },
        },
      },
    });
  }
}

function renderPage() {
  document.title = t('analytics.pageTitle');
  renderShell({
    activeNavId: 'home',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (!state.user) {
    rootEl.innerHTML = `<div class="orda-card orda-skeleton" style="height:300px;"></div>`;
    return;
  }

  const filteredTx = getFilteredTransactions();
  const metrics = buildMetrics(filteredTx);

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('analytics.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('analytics.subtitle'))}</p>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <button type="button" class="orda-btn-gold" id="run-ai-audit-btn" ${state.aiAuditLoading ? 'disabled' : ''}>
          <span>✨ ${escapeHtml(state.aiAuditLoading ? t('analytics.aiAuditLoading') : t('analytics.aiAuditBtn'))}</span>
        </button>
      </div>
    </div>

    <section class="orda-card" style="padding:16px 20px;margin-bottom:20px;">
      <div class="orda-filter-bar" style="margin-bottom:0;">
        <div class="orda-field" style="margin:0;min-width:200px;flex:1;">
          <label class="orda-label" for="an-period-select">${escapeHtml(t('analytics.periodLabel'))}</label>
          <select id="an-period-select" class="orda-select" style="height:42px;">
            <option value="ALL" ${state.period === 'ALL' ? 'selected' : ''}>${escapeHtml(t('analytics.periodAll'))}</option>
            <option value="THIS_MONTH" ${state.period === 'THIS_MONTH' ? 'selected' : ''}>${escapeHtml(t('analytics.periodMonth'))}</option>
            <option value="LAST_30D" ${state.period === 'LAST_30D' ? 'selected' : ''}>${escapeHtml(t('analytics.period30d'))}</option>
          </select>
        </div>
        <div class="orda-field" style="margin:0;min-width:240px;flex:1.2;">
          <label class="orda-label" for="an-account-select">${escapeHtml(t('analytics.accountLabel'))}</label>
          <select id="an-account-select" class="orda-select" style="height:42px;">
            <option value="ALL" ${state.accountFilter === 'ALL' ? 'selected' : ''}>${escapeHtml(t('analytics.allAccounts'))}</option>
            ${state.accounts
              .map(
                (acc) => `
              <option value="${escapeHtml(acc.accountNumber)}" ${state.accountFilter === acc.accountNumber ? 'selected' : ''}>
                ${escapeHtml(translateDynamic(acc.title))} (${escapeHtml(acc.accountNumber)})
              </option>
            `,
              )
              .join('')}
          </select>
        </div>
      </div>
    </section>

    ${
      state.aiAuditError
        ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.aiAuditError)}</div>`
        : ''
    }

    ${
      state.aiAuditText
        ? `
      <section class="orda-ai-audit-box">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
          <strong style="font-size:15.5px;color:var(--orda-text);">✨ ${escapeHtml(t('analytics.aiAuditTitle'))}</strong>
          <span class="orda-pill orda-pill--gold">ORDA AI · Live</span>
        </div>
        <div class="orda-ai-audit-text">${escapeHtml(state.aiAuditText)}</div>
      </section>
    `
        : ''
    }

    <div class="orda-kpi-4">
      <div class="orda-card">
        <div style="font-size:12.5px;color:var(--orda-text-secondary);font-weight:600;">${escapeHtml(t('analytics.kpiInflow'))}</div>
        <div class="tabular" style="font-size:24px;font-weight:700;color:var(--orda-success);margin-top:6px;">
          +${formatMoney(metrics.inflow)}
        </div>
      </div>

      <div class="orda-card">
        <div style="font-size:12.5px;color:var(--orda-text-secondary);font-weight:600;">${escapeHtml(t('analytics.kpiOutflow'))}</div>
        <div class="tabular" style="font-size:24px;font-weight:700;color:var(--orda-text);margin-top:6px;">
          -${formatMoney(metrics.outflow)}
        </div>
      </div>

      <div class="orda-card">
        <div style="font-size:12.5px;color:var(--orda-text-secondary);font-weight:600;">${escapeHtml(t('analytics.kpiNet'))}</div>
        <div class="tabular" style="font-size:24px;font-weight:700;color:${metrics.net >= 0 ? 'var(--orda-success)' : 'var(--orda-danger)'};margin-top:6px;">
          ${formatMoney(metrics.net, '₸', true)}
        </div>
        <div style="margin-top:6px;">
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('analytics.kpiSavingsRate'))}: ${metrics.savingsRate}%</span>
        </div>
      </div>

      <div class="orda-card">
        <div style="font-size:12.5px;color:var(--orda-text-secondary);font-weight:600;">${escapeHtml(t('analytics.kpiAvgTx'))}</div>
        <div class="tabular" style="font-size:24px;font-weight:700;color:var(--orda-text);margin-top:6px;">
          ${formatMoney(metrics.avgExpense)}
        </div>
        <div style="margin-top:6px;font-size:12px;color:var(--orda-text-muted);">
          ${escapeHtml(t('analytics.kpiTopCat'))}: <strong style="color:var(--orda-text);">${escapeHtml(metrics.topCategory)}</strong>
        </div>
      </div>
    </div>

    <div class="orda-grid-2" style="margin-bottom:22px;">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('analytics.chartCashflow'))}</h2>
        <div style="height:260px;">
          <canvas id="analytics-cashflow-chart"></canvas>
        </div>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('analytics.chartCategories'))}</h2>
        <div style="height:260px;">
          <canvas id="analytics-categories-chart"></canvas>
        </div>
      </section>
    </div>

    <div class="orda-grid-2" style="margin-bottom:22px;">
      <section class="orda-card orda-audit-card">
        <div class="orda-card-head" style="margin-bottom:4px;">
          <h2 class="orda-card-title">${escapeHtml(t('analytics.auditPaymentsTitle'))}</h2>
          <a href="/limits.html" class="orda-link-more">${escapeHtml(t('menu.budgets'))} →</a>
        </div>
        ${state.categories
          .map((c) => {
            const limit = Number(c.monthlyLimit) || 0;
            const spent = Number(c.spentThisMonth) || 0;
            const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
            const over = limit > 0 && spent > limit;
            const warn = !over && pct >= 80;
            return `
              <div class="orda-budget-box" style="margin-bottom:0;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                  <strong style="font-size:13.5px;">${escapeHtml(translateDynamic(c.name))}</strong>
                  <span class="orda-pill ${over ? 'orda-pill--error' : warn ? 'orda-pill--pending' : 'orda-pill--success'}">
                    ${escapeHtml(over ? t('analytics.budgetStatusOver') : warn ? t('analytics.budgetStatusWarn') : t('analytics.budgetStatusOk'))}
                  </span>
                </div>
                <div class="orda-budget-row tabular">
                  <span>${formatMoney(spent)} / ${formatMoney(limit)}</span>
                  <strong>${pct}%</strong>
                </div>
                <div class="orda-budget-bar">
                  <div class="orda-budget-fill ${over ? 'is-over' : warn ? 'is-warn' : ''}" style="width:${pct}%;"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </section>

      <section class="orda-card orda-audit-card">
        <div class="orda-card-head" style="margin-bottom:4px;">
          <h2 class="orda-card-title">${escapeHtml(t('analytics.auditTransfersTitle'))}</h2>
          <a href="/transfers.html" class="orda-link-more">${escapeHtml(t('nav.transfers'))} →</a>
        </div>
        <div class="orda-receipt-details" style="margin:0;">
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.transfersTotal'))}</span>
            <span class="tabular">${metrics.transfersCount}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.transfersFreeRatio'))}</span>
            <span class="tabular" style="color:var(--orda-success);">${metrics.freeTransferPct}%</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.transfersFeesPaid'))}</span>
            <span class="tabular">${formatMoney(metrics.transferFees)}</span>
          </div>
        </div>

        <div class="orda-card-head" style="margin:10px 0 4px;">
          <h2 class="orda-card-title">${escapeHtml(t('analytics.auditSavingsTitle'))}</h2>
          <a href="/savings.html" class="orda-link-more">${escapeHtml(t('nav.savings'))} →</a>
        </div>
        <div class="orda-receipt-details" style="margin:0;">
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.depositsTotal'))}</span>
            <span class="tabular">${formatMoney(metrics.depositsTotal)}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.weightedYield'))}</span>
            <span class="tabular" style="color:var(--orda-success);">${metrics.weightedYield.toFixed(1)}% APR</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.goalsProgress'))}</span>
            <span class="tabular">${formatMoney(metrics.goalsCurrent)} / ${formatMoney(metrics.goalsTarget)} (${metrics.goalsPct}%)</span>
          </div>
        </div>

        <div class="orda-card-head" style="margin:10px 0 4px;">
          <h2 class="orda-card-title">${escapeHtml(t('analytics.auditInvestTitle'))}</h2>
          <a href="/invest.html" class="orda-link-more">${escapeHtml(t('menu.stocks'))} →</a>
        </div>
        <div class="orda-receipt-details" style="margin:0;">
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.investCapital'))}</span>
            <span class="tabular">${formatMoney(metrics.investCapitalKzt)}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.investHoldings'))}</span>
            <span class="tabular">${metrics.holdingsCount} (${formatMoney(metrics.stockValueUsd, '$')})</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('analytics.investPnl'))}</span>
            <span class="tabular" style="color:${metrics.stockPnlUsd >= 0 ? 'var(--orda-success)' : 'var(--orda-danger)'};">
              ${formatMoney(metrics.stockPnlUsd, '$', true)}
            </span>
          </div>
        </div>
      </section>
    </div>

    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('analytics.txLogTitle'))}</h2>
        <span class="orda-pill orda-pill--blue">${escapeHtml(t('analytics.txCount', { count: filteredTx.length }))}</span>
      </div>

      ${
        filteredTx.length === 0
          ? `<div class="orda-empty-state"><p>${escapeHtml(t('analytics.txEmpty'))}</p></div>`
          : `
        <div class="orda-table-wrap">
          <table class="orda-table">
            <thead>
              <tr>
                <th>${escapeHtml(t('common.date'))}</th>
                <th>${escapeHtml(t('history.colOperation'))}</th>
                <th>${escapeHtml(t('common.category'))}</th>
                <th>${escapeHtml(t('common.account'))}</th>
                <th style="text-align:right;">${escapeHtml(t('common.sum'))}</th>
                <th>${escapeHtml(t('common.status'))}</th>
              </tr>
            </thead>
            <tbody>
              ${filteredTx
                .slice(0, 25)
                .map((tx) => {
                  const isIn = tx.direction === 'IN';
                  const pillClass =
                    tx.status === 'FAILED'
                      ? 'orda-pill--error'
                      : tx.status === 'PENDING'
                      ? 'orda-pill--pending'
                      : 'orda-pill--success';
                  return `
                    <tr>
                      <td style="white-space:nowrap;color:var(--orda-text-secondary);font-size:12.5px;">${escapeHtml(formatDateTime(tx.createdAt))}</td>
                      <td>
                        <div style="font-weight:600;color:var(--orda-text);">${escapeHtml(translateDynamic(tx.title))}</div>
                        <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(translateDynamic(tx.counterparty || tx.txCode || ''))}</div>
                      </td>
                      <td><span class="orda-pill orda-pill--blue">${escapeHtml(translateDynamic(tx.categoryName || tx.type))}</span></td>
                      <td class="tabular" style="font-size:12.5px;color:var(--orda-text-secondary);">${escapeHtml(tx.accountNumber || '')}</td>
                      <td class="tabular" style="text-align:right;font-weight:700;color:${isIn ? 'var(--orda-success)' : 'var(--orda-text)'};">
                        ${isIn ? '+' : '-'}${formatMoney(tx.amount)}
                      </td>
                      <td><span class="orda-pill ${pillClass}">${escapeHtml(t(`common.${(tx.status || 'COMPLETED').toLowerCase()}`))}</span></td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </section>
  `;

  renderCharts(metrics);
  bindEvents(metrics);
}

function bindEvents(metrics) {
  document.getElementById('an-period-select')?.addEventListener('change', (e) => {
    state.period = e.target.value;
    renderPage();
  });

  document.getElementById('an-account-select')?.addEventListener('change', (e) => {
    state.accountFilter = e.target.value;
    renderPage();
  });

  document.getElementById('run-ai-audit-btn')?.addEventListener('click', async () => {
    if (state.aiAuditLoading) return;
    state.aiAuditLoading = true;
    state.aiAuditError = '';
    renderPage();

    try {
      const lang = getLang();
      const promptMap = {
        ru: 'Проведи подробный персональный финансовый аудит на основе моих реальных данных ORDA Digital за выбранный период: оцени доходы/расходы, переплаты по категориям и комиссиям, доходность депозитов и портфель акций. Дай 3 конкретные рекомендации.',
        kk: 'ORDA Digital жүйесіндегі менің нақты деректерім бойынша егжей-тегжейлі қаржылық аудит жаса: кіріс/шығыс, лимиттер, комиссиялар, салым табыстылығы және акция портфелін бағалап, 3 нақты кеңес бер.',
        en: 'Run a detailed personal financial audit grounded in my live ORDA Digital snapshot: evaluate inflow vs outflow, category budget utilization, transfer fees, deposit yields, and stock portfolio P&L. Give 3 concrete actionable steps.',
      };

      const res = await askOrdaAi({
        message: promptMap[lang] || promptMap.ru,
        lang,
        contextOverride: {
          analyticsPeriod: state.period,
          accountFilter: state.accountFilter,
          periodMetrics: {
            inflowKzt: metrics.inflow,
            outflowKzt: metrics.outflow,
            netCashflowKzt: metrics.net,
            savingsRatePct: metrics.savingsRate,
            avgExpenseKzt: Math.round(metrics.avgExpense),
            topCategory: metrics.topCategory,
            transfersCount: metrics.transfersCount,
            freeTransferPct: metrics.freeTransferPct,
            transferFeesPaidKzt: metrics.transferFees,
            depositsTotalKzt: metrics.depositsTotal,
            weightedDepositYieldPct: Number(metrics.weightedYield.toFixed(2)),
            goalsProgressPct: metrics.goalsPct,
            investCapitalKzt: Math.round(metrics.investCapitalKzt),
            stockPnlUsd: Number(metrics.stockPnlUsd.toFixed(2)),
          },
        },
      });
      state.aiAuditText = typeof res === 'string' ? res : res?.reply || '';
    } catch (err) {
      state.aiAuditError = err.message || 'AI Audit failed';
    } finally {
      state.aiAuditLoading = false;
      renderPage();
    }
  });
}

async function init() {
  renderShell({
    activeNavId: 'home',
    user: { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: () => renderPage(),
  });
  try {
    await syncRealMarketQuotes().catch(() => null);
    const [user, accounts, transactions, categories, savings, goals, credits, invest] =
      await Promise.all([
        getCurrentUser(),
        getAccounts(),
        getAllTransactions(),
        getExpenseCategories(),
        getSavingsAccounts(),
        getSavingsGoals(),
        getActiveCredits(),
        getInvestState(),
      ]);

    state.user = user;
    state.accounts = accounts;
    state.transactions = transactions;
    state.categories = categories;
    state.savings = savings;
    state.goals = goals;
    state.credits = credits;
    state.invest = invest;
    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
