import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { t, translateDynamic } from './i18n.js';
import {
  getCurrentUser,
  getAccounts,
  getBonusesSummary,
  toggleBonusCategory,
  redeemBonuses,
} from './api.js';
import { formatMoney, escapeHtml } from './utils.js';

const rootEl = document.getElementById('bonuses-content-root');

const state = {
  user: null,
  accounts: [],
  bonuses: null,
  accountId: null,
  loading: true,
  redeeming: false,
  error: '',
};

function renderPage() {
  document.title = t('bonuses.pageTitle');
  renderShell({
    activeNavId: 'bonuses',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (state.loading || !state.bonuses) {
    rootEl.innerHTML = `<div class="orda-card orda-skeleton" style="height:260px;"></div>`;
    return;
  }

  const b = state.bonuses;
  const canRedeem = Number(b.balanceBonuses) > 0;

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('bonuses.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('bonuses.subtitle'))}</p>
        </div>
      </div>
    </div>

    <div class="orda-grid-2" style="margin-bottom:24px;">
      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('bonuses.bonusAccountTitle'))}</h2>
          <span class="orda-pill orda-pill--gold">1 ${escapeHtml(t('ui.bonusSym'))} = 1,00 ₸</span>
        </div>

        <div style="padding:20px;border-radius:16px;background:linear-gradient(135deg,#0B193D 0%,#1B42B0 100%);color:#fff;margin-bottom:18px;">
          <div style="font-size:13px;color:rgba(255,255,255,0.78);">${escapeHtml(t('bonuses.availableLabel'))}</div>
          <div class="tabular" style="font-size:34px;font-weight:700;margin:6px 0 8px;">${formatMoney(b.balanceBonuses, 'Б')}</div>
          <div style="font-size:12.5px;color:#FCD34D;">
            ${escapeHtml(t('bonuses.monthEarned', { amount: formatMoney(b.thisMonthEarned, 'Б'), rate: b.cashbackRateDefault }))}
          </div>
        </div>

        ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

        <div class="orda-field">
          <label class="orda-label" for="bonus-account-select">${escapeHtml(t('bonuses.targetAccountLabel'))}</label>
          <select class="orda-select" id="bonus-account-select">
            ${state.accounts
              .map(
                (a) =>
                  `<option value="${a.id}" ${Number(state.accountId) === a.id ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} · ${escapeHtml(a.accountNumber)} · ${formatMoney(a.balance)}</option>`
              )
              .join('')}
          </select>
        </div>

        <button type="button" class="orda-btn-primary" id="redeem-bonuses-btn" ${!canRedeem || state.redeeming ? 'disabled' : ''}>
          ${escapeHtml(
            state.redeeming
              ? t('bonuses.redeemingBtn')
              : canRedeem
              ? t('bonuses.redeemBtn')
              : t('bonuses.noBonusesBtn')
          )}
        </button>
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('bonuses.categoriesTitle'))}</h2>
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('bonuses.thisMonthBadge'))}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${b.categories
            .map(
              (cat) => `
                <div class="orda-account-item ${cat.selected ? 'is-selected' : ''}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="font-size:14.5px;font-weight:600;color:var(--orda-text);">${escapeHtml(translateDynamic(cat.name))}</div>
                    <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">
                      ${escapeHtml(t('bonuses.cashbackHint', { rate: cat.rate }))}
                    </div>
                  </div>
                  <button type="button" class="${cat.selected ? 'orda-btn-gold' : 'orda-btn-secondary'}" style="height:36px;padding:0 14px;font-size:13px;" data-toggle-cat="${escapeHtml(cat.id)}">
                    ${escapeHtml(cat.selected ? t('bonuses.selectedBtn') : t('bonuses.selectBtn'))}
                  </button>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    </div>

    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('bonuses.offersTitle'))}</h2>
      </div>

      ${(b.offers || [])
        .map((off, idx) => {
          if (idx === 0) {
            return `
              <div class="orda-promo-banner">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
                  <div style="max-width:640px;">
                    <span class="orda-pill orda-pill--gold" style="margin-bottom:10px;">${escapeHtml(translateDynamic(off.tag))}</span>
                    <h3 style="margin:6px 0 8px;font-size:24px;font-weight:700;">${escapeHtml(translateDynamic(off.title))}</h3>
                    <p style="margin:0 0 18px;font-size:14px;color:rgba(255,255,255,0.84);">${escapeHtml(translateDynamic(off.description))}</p>
                    <div style="display:flex;gap:24px;flex-wrap:wrap;font-size:13.5px;">
                      <div>
                        <div style="color:rgba(255,255,255,0.68);font-size:12px;">${escapeHtml(t('bonuses.maxSum'))}</div>
                        <strong class="tabular" style="font-size:17px;">${formatMoney(off.maxAmount)}</strong>
                      </div>
                      <div>
                        <div style="color:rgba(255,255,255,0.68);font-size:12px;">${escapeHtml(t('bonuses.rateLabel'))}</div>
                        <strong style="font-size:17px;">${escapeHtml(off.rateRange)}</strong>
                      </div>
                      <div>
                        <div style="color:rgba(255,255,255,0.68);font-size:12px;">${escapeHtml(t('bonuses.maxTerm'))}</div>
                        <strong style="font-size:17px;">${escapeHtml(translateDynamic(off.maxTerm))}</strong>
                      </div>
                      <div>
                        <div style="color:rgba(255,255,255,0.68);font-size:12px;">${escapeHtml(t('bonuses.termsLabel'))}</div>
                        <strong style="font-size:15px;color:#FCD34D;">${escapeHtml(translateDynamic(off.gesv))}</strong>
                      </div>
                    </div>
                  </div>
                  <a href="/credits.html?program=refinance-promo" class="orda-btn-gold">${escapeHtml(t('bonuses.applyOfferBtn'))}</a>
                </div>
              </div>
            `;
          }
          return `
            <div class="orda-account-item" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
              <div>
                <span class="orda-pill orda-pill--blue" style="margin-bottom:6px;">${escapeHtml(translateDynamic(off.tag))}</span>
                <h4 style="margin:4px 0;font-size:16px;font-weight:700;">${escapeHtml(translateDynamic(off.title))}</h4>
                <p style="margin:0;font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(off.description))} · ${escapeHtml(translateDynamic(off.gesv))}</p>
              </div>
              <a href="/payments.html?category=education" class="orda-btn-secondary">${escapeHtml(t('bonuses.goPayBtn'))}</a>
            </div>
          `;
        })
        .join('')}
    </section>
  `;

  bindEvents();
}

function bindEvents() {
  document.getElementById('bonus-account-select')?.addEventListener('change', (e) => {
    state.accountId = Number(e.target.value);
  });

  rootEl.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const catId = btn.getAttribute('data-toggle-cat');
      try {
        state.bonuses = await toggleBonusCategory(catId);
        renderPage();
      } catch (err) {
        showGlobalNotice(err.message);
      }
    });
  });

  document.getElementById('redeem-bonuses-btn')?.addEventListener('click', async () => {
    if (state.redeeming) return;
    state.error = '';
    state.redeeming = true;
    renderPage();

    try {
      const res = await redeemBonuses({ accountId: state.accountId });
      state.accounts = await getAccounts();
      state.bonuses = await getBonusesSummary();
      await refreshNotificationsBadge();
      showGlobalNotice(
        t('bonuses.noticeRedeemed', {
          acc: res.accountNumber,
          amount: formatMoney(res.redeemed),
        })
      );
    } catch (err) {
      state.error = err.message || 'Error';
    } finally {
      state.redeeming = false;
      renderPage();
    }
  });
}

async function init() {
  renderShell({
    activeNavId: 'bonuses',
    user: { fullName: '', initials: '' },
    onLanguageChange: () => renderPage(),
  });
  try {
    const [user, accounts, bonuses] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getBonusesSummary(),
    ]);
    state.user = user;
    state.accounts = accounts;
    state.bonuses = bonuses;
    state.accountId = accounts[0]?.id || null;
    state.loading = false;

    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
