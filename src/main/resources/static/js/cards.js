import {
  getCurrentUser,
  getAccounts,
  getCards,
  getAllTransactions,
  getInvestState,
  openNewAccount,
  topUpAccount,
  withdrawCash,
  toggleCardFreeze,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge, ORDA_BOOK_SVG } from './layout.js';

const state = {
  user: null,
  accounts: [],
  cards: [],
  transactions: [],
  rates: { USD_KZT: 463.02, EUR_KZT: 496.17 },
  selectedAccountId: null,
  balanceHidden: false,
  cardNumberRevealed: false,
  loading: true,
  error: null,
};

function currencySym(cur) {
  if (cur === 'USD') return '$';
  if (cur === 'EUR') return '€';
  return '₸';
}

function toKztAmount(amount, cur) {
  const val = Number(amount || 0);
  if (cur === 'USD') return val * Number(state.rates?.USD_KZT || 463.02);
  if (cur === 'EUR') return val * Number(state.rates?.EUR_KZT || 496.17);
  return val;
}

async function init() {
  try {
    state.loading = true;
    renderLoading();
    const [user, accounts, cards, txs, invest] = await Promise.all([
      getCurrentUser(),
      getAccounts(),
      getCards(),
      getAllTransactions(),
      getInvestState().catch(() => null),
    ]);
    state.user = user;
    state.accounts = accounts;
    state.cards = cards;
    state.transactions = txs;
    if (invest?.rates) state.rates = invest.rates;
    if (!state.selectedAccountId && accounts[0]) {
      state.selectedAccountId = accounts[0].id;
    }
    state.loading = false;
    renderPage();
    if (window.location.hash === '#open-account') {
      openNewAccountModal();
      history.replaceState(null, '', '/cards.html');
    }
  } catch (err) {
    state.loading = false;
    state.error = err.message || 'Error';
    renderShell({ activeNavId: 'cards', user: { fullName: 'Рустем А.', initials: 'Р' }, onLanguageChange: renderPage });
    document.getElementById('cards-content-root').innerHTML = `
      <div class="orda-card">
        <div class="orda-alert orda-alert--error"><span>${escapeHtml(state.error)}</span></div>
        <button type="button" class="orda-btn-secondary" id="cards-retry">${escapeHtml(t('common.retry'))}</button>
      </div>
    `;
    document.getElementById('cards-retry')?.addEventListener('click', init);
  }
}

function renderLoading() {
  renderShell({ activeNavId: 'cards', user: { fullName: '...', initials: 'Р' }, onLanguageChange: renderPage });
  document.getElementById('cards-content-root').innerHTML = `
    <div class="orda-grid-2">
      <div class="orda-skeleton" style="height:240px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:240px; border-radius:20px;"></div>
    </div>
  `;
}

function renderPage() {
  document.title = t('cards.pageTitle');
  renderShell({
    activeNavId: 'cards',
    user: state.user || { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: renderPage,
  });

  const root = document.getElementById('cards-content-root');
  if (!root) return;

  const totalSum = state.accounts.reduce((s, a) => s + toKztAmount(a.balance, a.currency), 0).toFixed(2);
  const selectedAcc = state.accounts.find((a) => a.id === state.selectedAccountId) || state.accounts[0];
  const card =
    state.cards.find(
      (c) => Number(c.accountId) === Number(selectedAcc?.id) || c.accountNumber === selectedAcc?.accountNumber
    ) || state.cards[0];
  const isAdminBlocked = card?.status === 'BLOCKED';
  const isFrozen = card?.status === 'FROZEN' || isAdminBlocked;
  const variantClass =
    card?.variant === 'emerald'
      ? 'is-variant-emerald'
      : card?.variant === 'gold'
      ? 'is-variant-gold'
      : '';
  const cardNumberText = state.cardNumberRevealed
    ? card?.fullNumber || '•••• •••• •••• 3626'
    : card?.maskedNumber || '•••• •••• •••• 3626';

  const accountTabsHtml = state.accounts
    .map((acc) => {
      const active = acc.id === selectedAcc?.id;
      return `
        <button type="button" class="orda-tab-btn ${active ? 'is-active' : ''}" data-acc-tab="${acc.id}">
          ${escapeHtml(translateDynamic(acc.ownerLabel))}
        </button>
      `;
    })
    .join('');

  const accountItemsHtml = state.accounts
    .map((acc) => {
      const isSelected = acc.id === selectedAcc?.id;
      const accCard = state.cards.find(
        (c) => Number(c.accountId) === Number(acc.id) || c.accountNumber === acc.accountNumber
      );
      const last4 = accCard ? String(accCard.maskedNumber).slice(-4) : String(acc.accountNumber).slice(-4);
      const sym = currencySym(acc.currency);
      return `
        <div class="orda-account-item ${isSelected ? 'is-selected' : ''}" data-select-acc="${acc.id}" style="cursor:pointer;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <div style="width:44px; height:44px; border-radius:12px; background:var(--orda-navy); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; flex-shrink:0;">
                ${escapeHtml(acc.currency)}
              </div>
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:15px; color:var(--orda-text);">${escapeHtml(translateDynamic(acc.ownerLabel))}</div>
                <div style="font-size:12.5px; color:var(--orda-text-muted);">${escapeHtml(t('common.account'))} ${escapeHtml(acc.accountNumber)} · VISA •••• ${escapeHtml(last4)}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div class="tabular" style="font-weight:700; font-size:16px; color:var(--orda-text);">
                ${state.balanceHidden ? `•••••• ${sym}` : escapeHtml(formatMoney(acc.balance, sym))}
              </div>
              <span class="orda-pill ${
                accCard?.status === 'BLOCKED'
                  ? 'orda-pill--error'
                  : accCard?.status === 'FROZEN'
                  ? 'orda-pill--gold'
                  : 'orda-pill--success'
              }" style="margin-top:4px;">${escapeHtml(
                accCard?.status === 'BLOCKED'
                  ? t('common.blockedByAdmin')
                  : accCard?.status === 'FROZEN'
                  ? t('common.frozenByClient')
                  : t('common.active')
              )}</span>
            </div>
          </div>

          <div style="display:flex; gap:10px; margin-top:14px; flex-wrap:wrap;">
            <a href="/transfers.html" class="orda-btn-secondary" style="height:36px; font-size:12.5px;">${escapeHtml(t('cards.transferShort'))}</a>
            <a href="/history.html?account=${encodeURIComponent(acc.accountNumber)}" class="orda-btn-secondary" style="height:36px; font-size:12.5px;">${escapeHtml(t('cards.statementShort'))}</a>
          </div>
        </div>
      `;
    })
    .join('');

  const filteredTx = state.transactions
    .filter((tx) => !selectedAcc || tx.accountNumber === selectedAcc.accountNumber)
    .slice(0, 5);
  const selectedSym = currencySym(selectedAcc?.currency);

  const txHtml =
    filteredTx.length === 0
      ? `<div class="orda-empty-state"><p>${escapeHtml(t('cards.emptyAccTx', { acc: selectedAcc?.accountNumber || '' }))}</p></div>`
      : filteredTx
          .map((tx) => {
            const isIn = tx.direction === 'IN';
            return `
              <div class="orda-tx-row">
                <div style="min-width:0;">
                  <div class="orda-tx-title">${escapeHtml(translateDynamic(tx.title))}</div>
                  <div class="orda-tx-meta">${escapeHtml(formatDateTime(tx.createdAt))} · ${escapeHtml(tx.txCode)}</div>
                </div>
                <div class="orda-tx-right">
                  <div class="orda-tx-sum ${isIn ? 'is-in' : ''}">${escapeHtml(formatMoney(isIn ? tx.amount : -Number(tx.amount), selectedSym, isIn))}</div>
                  <span class="orda-pill ${tx.status === 'FAILED' ? 'orda-pill--error' : 'orda-pill--success'}" style="margin-top:4px;">
                    ${escapeHtml(tx.status === 'FAILED' ? t('common.failed') : t('common.completed'))}
                  </span>
                </div>
              </div>
            `;
          })
          .join('');

  root.innerHTML = `
    <div class="orda-page-header">
      <div>
        <h1 class="orda-page-title">${escapeHtml(t('cards.title'))}</h1>
        <p class="orda-page-subtitle">${escapeHtml(t('cards.subtitle'))}</p>
      </div>
      <button type="button" class="orda-btn-gold" id="cards-open-account-btn">${escapeHtml(t('cards.openAccountBtn'))}</button>
    </div>

    <div class="orda-grid-2" style="margin-bottom:20px; align-items:stretch;">
      <section class="orda-balance-card" style="min-height:240px;">
        <div class="orda-balance-top">
          <span>${escapeHtml(t('home.totalBalance'))}</span>
          <button type="button" class="orda-eye-btn" id="cards-toggle-eye" aria-label="Toggle balance">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <div class="orda-balance-value tabular">${state.balanceHidden ? '•••••• ₸' : escapeHtml(formatMoney(totalSum))}</div>
        <div class="orda-balance-bottom">
          <span class="orda-delta-pill">${state.accounts.length} ${escapeHtml(t('cards.activeAccountsSuffix'))}</span>
        </div>
      </section>

      <section class="orda-card" style="display:flex; flex-direction:column; justify-content:space-between; gap:16px;">
        <div class="orda-tabs">${accountTabsHtml}</div>

        <div class="orda-virtual-card ${variantClass} ${isFrozen ? 'is-frozen' : ''}" style="min-height:175px;">
          <div class="orda-vcard-head">
            <div class="orda-vcard-brand">
              <span style="display:inline-flex; transform:scale(0.58); transform-origin:left center; width:26px;">${ORDA_BOOK_SVG}</span>
              <span>ORDA · ${escapeHtml(selectedAcc?.currency || 'KZT')}</span>
            </div>
            <span class="orda-vcard-badge">${escapeHtml(isAdminBlocked ? t('common.blockedByAdmin') : isFrozen ? t('common.frozen') : t('cards.virtualShort'))}</span>
          </div>
          <div class="orda-vcard-number-row" style="margin:12px 0;">
            <button type="button" id="cards-toggle-card-num" class="orda-vcard-number tabular" title="${escapeHtml(t('home.reqCard'))}">
              ${escapeHtml(cardNumberText)}
            </button>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.88)" stroke-width="1.9" stroke-linecap="round">
              <path d="M8.5 14.5A4 4 0 0 0 8.5 9.5M12 17a7.5 7.5 0 0 0 0-10M15.5 19.5a11 11 0 0 0 0-15"/>
            </svg>
          </div>
          <div class="orda-vcard-foot">
            <div>
              <div style="font-size:12px; font-weight:700;">${escapeHtml(card?.holderName || 'РУСТЕМ А.')}</div>
              <div style="font-size:11.5px; opacity:0.88;">${escapeHtml(card?.expiry || '12/30')}</div>
            </div>
            <span class="orda-vcard-visa">VISA</span>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px;">
          <button type="button" class="orda-btn-secondary" id="cards-freeze-btn" ${isAdminBlocked ? 'disabled style="opacity:0.65;cursor:not-allowed;color:var(--orda-danger);"' : ''}>${escapeHtml(isAdminBlocked ? t('common.blockedByAdminShort') : isFrozen ? t('home.unfreeze') : t('home.freeze'))}</button>
          <a href="/limits.html" class="orda-btn-secondary" id="cards-limit-btn">${escapeHtml(t('home.limits'))}</a>
          <button type="button" class="orda-btn-secondary" id="cards-req-btn">${escapeHtml(t('home.requisites'))}</button>
        </div>
      </section>
    </div>

    <div class="orda-grid-2" style="margin-bottom:20px;">
      <button type="button" class="orda-card" id="cards-topup-btn" style="display:flex; align-items:center; gap:14px; text-align:left;">
        <div style="width:44px; height:44px; border-radius:12px; background:var(--orda-success-bg); color:var(--orda-success); display:flex; align-items:center; justify-content:center; font-size:20px; font-weight:700;">+</div>
        <div>
          <div style="font-weight:700; font-size:15px;">${escapeHtml(t('cards.topupTitle'))}</div>
          <div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(t('cards.topupSub'))}</div>
        </div>
      </button>

      <button type="button" class="orda-card" id="cards-withdraw-btn" style="display:flex; align-items:center; gap:14px; text-align:left;">
        <div style="width:44px; height:44px; border-radius:12px; background:var(--orda-gold-soft); color:var(--orda-gold-text); display:flex; align-items:center; justify-content:center; font-size:18px; font-weight:700;">₸</div>
        <div>
          <div style="font-weight:700; font-size:15px;">${escapeHtml(t('cards.withdrawTitle'))}</div>
          <div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(t('cards.withdrawSub'))}</div>
        </div>
      </button>
    </div>

    <div class="orda-grid-2">
      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('cards.myAccounts'))} (${state.accounts.length})</h2>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">${accountItemsHtml}</div>
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <div>
            <h2 class="orda-card-title">${escapeHtml(t('cards.recentOps'))}</h2>
            <div style="font-size:12px; color:var(--orda-text-muted); margin-top:2px;">${escapeHtml(t('common.account'))} ${escapeHtml(selectedAcc?.accountNumber || '')}</div>
          </div>
          <a href="/history.html" class="orda-link-more">${escapeHtml(t('cards.allLink'))}</a>
        </div>
        <div class="orda-tx-list">${txHtml}</div>
      </section>
    </div>
  `;

  bindEvents(selectedAcc, card);
}

function bindEvents(selectedAcc, card) {
  document.getElementById('cards-toggle-eye')?.addEventListener('click', () => {
    state.balanceHidden = !state.balanceHidden;
    renderPage();
  });

  document.getElementById('cards-toggle-card-num')?.addEventListener('click', () => {
    state.cardNumberRevealed = !state.cardNumberRevealed;
    renderPage();
  });

  document.querySelectorAll('[data-acc-tab], [data-select-acc]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const id = Number(el.getAttribute('data-acc-tab') || el.getAttribute('data-select-acc'));
      state.selectedAccountId = id;
      renderPage();
    });
  });

  document.getElementById('cards-freeze-btn')?.addEventListener('click', async (e) => {
    if (!card) return;
    if (card.status === 'BLOCKED') {
      showGlobalNotice(t('common.blockedByAdmin'));
      return;
    }
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const updated = await toggleCardFreeze(card.id, card.status === 'FROZEN' ? 'ACTIVE' : 'FROZEN');
      state.cards = state.cards.map((c) => (c.id === updated.id ? updated : c));
      showGlobalNotice(updated.status === 'FROZEN' ? t('cards.freezeDone') : t('cards.unfreezeDone'));
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('cards-req-btn')?.addEventListener('click', () => {
    openModal(
      t('cards.reqTitle'),
      `
      <div class="orda-receipt-details" style="margin-top:0;">
        <div class="orda-receipt-line"><span>${escapeHtml(t('common.account'))}</span><span>${escapeHtml(selectedAcc?.accountNumber)} (${escapeHtml(selectedAcc?.currency || 'KZT')})</span></div>
        <div class="orda-receipt-line"><span>IBAN</span><span>${escapeHtml(card?.iban)}</span></div>
        <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqBik'))}</span><span>${escapeHtml(card?.bik)}</span></div>
        <div class="orda-receipt-line"><span>${escapeHtml(t('home.reqCard'))}</span><span>${escapeHtml(card?.fullNumber)}</span></div>
      </div>
      <div class="orda-receipt-actions-3">
        <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="cards-req-pdf-btn" style="height:48px;border-radius:14px;">${pdfIconSvg(15)}<span>${escapeHtml(t('cards.printRequisitesPdf'))}</span></button>
        <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="cards-req-print-direct" style="height:48px;border-radius:14px;padding:0 16px;">${printerIconSvg(15)}<span>${escapeHtml(t('common.printBtn'))}</span></button>
        <button type="button" class="orda-btn-primary" id="modal-close-ok">${escapeHtml(t('common.understand'))}</button>
      </div>
    `
    );
    document.getElementById('modal-close-ok')?.addEventListener('click', closeModal);
    const reqDocPayload = {
      title: t('cards.reqTitle'),
      subtitle: translateDynamic(selectedAcc?.ownerLabel || ''),
      docCode: `REQ-${String(selectedAcc?.accountNumber || 'ORDA').slice(-6)}`,
      fileName: `ORDA_Requisites_${String(selectedAcc?.accountNumber || 'account').slice(-6)}`,
      metaPairs: [
        [t('home.reqOwner'), card?.holderName || state.user?.fullName || 'РУСТЕМ А.'],
        [t('common.account'), `${selectedAcc?.accountNumber || '—'} (${selectedAcc?.currency || 'KZT'})`],
        ['IBAN', card?.iban || '—'],
        [t('home.reqBik'), card?.bik || 'ORDKAZ22'],
        [t('home.reqCard'), card?.fullNumber || card?.maskedNumber || '—'],
      ],
    };
    document.getElementById('cards-req-pdf-btn')?.addEventListener('click', () => {
      downloadOrdaPdf(reqDocPayload);
    });
    document.getElementById('cards-req-print-direct')?.addEventListener('click', () => {
      printOrdaDocument(reqDocPayload);
    });
  });

  document.getElementById('cards-open-account-btn')?.addEventListener('click', openNewAccountModal);

  document.getElementById('cards-topup-btn')?.addEventListener('click', () => openCashModal('TOP_UP', selectedAcc));
  document.getElementById('cards-withdraw-btn')?.addEventListener('click', () => openCashModal('WITHDRAW', selectedAcc));
}

function openNewAccountModal() {
  openModal(
    t('cards.modalNewAccTitle'),
    `
    <form id="cards-new-acc-form" novalidate>
      <div class="orda-field">
        <label class="orda-label" for="cards-new-title">${escapeHtml(t('cards.modalNewAccLabel'))}</label>
        <input type="text" id="cards-new-title" class="orda-input" placeholder="${escapeHtml(t('cards.modalNewAccPlaceholder'))}" required />
      </div>
      <div class="orda-field">
        <label class="orda-label" for="cards-new-currency">${escapeHtml(t('cards.modalNewAccCurrency'))}</label>
        <select id="cards-new-currency" class="orda-select">
          <option value="KZT">KZT</option>
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
        </select>
      </div>
      <div class="orda-field">
        <label class="orda-label" for="cards-new-deposit">${escapeHtml(t('cards.modalNewAccDeposit'))}</label>
        <input type="number" step="0.01" min="0" id="cards-new-deposit" class="orda-input tabular" value="0.00" />
        <div style="font-size:12px; color:var(--orda-text-muted); margin-top:6px;">
          ${escapeHtml(t('cards.modalNewAccDepositHint'))}
        </div>
      </div>
      <div id="cards-new-err" class="orda-alert orda-alert--error" style="display:none;"></div>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
        <button type="button" class="orda-btn-secondary" id="cards-new-cancel">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" class="orda-btn-primary" id="cards-new-submit" style="width:auto; height:44px; border-radius:12px;">${escapeHtml(t('cards.modalNewAccSubmit'))}</button>
      </div>
    </form>
  `
  );
  document.getElementById('cards-new-cancel')?.addEventListener('click', closeModal);
  document.getElementById('cards-new-acc-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('cards-new-submit');
    const errEl = document.getElementById('cards-new-err');
    const title = document.getElementById('cards-new-title').value;
    const currency = document.getElementById('cards-new-currency').value;
    const initialDeposit = document.getElementById('cards-new-deposit').value;
    btn.disabled = true;
    errEl.style.display = 'none';
    try {
      const acc = await openNewAccount({ title, currency, initialDeposit });
      const [accounts, cards, txs] = await Promise.all([
        getAccounts(),
        getCards(),
        getAllTransactions(),
      ]);
      state.accounts = accounts;
      state.cards = cards;
      state.transactions = txs;
      state.selectedAccountId = acc.id;
      refreshNotificationsBadge();
      closeModal();
      showGlobalNotice(t('cards.noticeNewAcc', { acc: acc.accountNumber }));
      renderPage();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'flex';
    } finally {
      btn.disabled = false;
    }
  });
}

function openCashModal(mode, selectedAcc) {
  const isTopUp = mode === 'TOP_UP';
  const options = state.accounts
    .map(
      (a) =>
        `<option value="${a.id}" ${a.id === selectedAcc?.id ? 'selected' : ''}>${escapeHtml(translateDynamic(a.ownerLabel))} (${escapeHtml(a.accountNumber)}) — ${escapeHtml(formatMoney(a.balance, currencySym(a.currency)))}</option>`
    )
    .join('');

  openModal(
    isTopUp ? t('cards.topupTitle') : t('cards.withdrawTitle'),
    `
    <form id="cards-cash-form">
      <div class="orda-field">
        <label class="orda-label">${escapeHtml(t('common.account'))}</label>
        <select id="cards-cash-acc" class="orda-select">${options}</select>
      </div>
      <div class="orda-field">
        <label class="orda-label">${escapeHtml(t('common.sum'))}</label>
        <input type="number" step="0.01" min="1" id="cards-cash-amt" class="orda-input" value="5000" />
      </div>
      <div id="cards-cash-err" class="orda-alert orda-alert--error" style="display:none;"></div>
      <button type="submit" class="orda-btn-primary" id="cards-cash-submit">${escapeHtml(isTopUp ? t('cards.modalTopupSubmit') : t('cards.modalWithdrawSubmit'))}</button>
    </form>
  `
  );

  document.getElementById('cards-cash-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('cards-cash-submit');
    const errEl = document.getElementById('cards-cash-err');
    const accId = document.getElementById('cards-cash-acc').value;
    const amt = document.getElementById('cards-cash-amt').value;
    const targetAcc = state.accounts.find((a) => String(a.id) === String(accId));
    const sym = currencySym(targetAcc?.currency);
    btn.disabled = true;
    errEl.style.display = 'none';
    try {
      if (isTopUp) {
        await topUpAccount({ accountId: accId, amount: amt });
        showGlobalNotice(t('cards.noticeTopup', { amount: formatMoney(amt, sym) }));
      } else {
        await withdrawCash({ accountId: accId, amount: amt });
        showGlobalNotice(t('cards.noticeWithdraw', { amount: formatMoney(amt, sym) }));
      }
      refreshNotificationsBadge();
      state.accounts = await getAccounts();
      state.transactions = await getAllTransactions();
      closeModal();
      renderPage();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'flex';
    } finally {
      btn.disabled = false;
    }
  });
}

function openModal(title, bodyHtml) {
  const modal = document.getElementById('cards-modal-backdrop');
  const box = document.getElementById('cards-modal-content');
  box.innerHTML = `
    <div class="orda-modal-head">
      <h3 class="orda-modal-title">${escapeHtml(title)}</h3>
      <button type="button" class="orda-icon-btn" id="cards-modal-x" style="width:34px; height:34px;">✕</button>
    </div>
    ${bodyHtml}
  `;
  modal.classList.add('is-open');
  document.getElementById('cards-modal-x')?.addEventListener('click', closeModal);
}

function closeModal() {
  document.getElementById('cards-modal-backdrop')?.classList.remove('is-open');
}

document.getElementById('cards-modal-backdrop')?.addEventListener('click', (e) => {
  if (e.target.id === 'cards-modal-backdrop') closeModal();
});

window.addEventListener('hashchange', () => {
  if (window.location.hash === '#open-account' && !state.loading) {
    openNewAccountModal();
    history.replaceState(null, '', '/cards.html');
  }
});

init();
