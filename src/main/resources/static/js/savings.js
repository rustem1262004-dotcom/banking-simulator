import { chartPalette } from './theme.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { t, translateDynamic, getLang } from './i18n.js';
import {
  getCurrentUser,
  getAccounts,
  getDepositProducts,
  getSavingsAccounts,
  getSavingsGoals,
  openDeposit,
  transferSavings,
  createSavingsGoal,
  topUpSavingsGoal,
} from './api.js';
import { formatMoney, escapeHtml } from './utils.js';

const rootEl = document.getElementById('savings-content-root');
const modalBackdrop = document.getElementById('savings-modal-backdrop');
const modalContent = document.getElementById('savings-modal-content');

const CANONICAL_GOAL_CATS = ['Образование', 'Техника и учёба', 'Финансовая подушка', 'Путешествие'];

const state = {
  user: null,
  accounts: [],
  products: [],
  savingsAccounts: [],
  goals: [],
  activeTab: 'overview',
  selectedProductId: 'orda-accumulative',
  sourceAccountId: null,
  depositAmount: '50000',
  depositMonths: 12,
  monthlyAutoTopUp: '15000',
  loading: true,
  submitting: false,
  error: '',
  chartInstance: null,
};

function closeModal() {
  modalBackdrop.classList.remove('is-open');
}

modalBackdrop?.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

function computeDepositProjection(initial, monthlyTopUp, annualRate, months) {
  const rateMonthly = Number(annualRate) / 100 / 12;
  let balance = Number(initial) || 0;
  let contributed = balance;
  const labels = [t('savings.startLabel')];
  const totalSeries = [Math.round(balance)];
  const contributedSeries = [Math.round(contributed)];
  const mShort = t('credits.monthsShort');

  for (let m = 1; m <= months; m++) {
    balance = (balance + (Number(monthlyTopUp) || 0)) * (1 + rateMonthly);
    contributed += Number(monthlyTopUp) || 0;
    labels.push(`${m} ${mShort}`);
    totalSeries.push(Math.round(balance));
    contributedSeries.push(Math.round(contributed));
  }
  return {
    labels,
    totalSeries,
    contributedSeries,
    finalBalance: balance,
    totalContributed: contributed,
    interestEarned: Math.max(0, balance - contributed),
  };
}

function renderYieldChart() {
  const canvas = document.getElementById('savings-yield-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;
  if (state.chartInstance) {
    state.chartInstance.destroy();
    state.chartInstance = null;
  }

  const prod = state.products.find((p) => p.id === state.selectedProductId) || state.products[0];
  if (!prod) return;

  const proj = computeDepositProjection(
    state.depositAmount,
    state.monthlyAutoTopUp,
    prod.annualRate,
    Number(state.depositMonths) || 12
  );

  const summaryFinal = document.getElementById('sav-proj-final');
  const summaryInterest = document.getElementById('sav-proj-interest');
  if (summaryFinal) summaryFinal.textContent = formatMoney(proj.finalBalance);
  if (summaryInterest) summaryInterest.textContent = formatMoney(proj.interestEarned, '₸', true);

  const locale = getLang() === 'kk' ? 'kk-KZ' : getLang() === 'en' ? 'en-US' : 'ru-RU';

  state.chartInstance = new window.Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: proj.labels,
      datasets: [
        {
          label: t('savings.chartTotal'),
          data: proj.totalSeries,
          borderColor: chartPalette()[0],
          backgroundColor: 'rgba(35, 71, 214, 0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 2,
        },
        {
          label: t('savings.chartContrib'),
          data: proj.contributedSeries,
          borderColor: '#E8B04A',
          borderDash: [5, 5],
          fill: false,
          tension: 0.3,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.raw)}`,
          },
        },
      },
      scales: {
        y: {
          ticks: {
            callback: (val) => `${Number(val).toLocaleString(locale)} ₸`,
          },
        },
      },
    },
  });
}

function openTransferModal(savingsAcc, direction) {
  const isTopUp = direction === 'TOP_UP';
  modalContent.innerHTML = `
    <div class="orda-modal-head">
      <h3 class="orda-modal-title">${escapeHtml(isTopUp ? t('savings.modalTopupTitle') : t('savings.modalWithdrawTitle'))}</h3>
      <button type="button" class="orda-btn-secondary" id="sav-modal-close" style="height:34px;padding:0 12px;">✕</button>
    </div>
    <div style="font-size:13.5px;color:var(--orda-text-secondary);margin-bottom:14px;">
      ${escapeHtml(t('savings.modalDepositWord'))}: <strong style="color:var(--orda-text);">${escapeHtml(translateDynamic(savingsAcc.name))}</strong> (${escapeHtml(savingsAcc.accountNumber)})<br/>
      ${escapeHtml(t('savings.modalDepositBalance'))}: <strong class="tabular">${formatMoney(savingsAcc.balance)}</strong>
    </div>
    <div id="sav-modal-error"></div>
    <div class="orda-field">
      <label class="orda-label" for="sav-modal-chk">${escapeHtml(isTopUp ? t('savings.modalDebitAcc') : t('savings.modalCreditAcc'))}</label>
      <select class="orda-select" id="sav-modal-chk">
        ${state.accounts
          .map(
            (a) =>
              `<option value="${a.id}">${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
          )
          .join('')}
      </select>
    </div>
    <div class="orda-field">
      <label class="orda-label" for="sav-modal-amount">${escapeHtml(t('savings.modalAmountLabel'))}</label>
      <input type="number" class="orda-input tabular" id="sav-modal-amount" min="1" step="0.01" placeholder="10000" value="5000" />
    </div>
    <button type="button" class="orda-btn-primary" id="sav-modal-submit">
      ${escapeHtml(isTopUp ? t('savings.modalSubmitTopup') : t('savings.modalSubmitWithdraw'))}
    </button>
  `;
  modalBackdrop.classList.add('is-open');

  document.getElementById('sav-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('sav-modal-submit')?.addEventListener('click', async () => {
    const btn = document.getElementById('sav-modal-submit');
    const errBox = document.getElementById('sav-modal-error');
    const checkingAccountId = document.getElementById('sav-modal-chk').value;
    const amount = document.getElementById('sav-modal-amount').value;
    btn.disabled = true;
    errBox.innerHTML = '';

    try {
      await transferSavings({ savingsId: savingsAcc.id, checkingAccountId, amount, direction });
      state.accounts = await getAccounts();
      state.savingsAccounts = await getSavingsAccounts();
      closeModal();
      await refreshNotificationsBadge();
      showGlobalNotice(isTopUp ? t('savings.noticeTopupDone') : t('savings.noticeWithdrawDone'));
      renderPage();
    } catch (err) {
      errBox.innerHTML = `<div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div>`;
      btn.disabled = false;
    }
  });
}

function openGoalTopUpModal(goal) {
  modalContent.innerHTML = `
    <div class="orda-modal-head">
      <h3 class="orda-modal-title">${escapeHtml(t('savings.modalGoalTopupTitle'))}</h3>
      <button type="button" class="orda-btn-secondary" id="goal-modal-close" style="height:34px;padding:0 12px;">✕</button>
    </div>
    <div style="font-size:13.5px;color:var(--orda-text-secondary);margin-bottom:14px;">
      ${escapeHtml(t('savings.modalGoalWord'))}: <strong style="color:var(--orda-text);">${escapeHtml(translateDynamic(goal.title))}</strong><br/>
      ${escapeHtml(t('savings.accumulated'))}: <strong class="tabular">${formatMoney(goal.currentAmount)}</strong> / ${formatMoney(goal.targetAmount)}
    </div>
    <div id="goal-modal-error"></div>
    <div class="orda-field">
      <label class="orda-label" for="goal-modal-chk">${escapeHtml(t('savings.modalDebitAcc'))}</label>
      <select class="orda-select" id="goal-modal-chk">
        ${state.accounts
          .map(
            (a) =>
              `<option value="${a.id}">${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
          )
          .join('')}
      </select>
    </div>
    <div class="orda-field">
      <label class="orda-label" for="goal-modal-amount">${escapeHtml(t('savings.modalAmountLabel'))}</label>
      <input type="number" class="orda-input tabular" id="goal-modal-amount" min="100" step="100" value="10000" />
    </div>
    <button type="button" class="orda-btn-primary" id="goal-modal-submit">${escapeHtml(t('savings.modalSubmitGoal'))}</button>
  `;
  modalBackdrop.classList.add('is-open');

  document.getElementById('goal-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('goal-modal-submit')?.addEventListener('click', async () => {
    const btn = document.getElementById('goal-modal-submit');
    const errBox = document.getElementById('goal-modal-error');
    const checkingAccountId = document.getElementById('goal-modal-chk').value;
    const amount = document.getElementById('goal-modal-amount').value;
    btn.disabled = true;
    errBox.innerHTML = '';

    try {
      await topUpSavingsGoal({ goalId: goal.id, checkingAccountId, amount });
      state.accounts = await getAccounts();
      state.goals = await getSavingsGoals();
      closeModal();
      await refreshNotificationsBadge();
      showGlobalNotice(
        t('savings.noticeGoalTopupDone', {
          title: translateDynamic(goal.title),
          amount: formatMoney(amount),
        })
      );
      renderPage();
    } catch (err) {
      errBox.innerHTML = `<div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div>`;
      btn.disabled = false;
    }
  });
}

function renderOverviewTab() {
  if (state.savingsAccounts.length === 0) {
    return `
      <div class="orda-card">
        <div class="orda-empty-state">
          <h4>${escapeHtml(t('savings.emptyTitle'))}</h4>
          <p>${escapeHtml(t('savings.emptyDesc'))}</p>
          <button type="button" class="orda-btn-primary" style="width:auto;" id="sav-go-open-btn">${escapeHtml(t('savings.openFirstBtn'))}</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="orda-grid-2">
      ${state.savingsAccounts
        .map(
          (s) => `
          <article class="orda-card">
            <div class="orda-card-head">
              <div>
                <h3 style="margin:0;font-size:18px;font-weight:700;">${escapeHtml(translateDynamic(s.name))}</h3>
                <div style="font-size:12.5px;color:var(--orda-text-muted);margin-top:3px;">${escapeHtml(t('common.account'))} ${escapeHtml(s.accountNumber)}</div>
              </div>
              <span class="orda-pill orda-pill--gold">${escapeHtml(s.annualRate)}${escapeHtml(t('credits.annualRateSuffix'))}</span>
            </div>

            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:14px;">
              <div>
                <div style="font-size:12px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.currentBalance'))}</div>
                <div class="tabular" style="font-size:28px;font-weight:700;color:var(--orda-text);margin-top:2px;">${formatMoney(s.balance)}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:12px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.accruedIncome'))}</div>
                <div class="tabular" style="font-size:15px;font-weight:700;color:var(--orda-success);margin-top:2px;">${formatMoney(s.accruedInterest, '₸', true)}</div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px;flex-wrap:wrap;">
              <span class="orda-pill orda-pill--success">${escapeHtml(t('common.active'))}</span>
              <span class="orda-pill orda-pill--blue">${s.termMonths ? escapeHtml(t('savings.termFixed', { m: s.termMonths })) : escapeHtml(t('savings.termFlexible'))}</span>
              <span class="orda-pill ${s.canPartialWithdraw ? 'orda-pill--blue' : 'orda-pill--pending'}">
                ${escapeHtml(s.canPartialWithdraw ? t('savings.withdrawAllowed') : t('savings.withdrawLocked'))}
              </span>
            </div>

            <div style="display:flex;gap:10px;">
              <button type="button" class="orda-btn-primary" style="height:44px;flex:1;" data-sav-topup="${s.id}">${escapeHtml(t('savings.topupBtn'))}</button>
              <button type="button" class="orda-btn-secondary" style="flex:1;" data-sav-withdraw="${s.id}" ${!s.canPartialWithdraw ? `disabled title="${escapeHtml(t('savings.lockedTitle'))}"` : ''}>
                ${escapeHtml(t('savings.withdrawBtn'))}
              </button>
            </div>
          </article>
        `
        )
        .join('')}
    </div>
  `;
}

function renderOpenDepositTab() {
  const prod = state.products.find((p) => p.id === state.selectedProductId) || state.products[0];
  const proj = computeDepositProjection(
    state.depositAmount,
    state.monthlyAutoTopUp,
    prod?.annualRate || 13.5,
    state.depositMonths
  );

  return `
    <div class="orda-grid-2">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('savings.chooseProdTitle'))}</h2>

        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
          ${state.products
            .map((p) => {
              const selected = p.id === state.selectedProductId;
              return `
                <button type="button" class="orda-account-item ${selected ? 'is-selected' : ''}" data-prod-select="${escapeHtml(p.id)}" style="text-align:left;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                    <strong style="font-size:15px;">${escapeHtml(translateDynamic(p.name))}</strong>
                    <span class="orda-pill orda-pill--gold">${escapeHtml(p.annualRate)}${escapeHtml(t('credits.annualRateSuffix'))}</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:5px;">${escapeHtml(translateDynamic(p.shortDesc))}</div>
                  <div style="font-size:12px;color:var(--orda-text-muted);margin-top:6px;">
                    ${escapeHtml(t('savings.minAmountLabel'))}: ${formatMoney(p.minAmount)} · ${escapeHtml(p.canPartialWithdraw ? t('savings.withdrawAllowed') : t('savings.withdrawLocked'))}
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>

        <form id="open-deposit-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="dep-source-account">${escapeHtml(t('savings.firstAccLabel'))}</label>
            <select class="orda-select" id="dep-source-account">
              ${state.accounts
                .map(
                  (a) =>
                    `<option value="${a.id}" ${Number(state.sourceAccountId) === a.id ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="orda-grid-2" style="gap:12px;">
            <div class="orda-field">
              <label class="orda-label" for="dep-amount-input">${escapeHtml(t('savings.firstAmountLabel'))}</label>
              <input type="number" class="orda-input tabular" id="dep-amount-input" min="1000" step="1000" value="${escapeHtml(state.depositAmount)}" />
            </div>
            <div class="orda-field">
              <label class="orda-label" for="dep-months-select">${escapeHtml(t('savings.termSelectLabel'))}</label>
              <select class="orda-select" id="dep-months-select">
                ${[3, 6, 12, 24]
                  .map((m) => `<option value="${m}" ${Number(state.depositMonths) === m ? 'selected' : ''}>${m} ${escapeHtml(t('savings.monthsSuffix'))}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <button type="submit" class="orda-btn-primary" id="open-deposit-submit" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(state.submitting ? t('savings.openSubmittingBtn') : t('savings.openSubmitBtn'))}
          </button>
        </form>
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('savings.yieldCalcTitle'))}</h2>
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('savings.capitalizationBadge'))}</span>
        </div>

        <div class="orda-field">
          <label class="orda-label" for="dep-monthly-topup">${escapeHtml(t('savings.monthlyTopupLabel'))}</label>
          <input type="number" class="orda-input tabular" id="dep-monthly-topup" min="0" step="5000" value="${escapeHtml(state.monthlyAutoTopUp)}" />
        </div>

        <div class="orda-gold-callout" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px;">
          <div>
            <div style="font-size:12px;">${escapeHtml(t('savings.byEndTerm'))}</div>
            <div class="tabular" id="sav-proj-final" style="font-size:20px;font-weight:700;color:var(--orda-text);">${formatMoney(proj.finalBalance)}</div>
          </div>
          <div>
            <div style="font-size:12px;">${escapeHtml(t('savings.interestIncome'))}</div>
            <div class="tabular" id="sav-proj-interest" style="font-size:20px;font-weight:700;color:var(--orda-success);">${formatMoney(proj.interestEarned, '₸', true)}</div>
          </div>
        </div>

        <div style="height:260px;position:relative;">
          <canvas id="savings-yield-chart"></canvas>
        </div>
      </section>
    </div>
  `;
}

function renderGoalsTab() {
  const goalCatLabels = t('savings.goalCats');

  return `
    <div class="orda-grid-2">
      <div style="display:flex;flex-direction:column;gap:16px;">
        ${
          state.goals.length === 0
            ? `<div class="orda-card"><div class="orda-empty-state"><h4>${escapeHtml(t('savings.emptyGoalsTitle'))}</h4><p>${escapeHtml(t('savings.emptyGoalsDesc'))}</p></div></div>`
            : state.goals
                .map((g) => {
                  const pct = Math.min(100, Math.round((Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 100));
                  const left = Math.max(0, Number(g.targetAmount) - Number(g.currentAmount));
                  return `
                    <article class="orda-card">
                      <div class="orda-card-head">
                        <div>
                          <h3 style="margin:0;font-size:17px;font-weight:700;">${escapeHtml(translateDynamic(g.title))}</h3>
                          <div style="font-size:12px;color:var(--orda-text-muted);margin-top:2px;">${escapeHtml(t('savings.goalBoxLabel'))} ${escapeHtml(g.accountNumber)} · ${escapeHtml(g.annualRate)}%</div>
                        </div>
                        <span class="orda-pill orda-pill--gold">${escapeHtml(translateDynamic(g.category))}</span>
                      </div>

                      <div class="orda-budget-row">
                        <span>${escapeHtml(t('savings.accumulated'))} <strong class="tabular">${formatMoney(g.currentAmount)}</strong></span>
                        <span class="tabular">${escapeHtml(t('savings.targetLabel'))}: <strong>${formatMoney(g.targetAmount)}</strong> (${pct}%)</span>
                      </div>
                      <div class="orda-budget-bar" style="height:8px;margin-bottom:12px;">
                        <div class="orda-budget-fill" style="width:${pct}%;"></div>
                      </div>

                      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                        <span style="font-size:12.5px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.leftLabel'))}: <strong class="tabular">${formatMoney(left)}</strong></span>
                        <button type="button" class="orda-btn-secondary" data-goal-topup="${g.id}">${escapeHtml(t('savings.topupGoalBtn'))}</button>
                      </div>
                    </article>
                  `;
                })
                .join('')
        }
      </div>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('savings.createGoalTitle'))}</h2>
        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}
        <form id="create-goal-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="goal-title-input">${escapeHtml(t('savings.goalNameLabel'))}</label>
            <input type="text" class="orda-input" id="goal-title-input" placeholder="${escapeHtml(t('savings.goalNamePlaceholder'))}" required />
          </div>
          <div class="orda-field">
            <label class="orda-label" for="goal-cat-select">${escapeHtml(t('savings.goalCatLabel'))}</label>
            <select class="orda-select" id="goal-cat-select">
              ${CANONICAL_GOAL_CATS.map((val, idx) => {
                const label = Array.isArray(goalCatLabels) && goalCatLabels[idx] ? goalCatLabels[idx] : translateDynamic(val);
                return `<option value="${escapeHtml(val)}">${escapeHtml(label)}</option>`;
              }).join('')}
            </select>
          </div>
          <div class="orda-field">
            <label class="orda-label" for="goal-target-input">${escapeHtml(t('savings.goalTargetLabel'))}</label>
            <input type="number" class="orda-input tabular" id="goal-target-input" min="1000" step="1000" value="250000" />
          </div>
          <button type="submit" class="orda-btn-primary" id="create-goal-submit" ${state.submitting ? 'disabled' : ''}>
            ${escapeHtml(state.submitting ? t('savings.creatingGoalBtn') : t('savings.createGoalBtn'))}
          </button>
        </form>
      </section>
    </div>
  `;
}

function renderPage() {
  document.title = t('savings.pageTitle');
  renderShell({
    activeNavId: 'savings',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (state.loading) {
    rootEl.innerHTML = `<div class="orda-card orda-skeleton" style="height:260px;"></div>`;
    return;
  }

  const totalDeposits = state.savingsAccounts.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalInterest = state.savingsAccounts.reduce((s, a) => s + Number(a.accruedInterest || 0), 0);
  const totalGoals = state.goals.reduce((s, g) => s + Number(g.currentAmount || 0), 0);

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('savings.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('savings.subtitle'))}</p>
        </div>
      </div>

      <div class="orda-tabs" role="tablist">
        <button type="button" class="orda-tab-btn ${state.activeTab === 'overview' ? 'is-active' : ''}" data-tab="overview">${escapeHtml(t('savings.tabOverview'))}</button>
        <button type="button" class="orda-tab-btn ${state.activeTab === 'open' ? 'is-active' : ''}" data-tab="open">${escapeHtml(t('savings.tabOpen'))}</button>
        <button type="button" class="orda-tab-btn ${state.activeTab === 'goals' ? 'is-active' : ''}" data-tab="goals">${escapeHtml(t('savings.tabGoals'))}</button>
      </div>
    </div>

    <div class="orda-grid-3" style="margin-bottom:22px;">
      <div class="orda-card">
        <div style="font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.statDeposits'))}</div>
        <div class="tabular" style="font-size:26px;font-weight:700;margin-top:6px;">${formatMoney(totalDeposits)}</div>
        <div style="font-size:12.5px;color:var(--orda-text-muted);margin-top:4px;">${escapeHtml(t('savings.statDepositsSub', { count: state.savingsAccounts.length }))}</div>
      </div>
      <div class="orda-card">
        <div style="font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.statInterest'))}</div>
        <div class="tabular" style="font-size:26px;font-weight:700;color:var(--orda-success);margin-top:6px;">${formatMoney(totalInterest, '₸', true)}</div>
        <div style="font-size:12.5px;color:var(--orda-text-muted);margin-top:4px;">${escapeHtml(t('savings.statInterestSub'))}</div>
      </div>
      <div class="orda-card">
        <div style="font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('savings.statGoals'))}</div>
        <div class="tabular" style="font-size:26px;font-weight:700;color:var(--orda-blue);margin-top:6px;">${formatMoney(totalGoals)}</div>
        <div style="font-size:12.5px;color:var(--orda-text-muted);margin-top:4px;">${escapeHtml(t('savings.statGoalsSub', { count: state.goals.length }))}</div>
      </div>
    </div>

    ${
      state.activeTab === 'overview'
        ? renderOverviewTab()
        : state.activeTab === 'open'
        ? renderOpenDepositTab()
        : renderGoalsTab()
    }
  `;

  bindEvents();
  if (state.activeTab === 'open') renderYieldChart();
}

function bindEvents() {
  rootEl.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.getAttribute('data-tab');
      state.error = '';
      renderPage();
    });
  });

  document.getElementById('sav-go-open-btn')?.addEventListener('click', () => {
    state.activeTab = 'open';
    renderPage();
  });

  rootEl.querySelectorAll('[data-sav-topup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.savingsAccounts.find((x) => x.id === Number(btn.getAttribute('data-sav-topup')));
      if (s) openTransferModal(s, 'TOP_UP');
    });
  });

  rootEl.querySelectorAll('[data-sav-withdraw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.savingsAccounts.find((x) => x.id === Number(btn.getAttribute('data-sav-withdraw')));
      if (s) openTransferModal(s, 'WITHDRAW');
    });
  });

  rootEl.querySelectorAll('[data-prod-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedProductId = btn.getAttribute('data-prod-select');
      state.error = '';
      renderPage();
    });
  });

  document.getElementById('dep-source-account')?.addEventListener('change', (e) => {
    state.sourceAccountId = Number(e.target.value);
  });
  document.getElementById('dep-amount-input')?.addEventListener('input', (e) => {
    state.depositAmount = e.target.value;
    renderYieldChart();
  });
  document.getElementById('dep-months-select')?.addEventListener('change', (e) => {
    state.depositMonths = Number(e.target.value);
    renderYieldChart();
  });
  document.getElementById('dep-monthly-topup')?.addEventListener('input', (e) => {
    state.monthlyAutoTopUp = e.target.value;
    renderYieldChart();
  });

  document.getElementById('open-deposit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    state.error = '';
    state.submitting = true;
    renderPage();

    try {
      const sav = await openDeposit({
        productId: state.selectedProductId,
        sourceAccountId: state.sourceAccountId,
        amount: state.depositAmount,
        termMonths: state.depositMonths,
      });
      state.accounts = await getAccounts();
      state.savingsAccounts = await getSavingsAccounts();
      state.activeTab = 'overview';
      await refreshNotificationsBadge();
      showGlobalNotice(t('savings.noticeOpenedDone', { name: translateDynamic(sav.name) }));
    } catch (err) {
      state.error = err.message || 'Error';
    } finally {
      state.submitting = false;
      renderPage();
    }
  });

  rootEl.querySelectorAll('[data-goal-topup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = state.goals.find((x) => x.id === Number(btn.getAttribute('data-goal-topup')));
      if (g) openGoalTopUpModal(g);
    });
  });

  document.getElementById('create-goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    const title = document.getElementById('goal-title-input').value;
    const category = document.getElementById('goal-cat-select').value;
    const targetAmount = document.getElementById('goal-target-input').value;
    state.error = '';
    state.submitting = true;
    renderPage();

    try {
      const goal = await createSavingsGoal({ title, category, targetAmount });
      state.goals = await getSavingsGoals();
      showGlobalNotice(t('savings.noticeGoalCreatedDone', { title: translateDynamic(goal.title) }));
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
    activeNavId: 'savings',
    user: { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
  });
  try {
    const [user, accounts, products, savingsAccounts, goals] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getDepositProducts(),
      getSavingsAccounts(),
      getSavingsGoals(),
    ]);
    state.user = user;
    state.accounts = accounts;
    state.products = products;
    state.savingsAccounts = savingsAccounts;
    state.goals = goals;
    state.sourceAccountId = accounts[0]?.id || null;
    state.loading = false;

    const urlTab = new URLSearchParams(window.location.search).get('tab');
    if (urlTab === 'open' || urlTab === 'goals') {
      state.activeTab = urlTab;
    }

    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
