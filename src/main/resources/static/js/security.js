import {
  getCurrentUser,
  getSecurityState,
  updateSecuritySettings,
  changeUserPassword,
  terminateOtherSessions,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { escapeHtml, formatDateTime, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import { renderShell, showGlobalNotice, lockScreenNow } from './layout.js';

// Центр защиты ORDA Shield клиента: все настройки, журнал и сессии хранятся на сервере (/api/security).
const rootEl = document.getElementById('security-content-root');

const state = {
  user: null,
  sec: null,
  auditFilter: 'ALL',
  pinError: '',
  pwdError: '',
  pwdSuccess: '',
  thresholdError: '',
};

function computeScore(sec) {
  let score = 40;
  if (sec.pinEnabled) score += 25;
  if (sec.twoFactorEnabled) score += 25;
  if (sec.blockInternational || sec.blockOnlinePayments) score += 10;
  return Math.min(100, score);
}

function levelBadgeClass(level) {
  if (level === 'OK') return 'orda-pill--success';
  if (level === 'WARN') return 'orda-pill--error';
  return 'orda-pill--blue';
}

function filteredAudit() {
  const list = state.sec?.auditLog || [];
  return state.auditFilter === 'ALL' ? list : list.filter((r) => r.level === state.auditFilter);
}

function switchRow(id, labelKey, checked) {
  return `
    <div class="orda-switch-row">
      <label for="${id}" style="font-size:13.5px;font-weight:600;color:var(--orda-text);cursor:pointer;">${escapeHtml(t(labelKey))}</label>
      <input type="checkbox" id="${id}" class="orda-toggle" ${checked ? 'checked' : ''} />
    </div>`;
}

function renderShield() {
  const sec = state.sec;
  const score = computeScore(sec);
  const scoreText = score >= 80 ? t('security.scoreHigh') : t('security.scoreMedium');
  const shieldItems = Array.isArray(t('security.serverShieldItems')) ? t('security.serverShieldItems') : [];
  const sessions = sec.sessions || [];

  return `
    <div class="orda-promo-banner" style="margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;">
        <div>
          <div style="font-size:11.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#F5CF74;">ORDA SHIELD</div>
          <h2 style="margin:6px 0 6px;font-size:23px;font-weight:700;">${escapeHtml(t('security.scoreLabel'))}: ${score}% — ${escapeHtml(scoreText)}</h2>
          <p style="margin:0;font-size:13.5px;color:rgba(255,255,255,0.85);">
            2FA OTP: <strong>${sec.twoFactorEnabled ? 'ON' : 'OFF'}</strong> · PIN Guard: <strong>${sec.pinEnabled ? 'ON' : 'OFF'}</strong>
          </p>
        </div>
        <button type="button" class="orda-btn-gold" id="sec-lock-now-btn" ${sec.pinEnabled ? '' : 'disabled title="' + escapeHtml(t('ui.setPinFirst')) + '"'}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          <span>${escapeHtml(t('security.lockNowBtn'))}</span>
        </button>
      </div>
    </div>

    <div class="orda-grid-2" style="margin-bottom:20px;">
      <section class="orda-card" id="pin-card">
        <div class="orda-card-head">
          <div>
            <h2 class="orda-card-title">${escapeHtml(t('security.pinTitle'))}</h2>
            <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.pinSub'))}</div>
          </div>
          <span class="orda-pill ${sec.pinEnabled ? 'orda-pill--success' : 'orda-pill--gold'}">${sec.pinEnabled ? 'PIN ON' : 'PIN OFF'}</span>
        </div>

        <div style="margin-bottom:14px;">${switchRow('sec-pin-toggle', 'security.pinEnableLabel', sec.pinEnabled)}</div>

        <form id="sec-pin-form" novalidate>
          <div class="orda-grid-2" style="gap:12px;margin-bottom:14px;">
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="sec-pin-input">${escapeHtml(t('security.pinCodeLabel'))}</label>
              <input type="password" inputmode="numeric" maxlength="4" id="sec-pin-input" class="orda-input tabular" placeholder="••••" autocomplete="off" />
            </div>
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="sec-autolock-select">${escapeHtml(t('security.autoLockLabel'))}</label>
              <select id="sec-autolock-select" class="orda-select">
                ${[1, 5, 15, 30].map((m) => `<option value="${m}" ${Number(sec.autoLockMinutes) === m ? 'selected' : ''}>${m} min</option>`).join('')}
              </select>
            </div>
          </div>
          ${state.pinError ? `<div class="orda-alert orda-alert--error" style="margin-bottom:12px;">${escapeHtml(state.pinError)}</div>` : ''}
          <button type="submit" class="orda-btn-primary">${escapeHtml(t('security.savePinBtn'))}</button>
        </form>
      </section>

      <section class="orda-card" id="twofa-card">
        <div class="orda-card-head">
          <div>
            <h2 class="orda-card-title">${escapeHtml(t('security.twoFaTitle'))}</h2>
            <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.twoFaSub'))}</div>
          </div>
          <span class="orda-pill ${sec.twoFactorEnabled ? 'orda-pill--success' : 'orda-pill--gold'}">${sec.twoFactorEnabled ? '2FA OTP' : 'OFF'}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
          ${switchRow('sec-twofa-toggle', 'security.twoFaEnableLabel', sec.twoFactorEnabled)}
          ${switchRow('sec-block-intl', 'security.blockIntlLabel', sec.blockInternational)}
          ${switchRow('sec-block-online', 'security.blockOnlineLabel', sec.blockOnlinePayments)}
        </div>

        <form id="sec-threshold-form" style="display:flex;gap:10px;align-items:flex-end;">
          <div class="orda-field" style="flex:1;margin-bottom:0;">
            <label class="orda-label" for="sec-twofa-threshold">${escapeHtml(t('security.twoFaThresholdLabel'))}</label>
            <input type="number" min="0" step="1000" id="sec-twofa-threshold" class="orda-input tabular" value="${escapeHtml(String(sec.twoFactorThreshold ?? 20000))}" />
          </div>
          <button type="submit" class="orda-btn-secondary" style="height:46px;padding:0 16px;">${escapeHtml(t('common.save'))}</button>
        </form>
        ${state.thresholdError ? `<div class="orda-alert orda-alert--error" style="margin-top:12px;">${escapeHtml(state.thresholdError)}</div>` : ''}
      </section>
    </div>

    <div class="orda-grid-2" style="margin-bottom:20px;">
      <section class="orda-card" id="sessions-card">
        <h2 class="orda-card-title">${escapeHtml(t('security.pwdTitle'))}</h2>
        <form id="sec-pwd-form" style="margin-bottom:20px;" novalidate>
          <div class="orda-grid-2" style="gap:12px;margin-bottom:12px;">
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="sec-cur-pwd">${escapeHtml(t('security.curPwdLabel'))}</label>
              <input type="password" id="sec-cur-pwd" class="orda-input" autocomplete="current-password" />
            </div>
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="sec-new-pwd">${escapeHtml(t('security.newPwdLabel'))}</label>
              <input type="password" id="sec-new-pwd" class="orda-input" placeholder="≥ 8" autocomplete="new-password" />
            </div>
          </div>
          ${state.pwdError ? `<div class="orda-alert orda-alert--error" style="margin-bottom:12px;">${escapeHtml(state.pwdError)}</div>` : ''}
          ${state.pwdSuccess ? `<div class="orda-alert orda-alert--success" style="margin-bottom:12px;">${escapeHtml(state.pwdSuccess)}</div>` : ''}
          <button type="submit" class="orda-btn-primary">${escapeHtml(t('security.changePwdBtn'))}</button>
          ${sec.lastPasswordChangeAt ? `<div style="margin-top:10px;font-size:12px;color:var(--orda-text-muted);">${escapeHtml(formatDateTime(sec.lastPasswordChangeAt))}</div>` : ''}
        </form>

        <div style="padding-top:16px;border-top:1px solid var(--orda-border-light);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
            <h3 style="margin:0;font-size:15px;font-weight:700;color:var(--orda-text);">${escapeHtml(t('security.sessionsTitle'))}</h3>
            ${sessions.some((s) => !s.current)
              ? `<button type="button" class="orda-btn-secondary" id="sec-revoke-sessions-btn" style="height:34px;font-size:12px;color:var(--orda-danger);">${escapeHtml(t('security.revokeSessionsBtn'))}</button>`
              : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${sessions.map((s) => `
              <div class="orda-switch-row" style="padding:10px 12px;">
                <div>
                  <div style="font-weight:600;font-size:13px;color:var(--orda-text);">${escapeHtml(translateDynamic(s.device))}</div>
                  <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(translateDynamic(s.location))} · ${escapeHtml(formatDateTime(s.lastActive))}</div>
                </div>
                ${s.current ? `<span class="orda-pill orda-pill--success">${escapeHtml(t('security.currentSessionBadge'))}</span>` : '<span class="orda-pill orda-pill--blue">Active</span>'}
              </div>`).join('')}
          </div>
        </div>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('security.serverShieldTitle'))}</h2>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${shieldItems.map((item) => `
            <div class="orda-safe-notice" style="padding:12px 14px;">
              <div class="orda-safe-notice-icon" style="width:28px;height:28px;border-radius:8px;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 6L9 17l-5-5"/></svg>
              </div>
              <div style="font-size:13px;font-weight:500;color:var(--orda-text);line-height:1.45;">${escapeHtml(item)}</div>
            </div>`).join('')}
        </div>
      </section>
    </div>`;
}

function renderAudit() {
  const rows = filteredAudit();
  return `
    <section class="orda-card" id="audit-card">
      <div class="orda-card-head" style="flex-wrap:wrap;gap:12px;">
        <div>
          <h2 class="orda-card-title">${escapeHtml(t('security.auditTitle'))}</h2>
          <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.auditSub'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="orda-tabs" style="padding:3px;">
            ${['ALL', 'OK', 'WARN', 'INFO'].map((lv) => `
              <button type="button" class="orda-tab-btn ${state.auditFilter === lv ? 'is-active' : ''}" data-audit-filter="${lv}" style="height:30px;padding:0 11px;font-size:12px;">
                ${escapeHtml(lv === 'ALL' ? t('admin.filterAll') : lv)}
              </button>`).join('')}
          </div>
          <div class="orda-doc-actions orda-no-print">
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="sec-audit-pdf-btn" style="height:36px;font-size:12.5px;">${pdfIconSvg(14)}<span>${escapeHtml(t('admin.exportAuditPdf'))}</span></button>
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="sec-audit-print-btn" style="height:36px;font-size:12.5px;">${printerIconSvg(14)}<span>${escapeHtml(t('common.printBtn'))}</span></button>
          </div>
        </div>
      </div>
      ${!rows.length
        ? `<div class="orda-empty-state"><p>${escapeHtml(t('common.noData'))}</p></div>`
        : `<div class="orda-table-wrap"><table class="orda-table">
            <thead><tr>
              <th>${escapeHtml(t('common.date'))}</th><th>${escapeHtml(t('common.status'))}</th>
              <th>${escapeHtml(t('transfers.colOp'))}</th><th>${escapeHtml(t('invest.colDetails'))}</th>
            </tr></thead>
            <tbody>${rows.map((row) => `
              <tr>
                <td style="white-space:nowrap;color:var(--orda-text-secondary);">${escapeHtml(formatDateTime(row.createdAt))}</td>
                <td><span class="orda-pill ${levelBadgeClass(row.level)}">${escapeHtml(row.type)}</span></td>
                <td style="font-weight:600;color:var(--orda-text);">${escapeHtml(translateDynamic(row.title))}</td>
                <td style="color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(row.details || '—'))}</td>
              </tr>`).join('')}</tbody>
          </table></div>`}
    </section>`;
}

function auditPayload() {
  const rows = filteredAudit();
  return {
    title: t("security.auditTitle"),
    subtitle: t("security.auditSub"),
    docCode: `SHD-${Date.now().toString().slice(-6)}`,
    fileName: "ORDA_Shield_Audit",
    metaPairs: [
      [t("admin.colUser"), state.user?.email || ""],
      [t("common.status"), state.auditFilter],
      ["Events", String(rows.length)],
    ],
    columns: [{ label: t("common.date") }, { label: t("common.status") }, { label: t("transfers.colOp") }, { label: t("invest.colDetails") }],
    rows: rows.slice(0, 35).map((r) => [formatDateTime(r.createdAt), `${r.type} (${r.level})`, translateDynamic(r.title), translateDynamic(r.details || "—")]),
  };
}

function renderPage() {
  document.title = t('security.pageTitle');
  renderShell({
    activeNavId: 'security',
    user: state.user || { fullName: '', initials: '' },
    onLanguageChange: renderPage,
  });
  if (!rootEl) return;
  if (!state.sec) {
    rootEl.innerHTML = `<div class="orda-empty-state"><p>${escapeHtml(t('common.loading') || '…')}</p></div>`;
    return;
  }
  rootEl.innerHTML = `
    <div class="orda-page-head" style="margin-bottom:20px;">
      <h1 class="orda-page-title">${escapeHtml(t('security.pageTitle'))}</h1>
    </div>
    ${renderShield()}
    ${renderAudit()}`;
  bind();
}

async function save(patch, errorKey) {
  try {
    state.sec = await updateSecuritySettings(patch);
    if (errorKey) state[errorKey] = '';
    showGlobalNotice(t('security.noticeSaved'));
  } catch (e) {
    if (errorKey) state[errorKey] = e.message;
    else showGlobalNotice(e.message);
    state.sec = await getSecurityState().catch(() => state.sec);
  }
  renderPage();
}

function bind() {
  const $ = (id) => document.getElementById(id);

  $('sec-lock-now-btn')?.addEventListener('click', () => lockScreenNow());
  $('sec-pin-toggle')?.addEventListener('change', (e) => save({ pinEnabled: e.target.checked }, 'pinError'));
  $('sec-twofa-toggle')?.addEventListener('change', (e) => save({ twoFactorEnabled: e.target.checked }));
  $('sec-block-intl')?.addEventListener('change', (e) => save({ blockInternational: e.target.checked }));
  $('sec-block-online')?.addEventListener('change', (e) => save({ blockOnlinePayments: e.target.checked }));

  $('sec-pin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawPin = ($('sec-pin-input')?.value || '').trim();
    const patch = { autoLockMinutes: Number($('sec-autolock-select')?.value || 5) };
    if (rawPin) {
      if (!/^\d{4}$/.test(rawPin)) {
        state.pinError = t('ui.pinFourDigits');
        renderPage();
        return;
      }
      patch.pinCode = rawPin;
    }
    save(patch, 'pinError');
  });

  $('sec-threshold-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number($('sec-twofa-threshold')?.value);
    save({ twoFactorThreshold: Number.isFinite(val) ? Math.max(0, val) : 20000 }, 'thresholdError');
  });

  $('sec-pwd-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.pwdError = '';
    state.pwdSuccess = '';
    try {
      await changeUserPassword({
        currentPassword: $('sec-cur-pwd')?.value || '',
        newPassword: $('sec-new-pwd')?.value || '',
      });
      state.pwdSuccess = t('security.noticeSaved');
      showGlobalNotice(t('security.noticeSaved'));
    } catch (err) {
      state.pwdError = err.message;
    }
    state.sec = await getSecurityState().catch(() => state.sec);
    renderPage();
  });

  $('sec-revoke-sessions-btn')?.addEventListener('click', async () => {
    state.sec = await terminateOtherSessions();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.querySelectorAll('[data-audit-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.auditFilter = btn.getAttribute('data-audit-filter') || 'ALL';
      renderPage();
    });
  });

  $('sec-audit-print-btn')?.addEventListener('click', () => printOrdaDocument(auditPayload()));
  $('sec-audit-pdf-btn')?.addEventListener('click', () => downloadOrdaPdf(auditPayload()));
}

async function init() {
  renderPage();
  [state.user, state.sec] = await Promise.all([getCurrentUser(), getSecurityState()]);
  renderPage();
}

init();
