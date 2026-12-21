import {
  getCurrentUser,
  getAccounts,
  getTransferTariffs,
  getInternationalCountries,
  getInternationalQuote,
  getAllTransactions,
  executeTransfer,
  getInvestState,
  syncRealMarketQuotes,
  getSecurityState,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import {
  renderShell,
  showGlobalNotice,
  refreshNotificationsBadge,
  requestOtpConfirmation,
} from './layout.js';

const METHOD_META = [
  { id: 'own', feeClass: 'orda-pill--success', icon: '<path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/>', iconClass: 'cat-mobile' },
  { id: 'client', feeClass: 'orda-pill--success', icon: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>', iconClass: 'cat-transport' },
  { id: 'other-bank', feeClass: 'orda-pill--gold', icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>', iconClass: 'cat-education' },
  { id: 'iban', feeClass: 'orda-pill--success', icon: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3l9-5z"/>', iconClass: 'cat-gov' },
  { id: 'international', feeClass: 'orda-pill--gold', icon: '<circle cx="12" cy="12" r="9"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>', iconClass: 'cat-internet' },
];

const EXTERNAL_BANKS = [
  { id: 'kaspi', name: 'Kaspi Gold' },
  { id: 'halyk', name: 'Halyk Bank' },
  { id: 'bcc', name: 'ЦентрКредит (BCC)' },
  { id: 'forte', name: 'ForteBank' },
  { id: 'jusan', name: 'Jusan Bank' },
];

const INTL_COUNTRIES = [
  { code: 'KZ', name: 'Казахстан (KZ)', defaultCur: 'USD', sampleSwift: 'ORDKAZ22' },
  { code: 'RU', name: 'Россия (RU)', defaultCur: 'USD', sampleSwift: 'SABRRUMM' },
  { code: 'UZ', name: 'Узбекистан (UZ)', defaultCur: 'USD', sampleSwift: 'NBFAUZ2X' },
  { code: 'KG', name: 'Кыргызстан (KG)', defaultCur: 'USD', sampleSwift: 'DEMIKG22' },
  { code: 'AZ', name: 'Азербайджан (AZ)', defaultCur: 'USD', sampleSwift: 'IBAZAZ2X' },
  { code: 'GE', name: 'Грузия (GE)', defaultCur: 'USD', sampleSwift: 'TBCBGE22' },
  { code: 'TR', name: 'Турция (TR)', defaultCur: 'USD', sampleSwift: 'TCZBTR2A' },
  { code: 'AE', name: 'ОАЭ (AE)', defaultCur: 'USD', sampleSwift: 'EBILAEAD' },
  { code: 'US', name: 'США (US)', defaultCur: 'USD', sampleSwift: 'CHASUS33' },
  { code: 'CA', name: 'Канада (CA)', defaultCur: 'USD', sampleSwift: 'ROYCCAT2' },
  { code: 'DE', name: 'Германия / SEPA (DE)', defaultCur: 'EUR', sampleSwift: 'DEUTDEFF' },
  { code: 'GB', name: 'Великобритания (GB)', defaultCur: 'EUR', sampleSwift: 'BARCGB22' },
  { code: 'FR', name: 'Франция (FR)', defaultCur: 'EUR', sampleSwift: 'BNPAFRPP' },
  { code: 'IT', name: 'Италия (IT)', defaultCur: 'EUR', sampleSwift: 'UNCRITMM' },
  { code: 'ES', name: 'Испания (ES)', defaultCur: 'EUR', sampleSwift: 'BSCHESMM' },
  { code: 'PL', name: 'Польша (PL)', defaultCur: 'EUR', sampleSwift: 'BPKOPLPW' },
  { code: 'NL', name: 'Нидерланды (NL)', defaultCur: 'EUR', sampleSwift: 'INGBNL2A' },
  { code: 'CH', name: 'Швейцария (CH)', defaultCur: 'EUR', sampleSwift: 'UBSWCHZH' },
  { code: 'KR', name: 'Южная Корея (KR)', defaultCur: 'USD', sampleSwift: 'KOEXKRSE' },
  { code: 'CN', name: 'Китай (CN)', defaultCur: 'USD', sampleSwift: 'BKCHCNBJ' },
  { code: 'JP', name: 'Япония (JP)', defaultCur: 'USD', sampleSwift: 'BOTKJPJT' },
  { code: 'IN', name: 'Индия (IN)', defaultCur: 'USD', sampleSwift: 'SBININBB' },
  { code: 'SG', name: 'Сингапур (SG)', defaultCur: 'USD', sampleSwift: 'DBSSSGSG' },
];

// Справочник стран приходит с сервера (/api/transfers/international/countries); этот список — запасной.
let INTL_SERVER = false;

const QUICK_CONTACTS = [
  { name: 'Айдана К.', phone: '+7 701 512 44 10' },
  { name: 'Тимур Б.', phone: '+7 777 390 18 22' },
  { name: 'Кампус Буфет', phone: '+7 702 811 09 45' },
];

const state = {
  user: null,
  accounts: [],
  transactions: [],
  rates: { USD_KZT: 463.02, EUR_KZT: 496.17 },
  tab: 'transfer', // 'transfer' | 'history'
  method: 'own', // 'own' | 'client' | 'other-bank' | 'iban' | 'international'
  clientChannel: 'phone', // 'phone' | 'card'
  otherBankId: 'kaspi',
  otherChannel: 'card', // 'card' | 'phone'
  intlFromCountry: 'KZ',
  intlCountry: 'TR',
  intlRail: 'swift', // 'swift' | 'visa'
  intlCurrency: 'USD', // 'USD' | 'EUR'
  intlSwift: 'TCZBTR2A',
  intlRecipientName: '',
  intlPurposeIdx: 0,
  fromAccountId: '',
  toAccountId: '',
  recipient: '',
  amountStr: '',
  comment: '',
  isSubmitting: false,
  error: null,
  receipt: null,
};

function applyUrlMethod() {
  const urlMethod = new URLSearchParams(window.location.search).get('method');
  if (urlMethod === 'phone' || urlMethod === 'card') {
    state.method = 'client';
    state.clientChannel = urlMethod;
  } else if (urlMethod === 'account') {
    state.method = 'iban';
  } else if (['own', 'client', 'other-bank', 'iban', 'international'].includes(urlMethod)) {
    state.method = urlMethod;
  }

  // Ссылка из QR-кода ORDA: /transfers.html?method=account&to=ACC…&amount=…
  const params = new URLSearchParams(window.location.search);
  const to = (params.get('to') || '').trim();
  if (to && state.method !== 'own') state.recipient = to.slice(0, 40);
  const amount = Number(params.get('amount'));
  if (amount > 0) state.amountStr = String(amount);
}

async function init() {
  applyUrlMethod();
  const serverCountries = await getInternationalCountries().catch(() => []);
  if (serverCountries.length) {
    INTL_COUNTRIES.splice(0, INTL_COUNTRIES.length,
      { code: 'KZ', name: 'Казахстан (KZ)', defaultCur: 'USD', sampleSwift: 'ORDKAZ22', origin: true },
      ...serverCountries.map((c) => ({
        code: c.code, name: `${c.nameRu} (${c.code})`, defaultCur: c.defaultCurrency, sampleSwift: c.sampleSwift,
        swiftPercent: c.swiftPercent, visaPercent: c.visaPercent, instant: c.instant, eta: c.eta,
      })));
    INTL_SERVER = true;
    if (!INTL_COUNTRIES.some((c) => c.code === state.intlCountry && !c.origin)) state.intlCountry = 'TR';
  }
  state.tariffs = await getTransferTariffs().catch(() => null);
  const [user, accounts, txs] = await Promise.all([
    getCurrentUser(),
    getAccounts(),
    getAllTransactions(),
  ]);
  state.user = user;
  state.accounts = accounts;
  state.transactions = txs.filter((tx) => tx.type === 'TRANSFER');
  state.fromAccountId = accounts[0] ? String(accounts[0].id) : '';
  state.toAccountId = accounts[1] ? String(accounts[1].id) : String(accounts[0]?.id || '');

  renderPage();
  if (state.method === 'international') refreshQuote();

  // Пришли из QR-кода: сразу показываем форму с подставленным получателем (на телефоне она ниже списка способов)
  if (new URLSearchParams(window.location.search).get('to')) {
    const target = document.getElementById('trn-amount-input') || document.getElementById('trn-recipient-input');
    target?.closest('form')?.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -80);
  }
}

// ---- международный перевод: расчёт делает сервер, фронтенд лишь показывает ответ ----
let quoteTimer = null;
let quoteSeq = 0;

function quoteKey() {
  return [state.intlCountry, state.intlRail, state.intlCurrency, Number(String(state.amountStr).replace(',', '.')) || 0].join('|');
}

function refreshQuote({ rerender = false } = {}) {
  if (state.method !== 'international') return;
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(async () => {
    const amt = Number(String(state.amountStr).replace(',', '.'));
    const key = quoteKey();
    if (!(amt > 0)) {
      state.quote = null;
      state.quoteError = null;
      paintPreview();
      return;
    }
    const seq = ++quoteSeq;
    try {
      const q = await getInternationalQuote({
        country: state.intlCountry,
        rail: state.intlRail === 'visa' ? 'VISA_DIRECT' : 'SWIFT',
        currency: state.intlCurrency,
        amount: amt.toFixed(2),
      });
      if (seq !== quoteSeq) return;
      state.quote = { ...q, key };
      state.quoteError = null;
    } catch (e) {
      if (seq !== quoteSeq) return;
      state.quote = null;
      state.quoteError = e.message;
    }
    if (rerender) renderPage();
    else paintPreview();
  }, 250);
}

function paintPreview() {
  const p = calcPreview();
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set('trn-prev-amt', formatMoney(p.validAmt));
  set('trn-prev-fee', formatMoney(p.fee));
  set('trn-prev-total', formatMoney(p.total));
  set('trn-prev-fx', t('transfers.convertPreview', { foreign: formatForeign(p.foreignAmount, state.intlCurrency) }));
  set('trn-prev-fx-sum', formatForeign(p.foreignAmount, state.intlCurrency));
  set('trn-fx-rate-val', `1 ${state.intlCurrency} = ${p.fxRate.toFixed(2)} ₸`);
}

function calcPreview() {
  const amt = Number(String(state.amountStr).replace(',', '.'));
  const validAmt = Number.isFinite(amt) && amt > 0 ? amt : 0;
  let fee = 0;

  if (validAmt > 0 && state.method === 'other-bank') {
    // Тариф приходит с бэкенда (/api/transfers/tariffs); окончательную комиссию всё равно считает сервер.
    const tariff = state.tariffs?.EXTERNAL || { percent: 0.5, minimum: 100 };
    fee = Math.max(Number(tariff.minimum), Number((validAmt * Number(tariff.percent) / 100).toFixed(2)));
  }

  // Международный перевод: комиссия, курс и сумма получателя — только из ответа сервера (state.quote).
  const q = state.method === 'international' && state.quote && state.quote.key === quoteKey() ? state.quote : null;
  if (q) fee = Number(q.fee);
  const fxRate = q ? Number(q.rate) : Number(state.quote?.rate || 0);
  const foreignAmount = q ? Number(q.foreignAmount) : 0;

  return { validAmt, fee, total: q ? Number(q.total) : validAmt + fee, fxRate, foreignAmount };
}

function formatForeign(val, cur) {
  const sym = cur === 'EUR' ? '€' : '$';
  return `${Number(val || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${sym}`;
}

function renderPage() {
  document.title = t('transfers.pageTitle');
  renderShell({
    activeNavId: 'transfers',
    user: state.user || { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: renderPage,
  });

  const root = document.getElementById('transfers-content-root');
  if (!root) return;

  const methods = METHOD_META.map((m) => ({
    ...m,
    title: t(`transfers.methods.${m.id}.title`),
    desc: t(`transfers.methods.${m.id}.desc`),
    feeText: t(`transfers.methods.${m.id}.fee`),
  }));
  const activeMethod = methods.find((m) => m.id === state.method) || methods[0];
  const fromAcc = state.accounts.find((a) => String(a.id) === state.fromAccountId) || state.accounts[0];
  const { validAmt, fee, total, fxRate, foreignAmount } = calcPreview();
  const purposes = Array.isArray(t('transfers.purposes')) ? t('transfers.purposes') : [];

  const methodsHtml = methods
    .map((m) => {
      const isActive = m.id === state.method;
      return `
        <button type="button" class="orda-service-tile ${isActive ? 'is-active' : ''}" data-trn-method="${m.id}">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div class="orda-service-icon ${m.iconClass}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${m.icon}</svg>
            </div>
            <span class="orda-pill ${m.feeClass}">${escapeHtml(m.feeText)}</span>
          </div>
          <div>
            <div class="orda-service-name">${escapeHtml(m.title)}</div>
            <div class="orda-service-count" style="margin-top:3px;">${escapeHtml(m.desc)}</div>
          </div>
        </button>
      `;
    })
    .join('');

  const accountSelectorHtml = (targetProp) =>
    state.accounts
      .map((acc) => {
        const selected = String(acc.id) === state[targetProp];
        return `
          <button type="button" class="orda-account-item ${selected ? 'is-selected' : ''}" data-${targetProp}="${acc.id}" style="text-align:left; width:100%; padding:13px 15px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <div style="font-weight:700; font-size:13.5px; color:var(--orda-text);">${escapeHtml(translateDynamic(acc.ownerLabel))}</div>
              <span style="font-size:11.5px; color:var(--orda-text-muted);">${escapeHtml(acc.accountNumber)}</span>
            </div>
            <div class="tabular" style="font-weight:700; font-size:16px; color:var(--orda-blue); margin-top:5px;">${escapeHtml(formatMoney(acc.balance, acc.currency === 'USD' ? '$' : acc.currency === 'EUR' ? '€' : '₸'))}</div>
          </button>
        `;
      })
      .join('');

  let recipientBlockHtml = '';
  if (state.method === 'own') {
    recipientBlockHtml = `
      <div class="orda-field">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
          <label class="orda-label" style="margin:0;">${escapeHtml(t('transfers.toAccount'))}</label>
          <button type="button" class="orda-link-more" id="trn-swap-accounts">⇄ ${escapeHtml(t('transfers.swapAccountsBtn'))}</button>
        </div>
        <div class="orda-grid-2" style="gap:10px;">${accountSelectorHtml('toAccountId')}</div>
      </div>
    `;
  } else if (state.method === 'client') {
    recipientBlockHtml = `
      <div class="orda-field">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
          <label class="orda-label" style="margin:0;">${escapeHtml(state.clientChannel === 'phone' ? t('transfers.recipientPhone') : t('transfers.recipientCard'))}</label>
          <div class="orda-tabs" style="padding:3px;">
            <button type="button" class="orda-tab-btn ${state.clientChannel === 'phone' ? 'is-active' : ''}" data-client-ch="phone" style="height:28px; padding:0 12px; font-size:12px;">${escapeHtml(t('transfers.chPhone'))}</button>
            <button type="button" class="orda-tab-btn ${state.clientChannel === 'card' ? 'is-active' : ''}" data-client-ch="card" style="height:28px; padding:0 12px; font-size:12px;">${escapeHtml(t('transfers.chCard'))}</button>
          </div>
        </div>
        <input type="text" id="trn-recipient-input" class="orda-input" value="${escapeHtml(state.recipient)}" placeholder="${state.clientChannel === 'phone' ? '+7 701 000 00 00' : '4400 4302 0000 0000'}" />
        ${
          state.clientChannel === 'phone'
            ? `<div class="orda-amount-chips" style="margin-top:8px;">
                ${QUICK_CONTACTS.map(
                  (c) => `<button type="button" class="orda-chip" data-quick-phone="${escapeHtml(c.phone)}">${escapeHtml(c.name)}</button>`
                ).join('')}
              </div>`
            : ''
        }
      </div>
    `;
  } else if (state.method === 'other-bank') {
    recipientBlockHtml = `
      <div class="orda-field">
        <label class="orda-label">${escapeHtml(t('transfers.bankSelectLabel'))}</label>
        <div class="orda-bank-chips">
          ${EXTERNAL_BANKS.map(
            (b) => `<button type="button" class="orda-bank-chip ${state.otherBankId === b.id ? 'is-active' : ''}" data-ext-bank="${b.id}">${escapeHtml(b.name)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="orda-field">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
          <label class="orda-label" style="margin:0;">
            <span>${escapeHtml(state.otherChannel === 'card' ? t('transfers.recipientCard') : t('transfers.recipientPhone'))}</span>
          </label>
          <div class="orda-tabs" style="padding:3px;">
            <button type="button" class="orda-tab-btn ${state.otherChannel === 'card' ? 'is-active' : ''}" data-other-ch="card" style="height:28px; padding:0 12px; font-size:12px;">${escapeHtml(t('transfers.chCard'))}</button>
            <button type="button" class="orda-tab-btn ${state.otherChannel === 'phone' ? 'is-active' : ''}" data-other-ch="phone" style="height:28px; padding:0 12px; font-size:12px;">${escapeHtml(t('transfers.chPhone'))}</button>
          </div>
        </div>
        <input type="text" id="trn-recipient-input" class="orda-input" value="${escapeHtml(state.recipient)}" placeholder="${state.otherChannel === 'phone' ? '+7 701 000 00 00' : '4400 / 5169 0000 0000 0000'}" />
        <div style="font-size:12px; color:var(--orda-text-muted); margin-top:6px;">${escapeHtml(t('transfers.feeHintOther'))}</div>
      </div>
    `;
  } else if (state.method === 'international') {
    recipientBlockHtml = `
      <div class="orda-country-route-grid">
        <div class="orda-field" style="margin-bottom:0;">
          <label class="orda-label" for="trn-intl-from-country">${escapeHtml(t('transfers.fromCountryLabel'))}</label>
          <select id="trn-intl-from-country" class="orda-select">
            ${INTL_COUNTRIES.map(
              (c) => `<option value="${c.code}" ${c.code === state.intlFromCountry ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
            ).join('')}
          </select>
        </div>

        <button type="button" class="orda-country-swap-btn" id="trn-swap-countries" title="${escapeHtml(t('transfers.swapCountriesBtn'))}" aria-label="${escapeHtml(t('transfers.swapCountriesBtn'))}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/>
          </svg>
        </button>

        <div class="orda-field" style="margin-bottom:0;">
          <label class="orda-label" for="trn-intl-country">${escapeHtml(t('transfers.countryLabel'))}</label>
          <select id="trn-intl-country" class="orda-select">
            ${INTL_COUNTRIES.map(
              (c) => `<option value="${c.code}" ${c.code === state.intlCountry ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
            ).join('')}
          </select>
        </div>
      </div>

      <div class="orda-field" style="margin-bottom:14px;">
        <label class="orda-label">${escapeHtml(t('transfers.currencyLabel'))}</label>
        <div class="orda-tabs" style="width:100%; display:grid; grid-template-columns:1fr 1fr;">
          <button type="button" class="orda-tab-btn ${state.intlCurrency === 'USD' ? 'is-active' : ''}" data-intl-cur="USD">USD ($)</button>
          <button type="button" class="orda-tab-btn ${state.intlCurrency === 'EUR' ? 'is-active' : ''}" data-intl-cur="EUR">EUR (€)</button>
        </div>
      </div>

      <div class="orda-field">
        <label class="orda-label">${escapeHtml(t('transfers.railLabel'))}</label>
        <div class="orda-grid-2" style="gap:10px;">
          <button type="button" class="orda-bank-chip ${state.intlRail === 'swift' ? 'is-active' : ''}" data-intl-rail="swift" style="height:auto; padding:10px 12px; text-align:left;">
            ${escapeHtml(t('transfers.railSwift'))}
          </button>
          <button type="button" class="orda-bank-chip ${state.intlRail === 'visa' ? 'is-active' : ''}" data-intl-rail="visa" style="height:auto; padding:10px 12px; text-align:left;">
            ${escapeHtml(t('transfers.railVisa'))}
          </button>
        </div>
        <div style="font-size:12px; color:var(--orda-text-muted); margin-top:6px;">${escapeHtml(t('transfers.feeHintIntl'))}</div>
      </div>

      <div class="orda-grid-2" style="gap:12px; margin-bottom:14px;">
        <div class="orda-field" style="margin-bottom:0;">
          <label class="orda-label" for="trn-intl-name">${escapeHtml(t('transfers.recipientNameLabel'))}</label>
          <input type="text" id="trn-intl-name" class="orda-input" value="${escapeHtml(state.intlRecipientName)}" placeholder="RUSTEM ALIYEV" />
        </div>
        ${
          state.intlRail === 'swift'
            ? `<div class="orda-field" style="margin-bottom:0;">
                <label class="orda-label" for="trn-intl-swift">${escapeHtml(t('transfers.swiftBicLabel'))}</label>
                <input type="text" id="trn-intl-swift" class="orda-input" maxlength="11" value="${escapeHtml(state.intlSwift)}" placeholder="TCZBTR2A" style="text-transform:uppercase;" />
              </div>`
            : `<div class="orda-field" style="margin-bottom:0;">
                <label class="orda-label" for="trn-intl-purpose">${escapeHtml(t('transfers.purposeLabel'))}</label>
                <select id="trn-intl-purpose" class="orda-select">
                  ${purposes.map((p, idx) => `<option value="${idx}" ${idx === state.intlPurposeIdx ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                </select>
              </div>`
        }
      </div>

      <div class="orda-field">
        <label class="orda-label" for="trn-recipient-input">${escapeHtml(t('transfers.recipientIntlAccount'))}</label>
        <input type="text" id="trn-recipient-input" class="orda-input" value="${escapeHtml(state.recipient)}" placeholder="${state.intlRail === 'swift' ? 'TR33 0006 1005 1978 6457 8413 26' : '4532 •••• •••• 8841'}" />
      </div>

      ${
        state.intlRail === 'swift'
          ? `<div class="orda-field">
              <label class="orda-label" for="trn-intl-purpose">${escapeHtml(t('transfers.purposeLabel'))}</label>
              <select id="trn-intl-purpose" class="orda-select">
                ${purposes.map((p, idx) => `<option value="${idx}" ${idx === state.intlPurposeIdx ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
              </select>
            </div>`
          : ''
      }

      <div class="orda-gold-callout" style="margin-bottom:16px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
        <span>${escapeHtml(t('transfers.fxRateLabel'))}: <strong id="trn-fx-rate-val">1 ${escapeHtml(state.intlCurrency)} = ${fxRate.toFixed(2)} ₸</strong></span>
        <strong id="trn-prev-fx" class="tabular">${escapeHtml(t('transfers.convertPreview', { foreign: formatForeign(foreignAmount, state.intlCurrency) }))}</strong>
      </div>
    `;
  } else {
    recipientBlockHtml = `
      <div class="orda-field">
        <label class="orda-label" for="trn-recipient-input">${escapeHtml(t('transfers.recipientIban'))}</label>
        <input type="text" id="trn-recipient-input" class="orda-input" value="${escapeHtml(state.recipient)}" placeholder="KZ849140022040143836 / ACC..." />
      </div>
    `;
  }

  const historyRowsHtml =
    state.transactions.length === 0
      ? `<div class="orda-empty-state"><h4>${escapeHtml(t('transfers.emptyHistoryTitle'))}</h4><p>${escapeHtml(t('transfers.emptyHistoryDesc'))}</p></div>`
      : `<div class="orda-table-wrap"><table class="orda-table">
          <thead><tr><th>${escapeHtml(t('common.date'))}</th><th>${escapeHtml(t('transfers.colOp'))}</th><th>${escapeHtml(t('transfers.colRoute'))}</th><th style="text-align:right;">${escapeHtml(t('common.sum'))}</th><th style="text-align:right;">${escapeHtml(t('common.status'))}</th></tr></thead>
          <tbody>
            ${state.transactions
              .map(
                (tx) => `
              <tr>
                <td style="color:var(--orda-text-secondary); white-space:nowrap;">${escapeHtml(formatDateTime(tx.createdAt))}</td>
                <td><div style="font-weight:600;">${escapeHtml(translateDynamic(tx.title))}</div><div style="font-size:12px; color:var(--orda-text-muted);">${escapeHtml(tx.txCode)}</div></td>
                <td style="color:var(--orda-text-secondary);">${escapeHtml(tx.accountNumber)} → ${escapeHtml(translateDynamic(tx.counterparty))}</td>
                <td class="tabular" style="text-align:right; font-weight:700;">− ${escapeHtml(formatMoney(tx.amount))}</td>
                <td style="text-align:right;"><span class="orda-pill orda-pill--success">${escapeHtml(t('common.completed'))}</span></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table></div>`;

  root.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('transfers.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('transfers.subtitle'))}</p>
        </div>
      </div>
      <div class="orda-tabs">
        <button type="button" class="orda-tab-btn ${state.tab === 'transfer' ? 'is-active' : ''}" data-trn-tab="transfer">${escapeHtml(t('transfers.tabTransfer'))}</button>
        <button type="button" class="orda-tab-btn ${state.tab === 'history' ? 'is-active' : ''}" data-trn-tab="history">${escapeHtml(t('transfers.tabHistory'))}</button>
      </div>
    </div>

    ${
      state.tab === 'history'
        ? `<section class="orda-card">
            <div class="orda-card-head">
              <h2 class="orda-card-title">${escapeHtml(t('transfers.tabHistory'))}</h2>
              <div class="orda-doc-actions orda-no-print">
                <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="trn-history-pdf-btn" style="height:38px;font-size:12.5px;">${pdfIconSvg(14)}<span>${escapeHtml(t('transfers.exportHistoryPdf'))}</span></button>
                <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="trn-history-print-direct" style="height:38px;font-size:12.5px;">${printerIconSvg(14)}<span>${escapeHtml(t('common.printBtn'))}</span></button>
              </div>
            </div>
            ${historyRowsHtml}
          </section>`
        : `
      <div class="orda-grid-5" style="margin-bottom:22px;">${methodsHtml}</div>

      <div class="orda-pay-grid">
        <section class="orda-card">
          <h2 class="orda-card-title">${escapeHtml(activeMethod.title)}</h2>
          <form id="trn-form" novalidate>
            <div class="orda-field">
              <label class="orda-label">${escapeHtml(t('transfers.fromAccount'))}</label>
              <div class="orda-grid-2" style="gap:10px;">${accountSelectorHtml('fromAccountId')}</div>
            </div>

            ${recipientBlockHtml}

            <div class="orda-field">
              <label class="orda-label" for="trn-amount-input">${escapeHtml(t('transfers.amountLabel'))}</label>
              <div class="orda-input-wrap">
                <input type="number" step="0.01" min="1" id="trn-amount-input" class="orda-input has-suffix" value="${escapeHtml(state.amountStr)}" placeholder="0" />
                <span class="orda-input-suffix">KZT</span>
              </div>
              <div class="orda-amount-chips">
                ${(state.method === 'international' ? [25000, 50000, 100000, 250000] : [2000, 5000, 10000, 25000, 50000])
                  .map((p) => `<button type="button" class="orda-chip" data-trn-preset="${p}">${p.toLocaleString('ru-RU')} ₸</button>`)
                  .join('')}
              </div>
            </div>

            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="trn-comment-input">${escapeHtml(t('transfers.commentLabel'))}</label>
              <input type="text" id="trn-comment-input" class="orda-input" value="${escapeHtml(state.comment)}" placeholder="${escapeHtml(t('transfers.commentPlaceholder'))}" />
            </div>

            ${state.error ? `<div class="orda-alert orda-alert--error" style="margin-top:16px;">${escapeHtml(state.error)}</div>` : ''}
          </form>
        </section>

        <div style="display:flex; flex-direction:column; gap:18px;">
          <section class="orda-card">
            <h2 class="orda-card-title">${escapeHtml(t('transfers.detailsTitle'))}</h2>
            ${
              state.receipt
                ? `
              <div class="orda-receipt">
                <div class="orda-receipt-badge">✓</div>
                <span class="orda-pill orda-pill--success">${escapeHtml(t('common.completed'))}</span>
                <div class="orda-receipt-amount tabular">${escapeHtml(formatMoney(state.receipt.amount))}</div>
                <div class="orda-receipt-details">
                  <div class="orda-receipt-line"><span>${escapeHtml(t('payments.receiptCode'))}</span><span>${escapeHtml(state.receipt.txCode)}</span></div>
                  <div class="orda-receipt-line"><span>${escapeHtml(t('payments.receiptProvider'))}</span><span>${escapeHtml(state.receipt.counterparty)}</span></div>
                  ${
                    state.receipt.intlDetails
                      ? `${
                          state.receipt.intlDetails.route
                            ? `<div class="orda-receipt-line"><span>${escapeHtml(t('transfers.routeLabel'))}</span><span>${escapeHtml(state.receipt.intlDetails.route)}</span></div>`
                            : ''
                        }<div class="orda-receipt-line"><span>${escapeHtml(t('transfers.currencyLabel'))}</span><span>${escapeHtml(state.receipt.intlDetails.convertedText)}</span></div>`
                      : ''
                  }
                  <div class="orda-receipt-line"><span>${escapeHtml(t('transfers.feeLabel'))}</span><span>${escapeHtml(formatMoney(state.receipt.fee))}</span></div>
                  <div class="orda-receipt-line"><span>${escapeHtml(t('payments.receiptNewBalance'))}</span><span style="color:var(--orda-blue);">${escapeHtml(formatMoney(state.receipt.newBalance))}</span></div>
                </div>
                <div class="orda-receipt-actions-3 orda-no-print">
                  <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="trn-print-pdf-btn" style="height:48px; border-radius:14px;">${pdfIconSvg(15)}<span>${escapeHtml(t('transfers.printReceiptBtn'))}</span></button>
                  <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="trn-print-direct" style="height:48px; border-radius:14px; padding:0 16px;">${printerIconSvg(15)}<span>${escapeHtml(t('common.printBtn'))}</span></button>
                  <button type="button" class="orda-btn-primary" id="trn-new-btn">${escapeHtml(t('transfers.newTransferBtn'))}</button>
                </div>
              </div>
            `
                : `
              <div class="orda-summary-box" style="border-top:none; padding-top:0; margin-top:0;">
                <div class="orda-summary-row"><span>${escapeHtml(t('transfers.methodLabel'))}</span><strong>${escapeHtml(activeMethod.title)}</strong></div>
                <div class="orda-summary-row"><span>${escapeHtml(t('transfers.debitFromLabel'))}</span><strong>${escapeHtml(fromAcc?.accountNumber || '—')}</strong></div>
                ${
                  state.method === 'international'
                    ? `<div class="orda-summary-row"><span>${escapeHtml(t('transfers.routeLabel'))}</span><strong id="trn-prev-route">${escapeHtml(state.intlFromCountry)} → ${escapeHtml(state.intlCountry)}</strong></div>`
                    : ''
                }
                <div class="orda-summary-row"><span>${escapeHtml(t('common.sum'))}</span><strong class="tabular" id="trn-prev-amt">${escapeHtml(formatMoney(validAmt))}</strong></div>
                ${
                  state.method === 'international'
                    ? `<div class="orda-summary-row"><span>${escapeHtml(t('transfers.fxRateLabel'))}</span><strong class="tabular" id="trn-prev-fx-sum">${escapeHtml(formatForeign(foreignAmount, state.intlCurrency))}</strong></div>`
                    : ''
                }
                <div class="orda-summary-row"><span>${escapeHtml(t('transfers.feeLabel'))}</span><strong class="tabular" id="trn-prev-fee">${escapeHtml(formatMoney(fee))}</strong></div>
                <div class="orda-summary-total">
                  <span>${escapeHtml(t('transfers.totalLabel'))}</span>
                  <strong class="tabular" id="trn-prev-total">${escapeHtml(formatMoney(total))}</strong>
                </div>
              </div>
              <button type="button" class="orda-btn-primary" id="trn-submit-btn" ${state.isSubmitting ? 'disabled' : ''}>
                ${escapeHtml(state.isSubmitting ? t('transfers.submittingBtn') : t('transfers.submitBtn'))}
              </button>
            `
            }
          </section>

          <div class="orda-safe-notice">
            <div class="orda-safe-notice-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9"/>
                <path d="M8.5 12.5l2.3 2.3 4.8-4.8"/>
              </svg>
            </div>
            <div>
              <div class="orda-safe-notice-title">${escapeHtml(t('transfers.safeTitle'))}</div>
              <div class="orda-safe-notice-desc">${escapeHtml(t('transfers.safeDesc'))}</div>
            </div>
          </div>
        </div>
      </div>
    `
    }
  `;

  bindEvents(activeMethod);
  if (state.method === 'international' && (!state.quote || state.quote.key !== quoteKey())) refreshQuote();
}

function bindEvents(activeMethod) {
  document.querySelectorAll('[data-trn-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      state.tab = b.getAttribute('data-trn-tab');
      renderPage();
    });
  });

  document.querySelectorAll('[data-trn-method]').forEach((b) => {
    b.addEventListener('click', () => {
      state.method = b.getAttribute('data-trn-method');
      state.receipt = null;
      state.error = null;
      renderPage();
    });
  });

  document.querySelectorAll('[data-client-ch]').forEach((b) => {
    b.addEventListener('click', () => {
      state.clientChannel = b.getAttribute('data-client-ch');
      state.recipient = '';
      renderPage();
    });
  });

  document.querySelectorAll('[data-other-ch]').forEach((b) => {
    b.addEventListener('click', () => {
      state.otherChannel = b.getAttribute('data-other-ch');
      state.recipient = '';
      renderPage();
    });
  });

  document.querySelectorAll('[data-ext-bank]').forEach((b) => {
    b.addEventListener('click', () => {
      state.otherBankId = b.getAttribute('data-ext-bank');
      renderPage();
    });
  });

  document.getElementById('trn-intl-from-country')?.addEventListener('change', (e) => {
    state.intlFromCountry = e.target.value;
    renderPage();
  });

  document.getElementById('trn-swap-countries')?.addEventListener('click', () => {
    const tmp = state.intlFromCountry;
    state.intlFromCountry = state.intlCountry;
    state.intlCountry = tmp;
    const country = INTL_COUNTRIES.find((c) => c.code === state.intlCountry);
    if (country) {
      state.intlCurrency = country.defaultCur;
      state.intlSwift = country.sampleSwift;
    }
    renderPage();
  });

  document.getElementById('trn-intl-country')?.addEventListener('change', (e) => {
    const code = e.target.value;
    state.intlCountry = code;
    const country = INTL_COUNTRIES.find((c) => c.code === code);
    if (country) {
      state.intlCurrency = country.defaultCur;
      state.intlSwift = country.sampleSwift;
    }
    renderPage();
  });

  document.querySelectorAll('[data-intl-cur]').forEach((b) => {
    b.addEventListener('click', () => {
      state.intlCurrency = b.getAttribute('data-intl-cur');
      renderPage();
    });
  });

  document.querySelectorAll('[data-intl-rail]').forEach((b) => {
    b.addEventListener('click', () => {
      state.intlRail = b.getAttribute('data-intl-rail');
      state.error = null;
      renderPage();
    });
  });

  document.getElementById('trn-intl-name')?.addEventListener('input', (e) => {
    state.intlRecipientName = e.target.value;
    state.error = null;
  });

  document.getElementById('trn-intl-swift')?.addEventListener('input', (e) => {
    state.intlSwift = e.target.value.toUpperCase();
    state.error = null;
  });

  document.getElementById('trn-intl-purpose')?.addEventListener('change', (e) => {
    state.intlPurposeIdx = Number(e.target.value || 0);
  });

  document.querySelectorAll('[data-quick-phone]').forEach((b) => {
    b.addEventListener('click', () => {
      state.recipient = b.getAttribute('data-quick-phone');
      state.error = null;
      renderPage();
    });
  });

  document.getElementById('trn-swap-accounts')?.addEventListener('click', () => {
    const tmp = state.fromAccountId;
    state.fromAccountId = state.toAccountId;
    state.toAccountId = tmp;
    renderPage();
  });

  document.querySelectorAll('[data-fromAccountId]').forEach((b) => {
    b.addEventListener('click', () => {
      state.fromAccountId = b.getAttribute('data-fromAccountId');
      renderPage();
    });
  });

  document.querySelectorAll('[data-toAccountId]').forEach((b) => {
    b.addEventListener('click', () => {
      state.toAccountId = b.getAttribute('data-toAccountId');
      renderPage();
    });
  });

  document.getElementById('trn-recipient-input')?.addEventListener('input', (e) => {
    state.recipient = e.target.value;
    state.error = null;
  });

  document.getElementById('trn-comment-input')?.addEventListener('input', (e) => {
    state.comment = e.target.value;
  });

  document.getElementById('trn-amount-input')?.addEventListener('input', (e) => {
    state.amountStr = e.target.value;
    state.error = null;
    paintPreview();
    refreshQuote();
  });

  document.querySelectorAll('[data-trn-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.amountStr = chip.getAttribute('data-trn-preset');
      renderPage();
    });
  });

  const buildReceiptDocPayload = () => {
    if (!state.receipt) return null;
    const r = state.receipt;
    const meta = [
      [t('payments.receiptCode'), r.txCode],
      [t('common.date'), formatDateTime(r.createdAt)],
      [t('transfers.debitFromLabel'), r.accountNumber],
      [t('payments.receiptProvider'), translateDynamic(r.counterparty)],
    ];
    if (r.intlDetails?.route) {
      meta.push([t('transfers.routeLabel'), r.intlDetails.route]);
    }
    if (r.intlDetails?.convertedText) {
      meta.push([t('transfers.currencyLabel'), r.intlDetails.convertedText]);
    }
    return {
      title: `${t('transfers.title')} — ${t('payments.receiptTitle')}`,
      subtitle: translateDynamic(r.title),
      docCode: r.txCode,
      fileName: `ORDA_Transfer_${r.txCode}`,
      metaPairs: meta,
      summaryPairs: [
        [t('common.sum'), formatMoney(r.amount), false],
        [t('transfers.feeLabel'), formatMoney(r.fee), false],
        [t('payments.receiptNewBalance'), formatMoney(r.newBalance), true],
      ],
    };
  };

  document.getElementById('trn-print-pdf-btn')?.addEventListener('click', () => {
    const payload = buildReceiptDocPayload();
    if (payload) downloadOrdaPdf(payload);
  });

  document.getElementById('trn-print-direct')?.addEventListener('click', () => {
    const payload = buildReceiptDocPayload();
    if (payload) printOrdaDocument(payload);
  });

  const buildHistoryDocPayload = () => {
    const totalTransfers = state.transactions.reduce((s, tx) => s + Number(tx.amount || 0), 0);
    return {
      title: `${t('transfers.title')} · ${t('transfers.tabHistory')}`,
      subtitle: state.user?.fullName || 'Рустем А.',
      docCode: `TRN-${Date.now().toString().slice(-6)}`,
      fileName: `ORDA_Transfers_History`,
      columns: [
        { label: t('common.date') },
        { label: t('transfers.colOp') },
        { label: t('transfers.colRoute') },
        { label: t('common.sum'), align: 'right' },
      ],
      rows: state.transactions.slice(0, 35).map((tx) => [
        formatDateTime(tx.createdAt),
        `${translateDynamic(tx.title)} (${tx.txCode})`,
        `${tx.accountNumber} -> ${translateDynamic(tx.counterparty)}`,
        `− ${formatMoney(tx.amount)}`,
      ]),
      summaryPairs: [
        [t('history.foundCount'), String(state.transactions.length), false],
        [t('common.sum'), `− ${formatMoney(totalTransfers)}`, true],
      ],
    };
  };

  document.getElementById('trn-history-pdf-btn')?.addEventListener('click', () => {
    downloadOrdaPdf(buildHistoryDocPayload());
  });

  document.getElementById('trn-history-print-direct')?.addEventListener('click', () => {
    printOrdaDocument(buildHistoryDocPayload());
  });

  document.getElementById('trn-new-btn')?.addEventListener('click', () => {
    state.receipt = null;
    state.amountStr = '';
    renderPage();
  });

  document.getElementById('trn-submit-btn')?.addEventListener('click', async () => {
    if (state.isSubmitting) return;
    const { validAmt, fee, total, foreignAmount } = calcPreview();
    if (validAmt <= 0) {
      state.error = t('transfers.errAmount');
      renderPage();
      return;
    }
    if (state.method !== 'own' && state.recipient.trim().length < 5) {
      state.error = t('transfers.errRecipient');
      renderPage();
      return;
    }

    if (state.method === 'international') {
      if (!/[A-Za-z]{2,}/.test(state.intlRecipientName.trim()) || state.intlRecipientName.trim().length < 3) {
        state.error = t('transfers.errRecipientName');
        renderPage();
        return;
      }
      if (state.intlRail === 'swift' && !/^[A-Z0-9]{8,11}$/.test(state.intlSwift.trim().toUpperCase())) {
        state.error = t('transfers.errSwiftBic');
        renderPage();
        return;
      }
      if (!state.quote || state.quote.key !== quoteKey()) {
        state.error = state.quoteError || 'Расчёт комиссии ещё не получен с сервера, повторите через секунду.';
        renderPage();
        return;
      }
    }

    const sec = await getSecurityState().catch(() => ({ twoFactorEnabled: false, twoFactorThreshold: 20000 }));
    let otpCode = null;
    if (sec.twoFactorEnabled && state.method !== 'own' && (state.method === 'international' || total >= Number(sec.twoFactorThreshold ?? 20000))) {
      const okOtp = await requestOtpConfirmation({
        amountLabel: formatMoney(total),
        details: state.method === 'international'
          ? `${state.intlFromCountry} → ${state.intlCountry} · ${state.intlRecipientName.trim()} (${formatForeign(foreignAmount, state.intlCurrency)})`
          : `${activeMethod.title} · ${state.recipient.trim() || 'ORDA'}`,
      });
      if (!okOtp) return;
      otpCode = typeof okOtp === 'string' ? okOtp : null;
    }

    state.isSubmitting = true;
    state.error = null;
    renderPage();

    const extBankName =
      state.method === 'other-bank'
        ? EXTERNAL_BANKS.find((b) => b.id === state.otherBankId)?.name || ''
        : '';
    const fromCountryObj = INTL_COUNTRIES.find((c) => c.code === state.intlFromCountry);
    const countryObj = INTL_COUNTRIES.find((c) => c.code === state.intlCountry);
    const routeLabel = `${state.intlFromCountry} → ${state.intlCountry}`;
    let recipientFull = state.recipient.trim();
    if (extBankName) {
      recipientFull = `${extBankName} · ${state.recipient.trim()}`;
    } else if (state.method === 'international') {
      recipientFull = `${fromCountryObj?.code || state.intlFromCountry} → ${countryObj?.name || state.intlCountry} · ${state.intlRecipientName.trim()} (${state.recipient.trim()})`;
    }

    try {
      const tx = await executeTransfer({
        method: state.method,
        methodTitle: activeMethod.title,
        fromAccountId: state.fromAccountId,
        toAccountId: state.toAccountId,
        recipient: recipientFull,
        rawRecipient: state.recipient.trim(),
        channel: state.method === 'client' ? state.clientChannel : state.otherChannel,
        amount: validAmt.toFixed(2),
        previewFee: fee.toFixed(2),
        otpCode,
        comment: state.comment.trim(),
        intlDetails:
          state.method === 'international'
            ? {
                fromCountry: state.intlFromCountry,
                country: state.intlCountry,
                route: `${fromCountryObj?.name || state.intlFromCountry} → ${countryObj?.name || state.intlCountry} (${routeLabel})`,
                rail: state.intlRail,
                swift: state.intlRail === 'swift' ? state.intlSwift.trim().toUpperCase() : '',
                recipientName: state.intlRecipientName.trim(),
                currency: state.intlCurrency,
                convertedText: formatForeign(foreignAmount, state.intlCurrency),
              }
            : null,
      });
      refreshNotificationsBadge();
      state.accounts = await getAccounts();
      state.transactions = (await getAllTransactions()).filter((item) => item.type === 'TRANSFER');
      state.receipt = tx;
      state.isSubmitting = false;
      showGlobalNotice(`${t('common.completed')}: ${formatMoney(tx.amount)}`);
      renderPage();
    } catch (err) {
      state.isSubmitting = false;
      state.error = err.message;
      renderPage();
    }
  });
}

window.addEventListener('hashchange', () => {
  applyUrlMethod();
  renderPage();
});

init();
