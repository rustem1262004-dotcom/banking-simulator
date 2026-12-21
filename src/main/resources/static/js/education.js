import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { t, translateDynamic } from './i18n.js';
import {
  getCurrentUser,
  getAccounts,
  getEducationContracts,
  payEducationContract,
} from './api.js';
import { formatMoney, escapeHtml } from './utils.js';

const rootEl = document.getElementById('education-content-root');

const state = {
  user: null,
  accounts: [],
  contracts: [],
  selectedContractId: null,
  accountId: null,
  amount: '25000',
  loading: true,
  submitting: false,
  error: '',
};

function renderPage() {
  document.title = t('education.pageTitle');
  renderShell({
    activeNavId: 'education',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (state.loading) {
    rootEl.innerHTML = `<div class="orda-card orda-skeleton" style="height:240px;"></div>`;
    return;
  }

  const activeContract =
    state.contracts.find((c) => c.id === Number(state.selectedContractId)) || state.contracts[0] || null;
  if (activeContract) state.selectedContractId = activeContract.id;
  const remaining = activeContract
    ? Math.max(0, Number(activeContract.totalFee) - Number(activeContract.paidAmount))
    : 0;
  const previewBonus = (Number(state.amount) || 0) * 0.05;

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('education.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('education.subtitle'))}</p>
        </div>
      </div>
      <span class="orda-pill orda-pill--gold">${escapeHtml(t('education.cashbackPill'))}</span>
    </div>

    <div class="orda-promo-banner" style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;">
      <div>
        <span class="orda-pill orda-pill--gold" style="margin-bottom:8px;">${escapeHtml(t('education.promoTag'))}</span>
        <h2 style="margin:4px 0 6px;font-size:22px;font-weight:700;">${escapeHtml(t('education.promoTitle'))}</h2>
        <p style="margin:0;font-size:13.5px;color:rgba(255,255,255,0.84);max-width:620px;">
          ${escapeHtml(t('education.promoDesc'))}
        </p>
      </div>
      <a href="/bonuses.html" class="orda-btn-gold">${escapeHtml(t('education.myBonusesBtn'))}</a>
    </div>

    <div class="orda-grid-2" style="margin-bottom:24px;">
      <div style="display:flex;flex-direction:column;gap:16px;">
        ${
          state.contracts.length === 0
            ? `<div class="orda-card"><div class="orda-empty-state"><h4>${escapeHtml(t('common.noData'))}</h4></div></div>`
            : state.contracts
                .map((c) => {
                  const pct = Math.min(100, Math.round((Number(c.paidAmount) / Math.max(1, Number(c.totalFee))) * 100));
                  const rem = Math.max(0, Number(c.totalFee) - Number(c.paidAmount));
                  const isPaid = c.status === 'PAID' || rem <= 0;
                  const isSelected = activeContract && activeContract.id === c.id;
                  return `
                    <article class="orda-card ${isSelected ? 'is-selected' : ''}" style="${isSelected ? 'border:1.5px solid var(--orda-blue);' : ''}">
                      <div class="orda-card-head">
                        <div>
                          <h3 style="margin:0;font-size:16.5px;font-weight:700;">${escapeHtml(translateDynamic(c.institution))}</h3>
                          <div style="font-size:12.5px;color:var(--orda-text-muted);margin-top:3px;">
                            ${escapeHtml(t('education.contractWord'))} ${escapeHtml(c.contractNumber)} · ${escapeHtml(translateDynamic(c.semesterLabel))}
                          </div>
                        </div>
                        <span class="orda-pill ${isPaid ? 'orda-pill--success' : 'orda-pill--pending'}">
                          ${escapeHtml(isPaid ? t('education.paidFull') : t('education.paidPartial'))}
                        </span>
                      </div>

                      <div class="orda-budget-row">
                        <span>${escapeHtml(t('education.paidLabel'))} <strong class="tabular">${formatMoney(c.paidAmount)}</strong></span>
                        <span class="tabular">${escapeHtml(t('education.costLabel'))}: <strong>${formatMoney(c.totalFee)}</strong> (${pct}%)</span>
                      </div>
                      <div class="orda-budget-bar" style="height:8px;margin-bottom:14px;">
                        <div class="orda-budget-fill" style="width:${pct}%;${isPaid ? 'background:var(--orda-success);' : ''}"></div>
                      </div>

                      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                        <div style="font-size:12.5px;color:var(--orda-text-secondary);">
                          ${isPaid ? escapeHtml(t('education.noDebt')) : `${escapeHtml(t('education.dueTo'))} ${escapeHtml(c.dueDate)}: <strong class="tabular">${formatMoney(rem)}</strong>`}
                        </div>
                        ${
                          isPaid
                            ? `<span class="orda-pill orda-pill--success">${escapeHtml(t('education.closedPill'))}</span>`
                            : `<button type="button" class="orda-btn-secondary" data-select-contract="${c.id}">${escapeHtml(t('education.selectPayBtn'))}</button>`
                        }
                      </div>
                    </article>
                  `;
                })
                .join('')
        }
      </div>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('education.payFormTitle'))}</h2>
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('education.noFeePill'))}</span>
        </div>

        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

        <form id="edu-pay-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="edu-contract-select">${escapeHtml(t('education.contractLabel'))}</label>
            <select class="orda-select" id="edu-contract-select">
              ${state.contracts
                .map(
                  (c) =>
                    `<option value="${c.id}" ${activeContract && activeContract.id === c.id ? 'selected' : ''}>${escapeHtml(c.contractNumber)} · ${escapeHtml(translateDynamic(c.institution))}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="orda-field">
            <label class="orda-label" for="edu-account-select">${escapeHtml(t('education.accountLabel'))}</label>
            <select class="orda-select" id="edu-account-select">
              ${state.accounts
                .map(
                  (a) =>
                    `<option value="${a.id}" ${Number(state.accountId) === a.id ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="orda-field">
            <label class="orda-label" for="edu-amount-input">
              <span>${escapeHtml(t('education.amountLabel'))}</span>
              <span class="orda-label-hint">${escapeHtml(t('education.remainingHint'))}: ${formatMoney(remaining)}</span>
            </label>
            <input type="number" class="orda-input tabular" id="edu-amount-input" min="100" step="100" value="${escapeHtml(state.amount)}" />
            <div class="orda-amount-chips">
              ${remaining > 0 ? `<button type="button" class="orda-chip" data-edu-amt="${remaining}">${escapeHtml(t('education.allRemainingBtn'))} (${formatMoney(remaining)})</button>` : ''}
              <button type="button" class="orda-chip" data-edu-amt="25000">25 000 ₸</button>
              <button type="button" class="orda-chip" data-edu-amt="50000">50 000 ₸</button>
            </div>
          </div>

          <div class="orda-gold-callout" style="margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;">
            <span>${escapeHtml(t('education.bonusPreviewLabel'))}</span>
            <strong class="tabular" id="edu-bonus-preview">+${formatMoney(previewBonus, 'Б')}</strong>
          </div>

          <button type="submit" class="orda-btn-primary" id="edu-submit-btn" ${state.submitting || !activeContract ? 'disabled' : ''}>
            ${escapeHtml(state.submitting ? t('education.submittingBtn') : t('education.submitBtn'))}
          </button>
        </form>
      </section>
    </div>

    <section class="orda-grid-3">
      <div class="orda-card">
        <span class="orda-pill orda-pill--blue" style="margin-bottom:10px;">${escapeHtml(t('education.tip1Badge'))}</span>
        <h3 style="margin:0 0 8px;font-size:16px;font-weight:700;">${escapeHtml(t('education.tip1Title'))}</h3>
        <p style="margin:0;font-size:13px;color:var(--orda-text-secondary);">
          ${escapeHtml(t('education.tip1Desc'))}
        </p>
      </div>
      <div class="orda-card">
        <span class="orda-pill orda-pill--gold" style="margin-bottom:10px;">${escapeHtml(t('education.tip2Badge'))}</span>
        <h3 style="margin:0 0 8px;font-size:16px;font-weight:700;">${escapeHtml(t('education.tip2Title'))}</h3>
        <p style="margin:0 0 12px;font-size:13px;color:var(--orda-text-secondary);">
          ${escapeHtml(t('education.tip2Desc'))}
        </p>
        <a href="/savings.html" class="orda-link-more">${escapeHtml(t('education.tip2Link'))}</a>
      </div>
      <div class="orda-card">
        <span class="orda-pill orda-pill--success" style="margin-bottom:10px;">${escapeHtml(t('education.tip3Badge'))}</span>
        <h3 style="margin:0 0 8px;font-size:16px;font-weight:700;">${escapeHtml(t('education.tip3Title'))}</h3>
        <p style="margin:0 0 12px;font-size:13px;color:var(--orda-text-secondary);">
          ${escapeHtml(t('education.tip3Desc'))}
        </p>
        <a href="/credits.html?program=student-edu" class="orda-link-more">${escapeHtml(t('education.tip3Link'))}</a>
      </div>
    </section>
  `;

  bindEvents();
}

function bindEvents() {
  rootEl.querySelectorAll('[data-select-contract]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedContractId = Number(btn.getAttribute('data-select-contract'));
      state.error = '';
      renderPage();
    });
  });

  document.getElementById('edu-contract-select')?.addEventListener('change', (e) => {
    state.selectedContractId = Number(e.target.value);
    renderPage();
  });

  document.getElementById('edu-account-select')?.addEventListener('change', (e) => {
    state.accountId = Number(e.target.value);
  });

  const amtInput = document.getElementById('edu-amount-input');
  amtInput?.addEventListener('input', (e) => {
    state.amount = e.target.value;
    const bonusEl = document.getElementById('edu-bonus-preview');
    if (bonusEl) bonusEl.textContent = `+${formatMoney((Number(state.amount) || 0) * 0.05, 'Б')}`;
  });

  rootEl.querySelectorAll('[data-edu-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.amount = btn.getAttribute('data-edu-amt');
      if (amtInput) amtInput.value = state.amount;
      const bonusEl = document.getElementById('edu-bonus-preview');
      if (bonusEl) bonusEl.textContent = `+${formatMoney((Number(state.amount) || 0) * 0.05, 'Б')}`;
    });
  });

  document.getElementById('edu-pay-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.submitting) return;
    state.error = '';
    state.submitting = true;
    renderPage();

    try {
      const res = await payEducationContract({
        contractId: state.selectedContractId,
        accountId: state.accountId,
        amount: state.amount,
      });
      state.accounts = await getAccounts();
      state.contracts = await getEducationContracts();
      await refreshNotificationsBadge();
      showGlobalNotice(t('education.noticePaid', { amount: formatMoney(res.bonusEarned, 'Б') }));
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
    activeNavId: 'education',
    user: { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: () => renderPage(),
  });
  try {
    const [user, accounts, contracts] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getEducationContracts(),
    ]);
    state.user = user;
    state.accounts = accounts;
    state.contracts = contracts;
    state.accountId = accounts[0]?.id || null;
    state.selectedContractId = contracts[0]?.id || null;
    state.loading = false;

    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
