import { ORDA_LOGO_HTML } from './layout.js';
import { getLang, setLang, t } from './i18n.js';
import { loginSession, registerSession, getPublicMarketState } from './api.js';
import { escapeHtml, getStockLogoSvg } from './utils.js';
import { getTheme, toggleTheme } from './theme.js';

const themeBtn = document.getElementById('orda-theme-toggle');
function updateThemeLabel() {
  const label = getTheme() === 'dark' ? t('ui.themeToLight') : t('ui.themeToDark');
  themeBtn?.setAttribute('aria-label', label);
  themeBtn?.setAttribute('title', label);
}
themeBtn?.addEventListener('click', toggleTheme);
document.addEventListener('orda-theme-change', updateThemeLabel);
updateThemeLabel();

const logoEl = document.getElementById('login-book-logo');
if (logoEl) logoEl.innerHTML = ORDA_LOGO_HTML;

const vcardBookEl = document.getElementById('auth-vcard-book');
if (vcardBookEl) vcardBookEl.innerHTML = ORDA_LOGO_HTML;

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const errorBox = document.getElementById('login-error-box');
const submitBtn = document.getElementById('login-submit-btn');
const regSubmitBtn = document.getElementById('reg-submit-btn');
const usernameInput = document.getElementById('login-username');
const passwordInput = document.getElementById('login-password');

let activeTab = 'login';
let regBusy = false;

function initTabFromUrl() {
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab === 'register') {
    activeTab = 'register';
  }
}

function setAuthTab(tab) {
  if (tab === 'register') activeTab = 'register';

  else activeTab = 'login';

  if (errorBox) errorBox.innerHTML = '';

  const isReg = activeTab === 'register';
  if (loginForm) loginForm.style.display = isReg ? 'none' : 'block';
  if (registerForm) registerForm.style.display = isReg ? 'block' : 'none';

  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    const selected = btn.getAttribute('data-auth-tab') === activeTab;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
  });

  applyLoginLang();
}

function applyLoginLang() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.title = t('login.pageTitle');

  const isReg = activeTab === 'register';
  const isAdmin = activeTab === 'admin';

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('tab-btn-login', t('login.tabLogin'));
  setText('tab-btn-register', t('login.tabRegister'));

  setText('auth-poster-eyebrow', t('login.posterEyebrow'));
  setText('auth-poster-title-start', t('login.posterTitleStart'));
  setText('auth-poster-title-accent', t('login.posterTitleAccent'));
  setText('auth-poster-sub', t('login.posterSub'));
  setText('auth-live-market-label', t('login.liveMarketLabel'));

  setText('auth-c1-t', t('login.cap1Title'));
  setText('auth-c1-d', t('login.cap1Desc'));
  setText('auth-c2-t', t('login.cap2Title'));
  setText('auth-c2-d', t('login.cap2Desc'));
  setText('auth-c3-t', t('login.cap3Title'));
  setText('auth-c3-d', t('login.cap3Desc'));

  setText(
    'login-title-el',
    isReg ? t('login.regTitle') : isAdmin ? t('login.adminTitle') : t('login.title')
  );
  setText(
    'login-sub-el',
    isReg ? t('login.regSubtitle') : isAdmin ? t('login.adminSubtitle') : t('login.subtitle')
  );

  setText('login-user-label', t('login.usernameLabel'));
  setText('login-pass-label', t('login.passwordLabel'));
  setText('reg-name-label', t('login.regNameLabel'));
  setText('reg-user-label', t('login.regUserLabel'));
  setText('reg-pass-label', t('login.regPassLabel'));
  setText('reg-confirm-label', t('login.regConfirmLabel'));
  setText('auth-shield-note', t('login.shieldNote'));

  const nameInput = document.getElementById('reg-fullname');
  if (nameInput) nameInput.placeholder = t('login.regNamePlaceholder');
  const passInput = document.getElementById('reg-password');
  if (passInput) passInput.placeholder = t('login.regPassPlaceholder');
  const confirmInput = document.getElementById('reg-password-confirm');
  if (confirmInput) confirmInput.placeholder = t('login.regConfirmPlaceholder');

  setText('login-footer-addr', `ORDA Bank · ${t('footer.address').replace(' →', '')}`);

  if (submitBtn && !submitBtn.disabled) {
    submitBtn.textContent = t('login.submitBtn');
  }
  if (regSubmitBtn && !regBusy) {
    regSubmitBtn.textContent = t('login.regSubmitBtn');
  }
  updateRegValidation();

  document.querySelectorAll('[data-login-lang]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-login-lang') === lang);
  });
}

async function hydrateLivePosterQuotes() {
  const fxEl = document.getElementById('auth-live-fx');
  const stocksEl = document.getElementById('auth-live-stocks');
  if (!fxEl || !stocksEl) return;

  const inv = await getPublicMarketState().catch(() => null);
  if (!inv) return;

  const usd = Number(inv.rates?.USD_KZT || 463.02).toFixed(2);
  const eur = Number(inv.rates?.EUR_KZT || 496.17).toFixed(2);
  fxEl.textContent = `USD ${usd} ₸ · EUR ${eur} ₸`;

  const picked = ['AAPL', 'NVDA', 'KSPI'];
  stocksEl.innerHTML = picked
    .map((sym) => {
      const s = (inv.stocks || []).find((x) => x.symbol === sym);
      if (!s) return '';
      const up = Number(s.changePct || 0) >= 0;
      const pctStr = `${up ? '+' : ''}${Number(s.changePct || 0).toFixed(2)}%`;
      return `
        <div class="orda-auth-stock-chip">
          ${getStockLogoSvg(s.symbol, 24)}
          <div style="min-width:0;">
            <div class="orda-auth-stock-sym">${escapeHtml(s.symbol)}</div>
            <div class="orda-auth-stock-price tabular">$${Number(s.price).toFixed(2)}</div>
          </div>
          <span class="orda-auth-stock-delta tabular ${up ? 'is-up' : 'is-down'}">${escapeHtml(pctStr)}</span>
        </div>
      `;
    })
    .join('');
}

setInterval(() => {
  if (!document.hidden) hydrateLivePosterQuotes();
}, 20000);

document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setAuthTab(btn.getAttribute('data-auth-tab'));
  });
});

document.querySelectorAll('[data-login-lang]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setLang(btn.getAttribute('data-login-lang'));
    applyLoginLang();
    updateThemeLabel();
  });
});

document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.getAttribute('data-toggle-pass'));
    if (!target) return;
    const isHidden = target.type === 'password';
    target.type = isHidden ? 'text' : 'password';
    btn.classList.toggle('is-shown', isHidden);
  });
});

initTabFromUrl();
setAuthTab(activeTab);
hydrateLivePosterQuotes();

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (submitBtn.disabled) return;

  const username = (usernameInput?.value || '').trim();
  const password = passwordInput?.value || '';

  errorBox.innerHTML = '';
  submitBtn.disabled = true;
  submitBtn.textContent = t('login.submittingBtn');

  try {
    const user = await loginSession({ username, password });
    window.location.href = user?.role === 'ADMIN' ? '/admin.html' : '/index.html';
  } catch (err) {
    errorBox.innerHTML = `<div class="orda-alert orda-alert--error">${escapeHtml(err.message || 'Error')}</div>`;
    submitBtn.disabled = false;
    submitBtn.textContent = t('login.submitBtn');
  }
});

registerForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (regSubmitBtn.disabled) return;

  const fullName = document.getElementById('reg-fullname').value.trim();
  const email = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const confirmPassword = document.getElementById('reg-password-confirm').value;

  errorBox.innerHTML = '';
  if (password !== confirmPassword) {
    errorBox.innerHTML = `<div class="orda-alert orda-alert--error">${escapeHtml(t('login.regPasswordMismatch'))}</div>`;
    document.getElementById('reg-password-confirm').focus();
    return; // форма не отправляется
  }
  regBusy = true;
  regSubmitBtn.disabled = true;
  regSubmitBtn.textContent = t('login.regSubmittingBtn');

  try {
    await registerSession({ fullName, email, password, confirmPassword });
    window.location.href = '/index.html';
  } catch (err) {
    errorBox.innerHTML = `<div class="orda-alert orda-alert--error">${escapeHtml(err.message || 'Error')}</div>`;
    regBusy = false;
    regSubmitBtn.textContent = t('login.regSubmitBtn');
    updateRegValidation();
  }
});

// ---- Регистрация: проверка полей «на лету» ----
var regName = document.getElementById('reg-fullname');
var regEmail = document.getElementById('reg-username');
var regPass = document.getElementById('reg-password');
var regConfirm = document.getElementById('reg-password-confirm');
var regConfirmMsg = document.getElementById('reg-confirm-msg');
var regReqs = document.getElementById('reg-pass-reqs');
const TICK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const DOT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="6"/></svg>';

function updateRegValidation() {
  if (!regPass || !regConfirm || !regSubmitBtn) return;
  const pass = regPass.value;
  const conf = regConfirm.value;
  const email = (regEmail?.value || '').trim();
  const checks = {
    len: pass.length >= 8,
    mix: /[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүІіҺһ]/.test(pass) && /\d/.test(pass),
    email: pass.length > 0 && (!email || pass.toLowerCase() !== email.toLowerCase()),
  };
  const recommended = { len: false, mix: false, email: true };
  regReqs?.querySelectorAll('[data-req]').forEach((li) => {
    const key = li.getAttribute('data-req');
    const ok = checks[key];
    li.classList.toggle('is-ok', ok);
    li.classList.toggle('is-optional', recommended[key]);
    li.innerHTML = (ok ? TICK : DOT) + '<span>' + escapeHtml(t('ui.reg.' + key)) +
      (recommended[key] ? ' <em>(' + escapeHtml(t('ui.reg.rec')) + ')</em>' : '') + '</span>';
  });
  regReqs?.setAttribute('aria-label', t('ui.reg.reqTitle'));
  regPass.classList.toggle('is-valid', checks.len && checks.mix);

  let matchState = '';
  if (conf.length > 0) matchState = conf === pass ? 'ok' : 'bad';
  regConfirm.classList.toggle('is-invalid', matchState === 'bad');
  regConfirm.classList.toggle('is-valid', matchState === 'ok');
  regConfirm.setAttribute('aria-invalid', matchState === 'bad' ? 'true' : 'false');
  if (regConfirmMsg) {
    regConfirmMsg.className = 'orda-field-msg' + (matchState ? ' is-' + matchState : '');
    regConfirmMsg.innerHTML = matchState === 'ok' ? TICK + '<span>' + escapeHtml(t('ui.reg.match')) + '</span>'
      : matchState === 'bad' ? '<span>' + escapeHtml(t('login.regPasswordMismatch')) + '</span>' : '';
  }

  const valid = (regName?.value || '').trim().length > 0 && !!email && !!regEmail?.checkValidity() && checks.len && checks.mix && conf === pass && conf.length > 0;
  if (!regBusy) regSubmitBtn.disabled = !valid;
}

[regName, regEmail, regPass, regConfirm].forEach((el) => el?.addEventListener('input', updateRegValidation));
updateRegValidation();
