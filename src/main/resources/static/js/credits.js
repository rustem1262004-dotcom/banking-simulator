import { chartPalette } from './theme.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { t, translateDynamic } from './i18n.js';
import {
  getCurrentUser,
  getAccounts,
  getCreditPrograms,
  getActiveCredits,
  applyForCredit,
  payCredit,
} from './api.js';
import { formatMoney, formatDateTime, escapeHtml } from './utils.js';

const rootEl = document.getElementById('credits-content-root');

const state = {
  user: null,
  accounts: [],
  programs: { cash: [], mortgage: [], auto: [] },
  activeCredits: [],
  selectedProgram: null,
  amount: 500000,
  months: 12,
  accountId: null,
  loading: true,
  submitting: false,
  error: '',
  chartInstance: null,
};

function findProgramById(id) {
  const all = [
    ...(state.programs.cash || []),
    ...(state.programs.mortgage || []),
    ...(state.programs.auto || []),
  ];
  return all.find((p) => p.id === id) || all[0] || null;
}

function calcLoanPreview(principal, annualRate, months) {
  const p = Math.max(0, Number(principal) || 0);
  const m = Math.max(1, Number(months) || 1);
  const r = Math.max(0, Number(annualRate) || 0) / 100 / 12;
  const monthly = r > 0 ? (p * r) / (1 - Math.pow(1 + r, -m)) : p / m;
  const total = monthly * m;
  const overpay = Math.max(0, total - p);
  return { monthly, total, overpay };
}

function renderLoading() {
  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div>
        <h1 class="orda-page-title">${escapeHtml(t('credits.title'))}</h1>
        <p class="orda-page-subtitle">${escapeHtml(t('credits.subtitle'))}</p>
      </div>
    </div>
    <div class="orda-grid-3">
      <div class="orda-card orda-skeleton" style="height:220px;"></div>
      <div class="orda-card orda-skeleton" style="height:220px;"></div>
      <div class="orda-card orda-skeleton" style="height:220px;"></div>
    </div>
  `;
}

function renderChart(principal, overpay) {
  const canvas = document.getElementById('credit-breakdown-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;
  if (state.chartInstance) {
    state.chartInstance.destroy();
    state.chartInstance = null;
  }

  state.chartInstance = new window.Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: [t('credits.principalPart'), t('credits.interestPart')],
      datasets: [
        {
          data: [Math.round(principal), Math.round(overpay)],
          backgroundColor: [chartPalette()[1], chartPalette()[2]],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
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

function updatePreviewDom() {
  if (!state.selectedProgram) return;
  const { monthly, total, overpay } = calcLoanPreview(
    state.amount,
    state.selectedProgram.rate,
    state.months
  );

  const monthlyEl = document.getElementById('credit-preview-monthly');
  const totalEl = document.getElementById('credit-preview-total');
  const overpayEl = document.getElementById('credit-preview-overpay');
  const rateBadgeEl = document.getElementById('credit-selected-rate');
  const progNameEl = document.getElementById('credit-selected-name');
  const chartCenterEl = document.getElementById('credit-chart-total');
  const principalPctEl = document.getElementById('credit-principal-pct');
  const interestPctEl = document.getElementById('credit-interest-pct');

  const principalPct = total > 0 ? Math.round((state.amount / total) * 100) : 100;
  const interestPct = Math.max(0, 100 - principalPct);

  if (monthlyEl) monthlyEl.textContent = formatMoney(monthly);
  if (totalEl) totalEl.textContent = formatMoney(total);
  if (overpayEl) overpayEl.textContent = formatMoney(overpay);
  if (rateBadgeEl) rateBadgeEl.textContent = `${state.selectedProgram.rate}${t('credits.annualRateSuffix')}`;
  if (progNameEl) progNameEl.textContent = translateDynamic(state.selectedProgram.name);
  if (chartCenterEl) chartCenterEl.textContent = formatMoney(monthly);
  if (principalPctEl) principalPctEl.textContent = `${principalPct}%`;
  if (interestPctEl) interestPctEl.textContent = `${interestPct}%`;

  renderChart(state.amount, overpay);
}

function renderColumn(title, items) {
  return `
    <section class="orda-card orda-credit-col-card">
      <h2 class="orda-card-title" style="margin-bottom:14px;">${escapeHtml(title)}</h2>
      <div>
        ${items
          .map((p) => {
            const active = state.selectedProgram && state.selectedProgram.id === p.id;
            return `
              <button type="button" class="orda-credit-prog-btn ${active ? 'is-active' : ''}" data-prog-id="${escapeHtml(p.id)}">
                <span><span style="color:var(--orda-gold);margin-right:6px;">▶</span>${escapeHtml(translateDynamic(p.name))}</span>
                <span class="orda-pill ${active ? 'orda-pill--blue' : 'orda-pill--gold'}">${escapeHtml(p.rate)}%</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderPage() {
  document.title = t('credits.pageTitle');
  renderShell({
    activeNavId: 'credits',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (state.loading) {
    renderLoading();
    return;
  }

  const prog = state.selectedProgram || findProgramById('refinance-promo');
  state.selectedProgram = prog;
  const maxAmt = Number(prog?.maxAmount || 10000000);
  const maxMonths = Number(prog?.maxMonths || 60);
  if (state.amount > maxAmt) state.amount = maxAmt;
  if (state.months > maxMonths) state.months = maxMonths;

  const { monthly, total, overpay } = calcLoanPreview(state.amount, prog.rate, state.months);
  const principalPct = total > 0 ? Math.round((state.amount / total) * 100) : 100;
  const interestPct = Math.max(0, 100 - principalPct);

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('credits.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('credits.subtitle'))}</p>
        </div>
      </div>
    </div>

    <div class="orda-grid-3" style="margin-bottom:22px;">
      ${renderColumn(t('credits.colCash'), state.programs.cash || [])}
      ${renderColumn(t('credits.colMortgage'), state.programs.mortgage || [])}
      ${renderColumn(t('credits.colAuto'), state.programs.auto || [])}
    </div>

    <div class="orda-grid-2" style="margin-bottom:24px;">
      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('credits.calcTitle'))}</h2>
          <span class="orda-pill orda-pill--gold" id="credit-selected-rate">${escapeHtml(prog.rate)}${escapeHtml(t('credits.annualRateSuffix'))}</span>
        </div>

        <div class="orda-field">
          <label class="orda-label" for="credit-amount-input">
            <span>${escapeHtml(t('credits.amountLabel'))}</span>
            <span class="orda-label-hint">${escapeHtml(t('credits.upTo'))} ${formatMoney(maxAmt)}</span>
          </label>
          <input type="number" class="orda-input tabular" id="credit-amount-input" min="10000" max="${maxAmt}" step="10000" value="${state.amount}" />
          <div class="orda-amount-chips">
            <button type="button" class="orda-chip" data-amt="300000">${escapeHtml(formatMoney(300000, '₸').replace(',00', ''))}</button>
            <button type="button" class="orda-chip" data-amt="1000000">${escapeHtml(formatMoney(1000000, '₸').replace(',00', ''))}</button>
            <button type="button" class="orda-chip" data-amt="3000000">${escapeHtml(formatMoney(3000000, '₸').replace(',00', ''))}</button>
          </div>
        </div>

        <div class="orda-field">
          <label class="orda-label" for="credit-months-input">
            <span>${escapeHtml(t('credits.monthsLabel'))}</span>
            <span class="orda-label-hint">${escapeHtml(t('credits.monthsRange', { max: maxMonths }))}</span>
          </label>
          <input type="number" class="orda-input tabular" id="credit-months-input" min="3" max="${maxMonths}" step="1" value="${state.months}" />
          <div class="orda-amount-chips">
            ${[6, 12, 24, 36, 60]
              .filter((m) => m <= maxMonths)
              .map((m) => `<button type="button" class="orda-chip" data-months="${m}">${m} ${escapeHtml(t('credits.monthsShort'))}</button>`)
              .join('')}
          </div>
        </div>

        <div class="orda-gold-callout" style="margin-top:16px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">
          <div>
            <div style="font-size:11.5px;opacity:0.85;">${escapeHtml(t('credits.monthlyPay'))}</div>
            <div class="tabular" id="credit-preview-monthly" style="font-size:16px;font-weight:700;color:var(--orda-text);margin-top:2px;">${formatMoney(monthly)}</div>
          </div>
          <div>
            <div style="font-size:11.5px;opacity:0.85;">${escapeHtml(t('credits.totalPay'))}</div>
            <div class="tabular" id="credit-preview-total" style="font-size:16px;font-weight:700;color:var(--orda-text);margin-top:2px;">${formatMoney(total)}</div>
          </div>
          <div>
            <div style="font-size:11.5px;opacity:0.85;">${escapeHtml(t('credits.overpay'))}</div>
            <div class="tabular" id="credit-preview-overpay" style="font-size:16px;font-weight:700;color:var(--orda-text);margin-top:2px;">${formatMoney(overpay)}</div>
          </div>
        </div>

        <div class="orda-analytics-body" style="margin-top:18px;">
          <div class="orda-chart-box" style="width:136px;height:136px;">
            <canvas id="credit-breakdown-chart"></canvas>
            <div class="orda-chart-center">
              <div class="orda-chart-total tabular" id="credit-chart-total" style="font-size:13px;">${formatMoney(monthly)}</div>
              <div class="orda-chart-sub">${escapeHtml(t('credits.perMonth'))}</div>
            </div>
          </div>
          <div class="orda-legend">
            <div class="orda-legend-row">
              <span class="orda-legend-name"><span class="orda-legend-dot" style="background:${chartPalette()[1]};"></span>${escapeHtml(t('credits.principalPart'))}</span>
              <strong class="tabular" id="credit-principal-pct">${principalPct}%</strong>
            </div>
            <div class="orda-legend-row">
              <span class="orda-legend-name"><span class="orda-legend-dot" style="background:#E8B04A;"></span>${escapeHtml(t('credits.interestPart'))}</span>
              <strong class="tabular" id="credit-interest-pct">${interestPct}%</strong>
            </div>
            <div style="font-size:12px;color:var(--orda-text-muted);margin-top:4px;">
              ${escapeHtml(t('credits.calcDisclaimer'))}
            </div>
          </div>
        </div>
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('credits.appTitle'))}</h2>
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('credits.instantPill'))}</span>
        </div>

        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

        <div style="padding:14px 16px;border-radius:14px;background:var(--orda-field-bg);border:1px solid var(--orda-border);margin-bottom:16px;">
          <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(t('credits.selectedProg'))}</div>
          <div id="credit-selected-name" style="font-size:16px;font-weight:700;color:var(--orda-navy);margin-top:2px;">${escapeHtml(translateDynamic(prog.name))}</div>
          <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:4px;">
            ${escapeHtml(t('credits.progMeta', { rate: prog.rate, max: formatMoney(maxAmt), months: maxMonths }))}
          </div>
        </div>

        <form id="credit-apply-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="credit-account-select">${escapeHtml(t('credits.disburseAccount'))}</label>
            <select class="orda-select" id="credit-account-select">
              ${state.accounts
                .map(
                  (a) =>
                    `<option value="${a.id}" ${Number(state.accountId) === a.id ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="orda-summary-box">
            <div class="orda-summary-row">
              <span>${escapeHtml(t('credits.reviewStatus'))}</span>
              <span class="orda-pill orda-pill--success">${escapeHtml(t('credits.instantApproval'))}</span>
            </div>
            <div class="orda-summary-row">
              <span>${escapeHtml(t('credits.issueFee'))}</span>
              <strong>0,00 ₸</strong>
            </div>
          </div>

          <button type="submit" class="orda-btn-primary" id="credit-submit-btn" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(state.submitting ? t('credits.submittingBtn') : t('credits.submitBtn'))}
          </button>
        </form>
      </section>
    </div>

    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('credits.activeTitle'))}</h2>
        <span class="orda-pill orda-pill--blue">${state.activeCredits.length}</span>
      </div>
      ${
        state.activeCredits.length === 0
          ? `<div class="orda-empty-state">
              <h4>${escapeHtml(t('credits.emptyActiveTitle'))}</h4>
              <p>${escapeHtml(t('credits.emptyActiveDesc'))}</p>
            </div>`
          : `<div class="orda-table-wrap">
              <table class="orda-table">
                <thead>
                  <tr>
                    <th>${escapeHtml(t('credits.colProgram'))}</th>
                    <th>${escapeHtml(t('credits.colDate'))}</th>
                    <th>${escapeHtml(t('credits.colRate'))}</th>
                    <th>${escapeHtml(t('credits.colTerm'))}</th>
                    <th>${escapeHtml(t('credits.colMonthly'))}</th>
                    <th>${escapeHtml(t('credits.colRemaining'))}</th>
                    <th>${escapeHtml(t('common.status'))}</th>
                    <th>${escapeHtml(t('ui.payment'))}</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.activeCredits
                    .map(
                      (c) => `
                        <tr>
                          <td><strong>${escapeHtml(translateDynamic(c.programName))}</strong></td>
                          <td style="color:var(--orda-text-secondary);">${escapeHtml(formatDateTime(c.createdAt))}</td>
                          <td class="tabular">${escapeHtml(c.rate)}%</td>
                          <td class="tabular">${c.monthsPaid} / ${c.monthsTotal} ${escapeHtml(t('credits.monthsShort'))}</td>
                          <td class="tabular"><strong>${formatMoney(c.monthlyPayment)}</strong></td>
                          <td class="tabular"><strong>${formatMoney(c.remainingDebt)}</strong></td>
                          <td><span class="orda-pill ${c.status === 'PAID' ? 'orda-pill--blue' : 'orda-pill--success'}">${escapeHtml(c.status === 'PAID' ? t('ui.repaid') : t('common.active'))}</span></td>
                          <td style="white-space:nowrap;">${c.status === 'ACTIVE'
                            ? `<button type="button" class="orda-btn-secondary" style="height:32px;font-size:12px;" data-credit-pay="${c.id}" title="${escapeHtml(t('ui.nextPayment'))}: ${escapeHtml(c.nextPaymentDate || '')}">${escapeHtml(t('ui.makePayment'))}</button>
                               <button type="button" class="orda-btn-secondary" style="height:32px;font-size:12px;" data-credit-payoff="${c.id}">${escapeHtml(t('ui.payOff'))}</button>`
                            : ''}</td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;

  bindEvents();
  updatePreviewDom();
}

async function payOnCredit(creditId, full) {
  if (!state.accountId) {
    showGlobalNotice(t('ui.pickDebitAccount'));
    return;
  }
  try {
    const credit = await payCredit({ creditId, accountId: state.accountId, full });
    state.accounts = await getAccounts();
    state.activeCredits = await getActiveCredits();
    await refreshNotificationsBadge();
    showGlobalNotice(credit.status === 'PAID' ? t('ui.loanRepaid') : t('ui.loanPaymentDone'));
  } catch (err) {
    showGlobalNotice(err.message || 'Error');
  }
  renderPage();
}

function bindEvents() {
  rootEl.querySelectorAll('[data-credit-pay]').forEach((btn) => {
    btn.addEventListener('click', () => payOnCredit(btn.getAttribute('data-credit-pay'), false));
  });
  rootEl.querySelectorAll('[data-credit-payoff]').forEach((btn) => {
    btn.addEventListener('click', () => payOnCredit(btn.getAttribute('data-credit-payoff'), true));
  });
  rootEl.querySelectorAll('[data-prog-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedProgram = findProgramById(btn.getAttribute('data-prog-id'));
      state.error = '';
      renderPage();
    });
  });

  const amtInput = document.getElementById('credit-amount-input');
  const monthsInput = document.getElementById('credit-months-input');

  amtInput?.addEventListener('input', (e) => {
    state.amount = Math.max(0, Number(e.target.value) || 0);
    updatePreviewDom();
  });

  monthsInput?.addEventListener('input', (e) => {
    state.months = Math.max(1, Number(e.target.value) || 1);
    updatePreviewDom();
  });

  rootEl.querySelectorAll('[data-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.amount = Number(btn.getAttribute('data-amt'));
      if (amtInput) amtInput.value = String(state.amount);
      updatePreviewDom();
    });
  });

  rootEl.querySelectorAll('[data-months]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.months = Number(btn.getAttribute('data-months'));
      if (monthsInput) monthsInput.value = String(state.months);
      updatePreviewDom();
    });
  });

  document.getElementById('credit-account-select')?.addEventListener('change', (e) => {
    state.accountId = Number(e.target.value);
  });

  document.getElementById('credit-apply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    state.error = '';
    state.submitting = true;
    renderPage();

    try {
      const credit = await applyForCredit({
        programId: state.selectedProgram.id,
        programName: state.selectedProgram.name,
        rate: state.selectedProgram.rate,
        amount: state.amount,
        months: state.months,
        accountId: state.accountId,
      });
      state.accounts = await getAccounts();
      state.activeCredits = await getActiveCredits();
      await refreshNotificationsBadge();
      showGlobalNotice(
        t('credits.noticeApproved', {
          name: translateDynamic(credit.programName),
          amount: formatMoney(credit.principal),
        })
      );
    } catch (err) {
      state.error = err.message || 'Error';
    } finally {
      state.submitting = false;
      renderPage();
    }
  });
}

async function init() {
  renderShell({
    activeNavId: 'credits',
    user: { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
  });
  renderLoading();
  try {
    const [user, accounts, programs, activeCredits] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getCreditPrograms(),
      getActiveCredits(),
    ]);
    state.user = user;
    state.accounts = accounts;
    state.programs = programs;
    state.activeCredits = activeCredits;
    state.accountId = accounts[0]?.id || null;

    const params = new URLSearchParams(window.location.search);
    const paramProg = params.get('program');
    state.selectedProgram = findProgramById(paramProg || 'refinance-promo');

    state.loading = false;
    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
