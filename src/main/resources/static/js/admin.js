import {
  getCurrentUser,
  getAdminDashboardData,
  adminToggleCardFreeze,
  adminUpdateCardLimit,
  adminUnlockLoginGuard,
  adminReplyTicket,
  adminCloseTicket,
  adminSetUserActive,
  updateSecuritySettings,
  changeUserPassword,
  terminateOtherSessions,
  getSecurityState,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { escapeHtml, formatMoney, formatDateTime, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import { renderShell, showGlobalNotice, lockScreenNow, refreshNotificationsBadge } from './layout.js';

const rootEl = document.getElementById('admin-content-root');

const TAB_TO_NAV = {
  overview: 'adminOverview',
  clients: 'adminClients',
  shield: 'adminShield',
  audit: 'adminAudit',
};

const VALID_TABS = ['overview', 'clients', 'shield', 'audit'];

const state = {
  user: null,
  data: null,
  tab: 'overview',
  auditFilter: 'ALL',
  pinError: '',
  pwdError: '',
  pwdSuccess: '',
};

function readTabFromHash() {
  const hash = (window.location.hash || '').replace('#', '').toLowerCase();
  if (VALID_TABS.includes(hash)) {
    state.tab = hash;
  }
}

function setAdminTab(nextTab) {
  if (!VALID_TABS.includes(nextTab)) return;
  state.tab = nextTab;
  if (window.location.hash !== `#${nextTab}`) {
    history.replaceState(null, '', `/admin.html#${nextTab}`);
  }
  renderPage();
}

function computeSecurityScore(sec) {
  let score = 40;
  if (sec?.pinEnabled) score += 25;
  if (sec?.twoFactorEnabled) score += 25;
  score += 10;
  return Math.min(100, score);
}

function levelBadgeClass(level) {
  if (level === 'OK') return 'orda-pill--success';
  if (level === 'WARN') return 'orda-pill--error';
  return 'orda-pill--blue';
}

function getFilteredAudit() {
  const list = Array.isArray(state.data?.security?.auditLog) ? state.data.security.auditLog : [];
  if (state.auditFilter === 'ALL') return list;
  return list.filter((row) => row.level === state.auditFilter);
}

/** Поток денег банка за 6 месяцев: пополнения и списания (в тенге) из таблицы transactions; чистый SVG, без внешних библиотек. */
function renderFlowChart(flow) {
  const data = Array.isArray(flow) ? flow : [];
  const max = Math.max(1, ...data.flatMap((p) => [p.income, p.expenses]));
  const W = 600;
  const H = 190;
  const base = H - 28;
  const slot = W / Math.max(1, data.length);
  const bar = Math.min(34, slot / 3);
  const h = (v) => Math.round((v / max) * (base - 14));
  const monthName = (m) => new Date(m + '-01T00:00:00').toLocaleDateString(undefined, { month: 'short' });
  const cols = data.map((p, i) => {
    const x = i * slot + slot / 2;
    return `<g>
      <rect x="${x - bar - 2}" y="${base - h(p.income)}" width="${bar}" height="${h(p.income)}" rx="4" fill="var(--orda-success)"><title>${escapeHtml(p.month)} · ${escapeHtml(t('ui.flowIn').toLowerCase())}: ${escapeHtml(formatMoney(p.income))}</title></rect>
      <rect x="${x + 2}" y="${base - h(p.expenses)}" width="${bar}" height="${h(p.expenses)}" rx="4" fill="var(--orda-danger)"><title>${escapeHtml(p.month)} · ${escapeHtml(t('ui.flowOut').toLowerCase())}: ${escapeHtml(formatMoney(p.expenses))}</title></rect>
      <text x="${x}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--orda-text-muted)">${escapeHtml(monthName(p.month))}</text>
    </g>`;
  }).join('');
  const total = data.reduce((a, p) => [a[0] + p.income, a[1] + p.expenses], [0, 0]);
  return `<section class="orda-card" style="margin-bottom:20px;" id="admin-flow-chart">
    <div class="orda-card-head">
      <h2 class="orda-card-title">${escapeHtml(t('ui.flowTitle'))}</h2>
      <span style="font-size:12.5px;color:var(--orda-text-muted);">${escapeHtml(t('ui.flowIn'))}: <strong style="color:var(--orda-success);">${escapeHtml(formatMoney(total[0]))}</strong> · ${escapeHtml(t('ui.flowOut'))}: <strong style="color:var(--orda-danger);">${escapeHtml(formatMoney(total[1]))}</strong></span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${escapeHtml(t('ui.flowAria'))}" style="max-height:230px;">
      <line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="var(--orda-border)" />
      ${cols}
    </svg>
    <div style="font-size:12px;color:var(--orda-text-muted);margin-top:4px;">${escapeHtml(t('ui.flowNote'))}</div>
  </section>`;
}

function renderOverviewTab() {
  const { stats, transactions, tickets, flow } = state.data;
  return `
    <div class="orda-admin-kpi-grid" style="margin-bottom:20px;">
      <article class="orda-card orda-admin-kpi">
        <span class="orda-admin-kpi-label">${escapeHtml(t('admin.kpiLiquidity'))}</span>
        <strong class="orda-admin-kpi-val tabular">${escapeHtml(formatMoney(stats.totalLiquidityKzt))}</strong>
        <span class="orda-admin-kpi-sub">${stats.accountsCount} ${escapeHtml(t('common.accountsWord'))}</span>
      </article>
      <article class="orda-card orda-admin-kpi">
        <span class="orda-admin-kpi-label">${escapeHtml(t('admin.kpiVolume'))}</span>
        <strong class="orda-admin-kpi-val tabular">${escapeHtml(formatMoney(stats.totalVolumeKzt))}</strong>
        <span class="orda-admin-kpi-sub">${stats.txCount} ${escapeHtml(t('transfers.colOp').toLowerCase())}</span>
      </article>
      <article class="orda-card orda-admin-kpi">
        <span class="orda-admin-kpi-label">${escapeHtml(t('admin.kpiClients'))}</span>
        <strong class="orda-admin-kpi-val tabular">${stats.clientsCount} / ${stats.cardsCount}</strong>
        <span class="orda-admin-kpi-sub">${stats.frozenCardsCount} ${escapeHtml(t('admin.frozenSuffix'))}</span>
      </article>
      <article class="orda-card orda-admin-kpi">
        <span class="orda-admin-kpi-label">${escapeHtml(t('admin.kpiShield'))}</span>
        <strong class="orda-admin-kpi-val tabular" style="color:${stats.warningEvents > 0 ? 'var(--orda-danger)' : 'var(--orda-success)'};">${stats.warningEvents}</strong>
        <span class="orda-admin-kpi-sub">${escapeHtml(t('admin.warningsSuffix'))}</span>
      </article>
    </div>

    ${renderFlowChart(flow)}

    <div class="orda-grid-2" style="align-items:start;">
      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('admin.recentOpsTitle'))}</h2>
          <div class="orda-doc-actions orda-no-print">
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="admin-report-pdf-btn" style="height:36px;font-size:12.5px;">
              ${pdfIconSvg(14)}<span>${escapeHtml(t('admin.exportReportPdf'))}</span>
            </button>
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="admin-report-print-direct" style="height:36px;font-size:12.5px;">
              ${printerIconSvg(14)}<span>${escapeHtml(t('common.printBtn'))}</span>
            </button>
          </div>
        </div>
        ${
          !transactions.length
            ? `<div class="orda-empty-state"><p>${escapeHtml(t('common.noData'))}</p></div>`
            : `<div class="orda-table-wrap"><table class="orda-table">
                <thead>
                  <tr>
                    <th>${escapeHtml(t('common.date'))}</th>
                    <th>${escapeHtml(t('transfers.colOp'))}</th>
                    <th>${escapeHtml(t('common.account'))}</th>
                    <th style="text-align:right;">${escapeHtml(t('common.sum'))}</th>
                  </tr>
                </thead>
                <tbody>
                  ${transactions
                    .slice(0, 12)
                    .map((tx) => {
                      const isIn = tx.direction === 'IN';
                      return `
                        <tr>
                          <td style="white-space:nowrap;color:var(--orda-text-secondary);">${escapeHtml(formatDateTime(tx.createdAt))}</td>
                          <td>
                            <div style="font-weight:600;color:var(--orda-text);">${escapeHtml(translateDynamic(tx.title))}</div>
                            <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(tx.txCode)} · ${escapeHtml(translateDynamic(tx.counterparty || ''))}</div>
                          </td>
                          <td style="color:var(--orda-text-secondary);">${escapeHtml(tx.accountNumber)}</td>
                          <td class="tabular" style="text-align:right;font-weight:700;color:${isIn ? 'var(--orda-success)' : 'var(--orda-text)'};white-space:nowrap;">
                            ${escapeHtml(formatMoney(isIn ? tx.amount : -Number(tx.amount), '₸', isIn))}
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table></div>`
        }
      </section>

      <section class="orda-card">
        <div class="orda-card-head">
          <h2 class="orda-card-title">${escapeHtml(t('admin.ticketsTitle'))}</h2>
          <span class="orda-pill orda-pill--blue">${tickets.length}</span>
        </div>
        ${
          !tickets.length
            ? `<div class="orda-empty-state"><p>${escapeHtml(t('admin.noTickets'))}</p></div>`
            : `<div style="display:flex;flex-direction:column;gap:10px;">
                ${tickets
                  .map(
                    (tk) => `
                  <div class="orda-admin-ticket-item">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
                      <strong style="font-size:13.5px;color:var(--orda-text);">${escapeHtml(tk.id)} · ${escapeHtml(tk.topic)}</strong>
                      <span class="orda-pill ${tk.status === 'OPEN' ? 'orda-pill--gold' : tk.status === 'ANSWERED' ? 'orda-pill--success' : 'orda-pill--blue'}">${escapeHtml(tk.status || 'OPEN')}</span>
                    </div>
                    <div style="font-size:13px;color:var(--orda-text-secondary);line-height:1.45;">${escapeHtml(tk.message)}</div>
                    <div style="font-size:11.5px;color:var(--orda-text-muted);margin-top:6px;">${escapeHtml(tk.userEmail || '')} · ${escapeHtml(formatDateTime(tk.createdAt))}</div>
                    ${(tk.messages || []).slice(1).map((m) => m.author === 'ADMIN'
                      ? `<div class="orda-gold-callout" style="margin-top:8px;"><strong>${escapeHtml(t('ui.bankLabel'))}:</strong> ${escapeHtml(m.text)}</div>`
                      : `<div style="margin-top:8px;font-size:13px;"><strong>${escapeHtml(t('ui.clientLabel'))}:</strong> ${escapeHtml(m.text)}</div>`).join('')}
                    ${tk.status !== 'CLOSED' ? `<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                      <input class="orda-input" style="flex:1;min-width:160px;height:36px;" placeholder="${escapeHtml(t('ui.replyPlaceholder'))}" data-ticket-answer="${tk.dbId}" />
                      <button type="button" class="orda-btn-secondary" style="height:36px;font-size:12.5px;" data-ticket-reply="${tk.dbId}">${escapeHtml(t('ui.reply'))}</button>
                      <button type="button" class="orda-btn-secondary" style="height:36px;font-size:12.5px;" data-ticket-close="${tk.dbId}">${escapeHtml(t('ui.close'))}</button>
                    </div>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>`
        }
      </section>
    </div>
  `;
}

function renderClientsTab() {
  const users = [...(state.data.admins || []), ...(state.data.clients || [])];
  const cards = state.data.cards || [];
  const accounts = state.data.accounts || [];

  return `
    <section class="orda-card" style="margin-bottom:20px;">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('admin.clientsTitle'))}</h2>
        <span class="orda-pill orda-pill--blue">${users.length}</span>
      </div>
      <div class="orda-table-wrap">
        <table class="orda-table">
          <thead>
            <tr>
              <th>${escapeHtml(t('admin.colUser'))}</th>
              <th>${escapeHtml(t('admin.colPhone'))}</th>
              <th>${escapeHtml(t('admin.colRole'))}</th>
              <th style="text-align:right;">${escapeHtml(t('common.status'))}</th>
            </tr>
          </thead>
          <tbody>
            ${users
              .map(
                (u) => `
              <tr>
                <td>
                  <div style="font-weight:700;color:var(--orda-text);">${escapeHtml(u.fullName)}</div>
                  <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(u.email || u.username)}</div>
                </td>
                <td style="color:var(--orda-text-secondary);">${escapeHtml(u.phone || '—')}</td>
                <td>
                  <span class="orda-pill ${u.role === 'ADMIN' ? 'orda-pill--gold' : 'orda-pill--blue'}">${escapeHtml(u.role || 'CLIENT')}</span>
                </td>
                <td style="text-align:right;white-space:nowrap;">
                  <span class="orda-pill ${u.active === false ? 'orda-pill--error' : u.loginLocked ? 'orda-pill--gold' : 'orda-pill--success'}">${escapeHtml(u.active === false ? t('ui.blocked') : u.loginLocked ? t('ui.loginLocked') : t('common.active'))}</span>
                  ${u.id !== state.user?.id ? `<button type="button" class="orda-btn-secondary" style="height:30px;padding:0 10px;font-size:12px;margin-left:8px;" data-user-toggle="${u.id}" data-user-active="${u.active === false ? '0' : '1'}">${u.active === false ? t('ui.unblock') : t('ui.block')}</button>` : ''}
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('admin.cardsControlTitle'))}</h2>
        <span class="orda-pill orda-pill--blue">${cards.length}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        ${cards
          .map((card) => {
            const acc = accounts.find(
              (a) => Number(a.id) === Number(card.accountId) || a.accountNumber === card.accountNumber
            );
            const isAdminBlocked = card.status === 'BLOCKED';
            const isClientFrozen = card.status === 'FROZEN';
            const badgeClass = isAdminBlocked
              ? 'orda-pill--error'
              : isClientFrozen
              ? 'orda-pill--gold'
              : 'orda-pill--success';
            const badgeText = isAdminBlocked
              ? t('common.blockedByAdmin')
              : isClientFrozen
              ? t('common.frozenByClient')
              : t('common.active');
            return `
              <div class="orda-admin-card-row">
                <div style="min-width:220px;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong class="tabular" style="font-size:14.5px;color:var(--orda-text);">${escapeHtml(card.maskedNumber)}</strong>
                    <span class="orda-pill ${badgeClass}">
                      ${escapeHtml(badgeText)}
                    </span>
                  </div>
                  <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:4px;">
                    ${escapeHtml(card.holderName)} · ${escapeHtml(card.accountNumber)} (${escapeHtml(acc?.currency || 'KZT')}: ${escapeHtml(formatMoney(acc?.balance || 0, acc?.currency === 'USD' ? '$' : acc?.currency === 'EUR' ? '€' : '₸'))})
                  </div>
                </div>

                <div class="orda-admin-card-controls">
                  <div class="orda-admin-limit-group">
                    <input type="number" min="1000" step="1000" class="orda-input tabular" style="height:38px;width:150px;" data-admin-limit-input="${card.id}" value="${escapeHtml(String(Math.round(Number(card.dailyLimit || 50000))))}" />
                    <button type="button" class="orda-btn-secondary" style="height:38px;padding:0 14px;font-size:12.5px;" data-admin-limit-save="${card.id}">
                      ${escapeHtml(t('admin.limitSaveBtn'))}
                    </button>
                  </div>
                  <button type="button" class="orda-btn-secondary" style="height:38px;padding:0 14px;font-size:12.5px;color:${isAdminBlocked ? 'var(--orda-success)' : 'var(--orda-danger)'};" data-admin-freeze-card="${card.id}">
                    ${escapeHtml(isAdminBlocked ? t('admin.unfreezeBtn') : t('admin.freezeBtn'))}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderShieldTab() {
  const sec = state.data.security;
  const guard = state.data.loginGuard || { fails: 0, isLocked: false };
  const score = computeSecurityScore(sec);
  const scoreText = score >= 80 ? t('security.scoreHigh') : t('security.scoreMedium');
  const shieldItems = Array.isArray(t('security.serverShieldItems')) ? t('security.serverShieldItems') : [];
  const sessions = Array.isArray(sec.sessions) ? sec.sessions : [];

  return `
    <div class="orda-promo-banner" style="margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;">
        <div>
          <div style="font-size:11.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#F5CF74;">ORDA SHIELD · ADMIN CONTROL</div>
          <h2 style="margin:6px 0 6px;font-size:23px;font-weight:700;">${escapeHtml(t('security.scoreLabel'))}: ${score}% — ${escapeHtml(scoreText)}</h2>
          <p style="margin:0;font-size:13.5px;color:rgba(255,255,255,0.85);">
            2FA OTP: <strong>${sec.twoFactorEnabled ? 'ON' : 'OFF'}</strong> · PIN Guard: <strong>${sec.pinEnabled ? 'ON' : 'OFF'}</strong> · Brute-force Guard: <strong>${guard.fails}</strong> locked
          </p>
        </div>
        <button type="button" class="orda-btn-gold" id="admin-lock-now-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          <span>${escapeHtml(t('security.lockNowBtn'))}</span>
        </button>
      </div>
    </div>

    <section class="orda-card" style="margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:4px;">${escapeHtml(t('admin.guardTitle'))}</h2>
          <div style="font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('admin.guardSub'))}</div>
          <div style="margin-top:8px;">
            <span class="orda-pill ${guard.isLocked ? 'orda-pill--error' : 'orda-pill--success'}">
              ${escapeHtml(guard.isLocked ? t('admin.guardLocked') : t('admin.guardClear', { fails: guard.fails }))}
            </span>
          </div>
        </div>
        <button type="button" class="orda-btn-secondary" id="admin-unlock-guard-btn">${escapeHtml(t('admin.guardResetBtn'))}</button>
      </div>
    </section>

    <div class="orda-grid-2" style="margin-bottom:20px;">
      <section class="orda-card" id="pin-card">
        <div class="orda-card-head">
          <div>
            <h2 class="orda-card-title">${escapeHtml(t('security.pinTitle'))}</h2>
            <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.pinSub'))}</div>
          </div>
          <span class="orda-pill ${sec.pinEnabled ? 'orda-pill--success' : 'orda-pill--gold'}">${sec.pinEnabled ? 'PIN ON' : 'PIN OFF'}</span>
        </div>

        <div class="orda-switch-row" style="margin-bottom:14px;">
          <label for="admin-pin-toggle" style="font-size:13.5px;font-weight:600;color:var(--orda-text);cursor:pointer;">${escapeHtml(t('security.pinEnableLabel'))}</label>
          <input type="checkbox" id="admin-pin-toggle" class="orda-toggle" ${sec.pinEnabled ? 'checked' : ''} />
        </div>

        <form id="admin-pin-form" novalidate>
          <div class="orda-grid-2" style="gap:12px;margin-bottom:14px;">
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="admin-pin-input">${escapeHtml(t('security.pinCodeLabel'))}</label>
              <input type="password" inputmode="numeric" maxlength="4" id="admin-pin-input" class="orda-input tabular" placeholder="•••• (1234)" />
            </div>
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="admin-autolock-select">${escapeHtml(t('security.autoLockLabel'))}</label>
              <select id="admin-autolock-select" class="orda-select">
                ${[1, 5, 15]
                  .map((m) => `<option value="${m}" ${Number(sec.autoLockMinutes) === m ? 'selected' : ''}>${m} min</option>`)
                  .join('')}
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
          <div class="orda-switch-row">
            <label for="admin-twofa-toggle" style="font-size:13.5px;font-weight:600;color:var(--orda-text);cursor:pointer;">${escapeHtml(t('security.twoFaEnableLabel'))}</label>
            <input type="checkbox" id="admin-twofa-toggle" class="orda-toggle" ${sec.twoFactorEnabled ? 'checked' : ''} />
          </div>

          <div class="orda-switch-row">
            <label for="admin-block-intl" style="font-size:13.5px;font-weight:600;color:var(--orda-text);cursor:pointer;">${escapeHtml(t('security.blockIntlLabel'))}</label>
            <input type="checkbox" id="admin-block-intl" class="orda-toggle" ${sec.blockInternational ? 'checked' : ''} />
          </div>

          <div class="orda-switch-row">
            <label for="admin-block-online" style="font-size:13.5px;font-weight:600;color:var(--orda-text);cursor:pointer;">${escapeHtml(t('security.blockOnlineLabel'))}</label>
            <input type="checkbox" id="admin-block-online" class="orda-toggle" ${sec.blockOnlinePayments ? 'checked' : ''} />
          </div>
        </div>

        <form id="admin-threshold-form" style="display:flex;gap:10px;align-items:flex-end;">
          <div class="orda-field" style="flex:1;margin-bottom:0;">
            <label class="orda-label" for="admin-twofa-threshold">${escapeHtml(t('security.twoFaThresholdLabel'))}</label>
            <input type="number" min="0" step="1000" id="admin-twofa-threshold" class="orda-input tabular" value="${escapeHtml(String(sec.twoFactorThreshold ?? 20000))}" />
          </div>
          <button type="submit" class="orda-btn-secondary" style="height:46px;padding:0 16px;">${escapeHtml(t('common.save'))}</button>
        </form>
      </section>
    </div>

    <div class="orda-grid-2">
      <section class="orda-card" id="sessions-card">
        <h2 class="orda-card-title">${escapeHtml(t('security.pwdTitle'))}</h2>

        <form id="admin-pwd-form" style="margin-bottom:20px;" novalidate>
          <div class="orda-grid-2" style="gap:12px;margin-bottom:12px;">
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="admin-cur-pwd">${escapeHtml(t('security.curPwdLabel'))}</label>
              <input type="password" id="admin-cur-pwd" class="orda-input" placeholder="orda2026" />
            </div>
            <div class="orda-field" style="margin-bottom:0;">
              <label class="orda-label" for="admin-new-pwd">${escapeHtml(t('security.newPwdLabel'))}</label>
              <input type="password" id="admin-new-pwd" class="orda-input" placeholder="••••••" />
            </div>
          </div>
          ${state.pwdError ? `<div class="orda-alert orda-alert--error" style="margin-bottom:12px;">${escapeHtml(state.pwdError)}</div>` : ''}
          ${state.pwdSuccess ? `<div class="orda-alert orda-alert--success" style="margin-bottom:12px;">${escapeHtml(state.pwdSuccess)}</div>` : ''}
          <button type="submit" class="orda-btn-primary">${escapeHtml(t('security.changePwdBtn'))}</button>
        </form>

        <div style="padding-top:16px;border-top:1px solid var(--orda-border-light);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
            <h3 style="margin:0;font-size:15px;font-weight:700;color:var(--orda-text);">${escapeHtml(t('security.sessionsTitle'))}</h3>
            ${
              sessions.filter((s) => !s.current).length > 0
                ? `<button type="button" class="orda-btn-secondary" id="admin-revoke-sessions-btn" style="height:34px;font-size:12px;color:var(--orda-danger);">${escapeHtml(t('security.revokeSessionsBtn'))}</button>`
                : ''
            }
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${sessions
              .map(
                (s) => `
              <div class="orda-switch-row" style="padding:10px 12px;">
                <div>
                  <div style="font-weight:600;font-size:13px;color:var(--orda-text);">${escapeHtml(translateDynamic(s.device))}</div>
                  <div style="font-size:12px;color:var(--orda-text-muted);">${escapeHtml(s.location)} · ${escapeHtml(s.lastActive)}</div>
                </div>
                ${s.current ? `<span class="orda-pill orda-pill--success">${escapeHtml(t('security.currentSessionBadge'))}</span>` : `<span class="orda-pill orda-pill--blue">Active</span>`}
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('security.serverShieldTitle'))}</h2>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${shieldItems
            .map(
              (item) => `
            <div class="orda-safe-notice" style="padding:12px 14px;">
              <div class="orda-safe-notice-icon" style="width:28px;height:28px;border-radius:8px;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 6L9 17l-5-5"/></svg>
              </div>
              <div style="font-size:13px;font-weight:500;color:var(--orda-text);line-height:1.45;">${escapeHtml(item)}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </section>
    </div>
  `;
}

function renderAuditTab() {
  const rows = getFilteredAudit();
  return `
    <section class="orda-card">
      <div class="orda-card-head" style="flex-wrap:wrap;gap:12px;">
        <div>
          <h2 class="orda-card-title">${escapeHtml(t('security.auditTitle'))}</h2>
          <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.auditSub'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="orda-tabs" style="padding:3px;">
            ${['ALL', 'OK', 'WARN', 'INFO']
              .map(
                (lv) => `
              <button type="button" class="orda-tab-btn ${state.auditFilter === lv ? 'is-active' : ''}" data-audit-filter="${lv}" style="height:30px;padding:0 11px;font-size:12px;">
                ${escapeHtml(lv === 'ALL' ? t('admin.filterAll') : lv)}
              </button>
            `
              )
              .join('')}
          </div>
          <div class="orda-doc-actions orda-no-print">
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="admin-audit-pdf-btn" style="height:36px;font-size:12.5px;">
              ${pdfIconSvg(14)}<span>${escapeHtml(t('admin.exportAuditPdf'))}</span>
            </button>
            <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="admin-audit-print-direct" style="height:36px;font-size:12.5px;">
              ${printerIconSvg(14)}<span>${escapeHtml(t('common.printBtn'))}</span>
            </button>
          </div>
        </div>
      </div>

      ${
        !rows.length
          ? `<div class="orda-empty-state"><p>${escapeHtml(t('common.noData'))}</p></div>`
          : `<div class="orda-table-wrap"><table class="orda-table">
              <thead>
                <tr>
                  <th>${escapeHtml(t('common.date'))}</th>
                  <th>${escapeHtml(t('common.status'))}</th>
                  <th>${escapeHtml(t('transfers.colOp'))}</th>
                  <th>${escapeHtml(t('invest.colDetails'))}</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map(
                    (row) => `
                  <tr>
                    <td style="white-space:nowrap;color:var(--orda-text-secondary);">${escapeHtml(formatDateTime(row.createdAt || row.at))}</td>
                    <td><span class="orda-pill ${levelBadgeClass(row.level)}">${escapeHtml(row.type)}</span></td>
                    <td style="font-weight:600;color:var(--orda-text);">${escapeHtml(translateDynamic(row.title))}</td>
                    <td style="color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(row.details || '—'))}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </section>
  `;
}

function renderPage() {
  document.title = t('admin.pageTitle');
  renderShell({
    activeNavId: TAB_TO_NAV[state.tab] || 'adminOverview',
    user: state.user,
    mode: 'admin',
    onAdminTabSelect: setAdminTab,
    onLanguageChange: renderPage,
  });

  if (!rootEl || !state.data) return;

  let bodyHtml = '';
  if (state.tab === 'clients') bodyHtml = renderClientsTab();
  else if (state.tab === 'shield') bodyHtml = renderShieldTab();
  else if (state.tab === 'audit') bodyHtml = renderAuditTab();
  else bodyHtml = renderOverviewTab();

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div>
        <div class="orda-admin-eyebrow">ADMIN DEPARTMENT · ${escapeHtml(state.user?.email || '')}</div>
        <h1 class="orda-page-title">${escapeHtml(t('admin.title'))}</h1>
        <p class="orda-page-subtitle">${escapeHtml(t('admin.subtitle'))}</p>
      </div>
      <div class="orda-tabs">
        ${VALID_TABS.map((tb) => {
          const navKey = TAB_TO_NAV[tb];
          return `<button type="button" class="orda-tab-btn ${state.tab === tb ? 'is-active' : ''}" data-top-admin-tab="${tb}">${escapeHtml(t(`nav.${navKey}`))}</button>`;
        }).join('')}
      </div>
    </div>

    ${bodyHtml}
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-top-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setAdminTab(btn.getAttribute('data-top-admin-tab')));
  });

  const buildAdminReportPayload = () => {
    const { stats, transactions } = state.data;
    return {
      title: t('admin.overviewTitle'),
      subtitle: t('admin.subtitle'),
      docCode: `ADM-${Date.now().toString().slice(-6)}`,
      fileName: 'ORDA_Admin_Report',
      metaPairs: [
        [t('admin.colUser'), `${state.user?.fullName || 'Admin'} (${state.user?.email || ''})`],
        [t('admin.kpiLiquidity'), formatMoney(stats.totalLiquidityKzt)],
        [t('admin.kpiVolume'), formatMoney(stats.totalVolumeKzt)],
        [t('admin.kpiClients'), `${stats.clientsCount} / ${stats.cardsCount}`],
      ],
      columns: [
        { label: t('common.date') },
        { label: t('transfers.colOp') },
        { label: t('common.account') },
        { label: t('common.sum'), align: 'right' },
      ],
      rows: transactions.slice(0, 20).map((tx) => [
        formatDateTime(tx.createdAt),
        `${translateDynamic(tx.title)} (${tx.txCode})`,
        tx.accountNumber,
        formatMoney(tx.direction === 'IN' ? tx.amount : -Number(tx.amount), '₸', tx.direction === 'IN'),
      ]),
      summaryPairs: [
        [t('admin.kpiLiquidity'), formatMoney(stats.totalLiquidityKzt), true],
        [t('admin.kpiShield'), `${stats.warningEvents} ${t('admin.warningsSuffix')}`, false],
      ],
    };
  };

  document.getElementById('admin-report-pdf-btn')?.addEventListener('click', () => {
    downloadOrdaPdf(buildAdminReportPayload());
  });

  document.getElementById('admin-report-print-direct')?.addEventListener('click', () => {
    printOrdaDocument(buildAdminReportPayload());
  });

  document.querySelectorAll('[data-admin-freeze-card]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cardId = btn.getAttribute('data-admin-freeze-card');
      try {
        await adminToggleCardFreeze(cardId, state.data.cards.find((c) => String(c.id) === String(cardId))?.status === 'BLOCKED');
        state.data = await getAdminDashboardData();
        refreshNotificationsBadge();
        showGlobalNotice(t('security.noticeSaved'));
        renderPage();
      } catch (err) {
        showGlobalNotice(err.message);
      }
    });
  });

  const reload = async () => {
    state.data = await getAdminDashboardData();
    renderPage();
  };
  document.querySelectorAll('[data-ticket-reply]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-ticket-reply');
      const answer = document.querySelector(`[data-ticket-answer="${id}"]`)?.value || '';
      try {
        await adminReplyTicket(id, answer);
        showGlobalNotice(t('security.noticeSaved'));
        await reload();
      } catch (err) {
        showGlobalNotice(err.message);
      }
    });
  });
  document.querySelectorAll('[data-ticket-close]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await adminCloseTicket(btn.getAttribute('data-ticket-close')).catch((err) => showGlobalNotice(err.message));
      await reload();
    });
  });
  document.querySelectorAll('[data-user-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await adminSetUserActive(btn.getAttribute('data-user-toggle'), btn.getAttribute('data-user-active') === '0');
        await reload();
      } catch (err) {
        showGlobalNotice(err.message);
      }
    });
  });

  document.querySelectorAll('[data-admin-limit-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cardId = btn.getAttribute('data-admin-limit-save');
      const input = document.querySelector(`[data-admin-limit-input="${cardId}"]`);
      try {
        await adminUpdateCardLimit(cardId, input?.value || 50000);
        state.data = await getAdminDashboardData();
        showGlobalNotice(t('security.noticeSaved'));
        renderPage();
      } catch (err) {
        showGlobalNotice(err.message);
      }
    });
  });

  document.getElementById('admin-lock-now-btn')?.addEventListener('click', () => {
    lockScreenNow();
  });

  document.getElementById('admin-unlock-guard-btn')?.addEventListener('click', async () => {
    await adminUnlockLoginGuard();
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-pin-toggle')?.addEventListener('change', async (e) => {
    await updateSecuritySettings({ pinEnabled: e.target.checked });
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-pin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawPin = (document.getElementById('admin-pin-input')?.value || '').trim();
    const mins = Number(document.getElementById('admin-autolock-select')?.value || 5);
    state.pinError = '';
    if (rawPin && !/^\d{4}$/.test(rawPin)) {
      state.pinError = t('ui.pinFourDigits');
      renderPage();
      return;
    }
    const patch = { autoLockMinutes: mins };
    if (rawPin) patch.pinCode = rawPin;
    await updateSecuritySettings(patch);
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-twofa-toggle')?.addEventListener('change', async (e) => {
    await updateSecuritySettings({ twoFactorEnabled: e.target.checked });
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-block-intl')?.addEventListener('change', async (e) => {
    await updateSecuritySettings({ blockInternational: e.target.checked });
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-block-online')?.addEventListener('change', async (e) => {
    await updateSecuritySettings({ blockOnlinePayments: e.target.checked });
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-threshold-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = Number(document.getElementById('admin-twofa-threshold')?.value || 20000);
    await updateSecuritySettings({ twoFactorThreshold: Math.max(0, val) });
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.getElementById('admin-pwd-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('admin-cur-pwd')?.value || '';
    const newPassword = document.getElementById('admin-new-pwd')?.value || '';
    state.pwdError = '';
    state.pwdSuccess = '';
    try {
      await changeUserPassword({ currentPassword, newPassword });
      await getSecurityState();
      state.data = await getAdminDashboardData();
      state.pwdSuccess = t('security.noticeSaved');
      showGlobalNotice(t('security.noticeSaved'));
      renderPage();
    } catch (err) {
      state.pwdError = err.message;
      renderPage();
    }
  });

  document.getElementById('admin-revoke-sessions-btn')?.addEventListener('click', async () => {
    await terminateOtherSessions();
    state.data = await getAdminDashboardData();
    showGlobalNotice(t('security.noticeSaved'));
    renderPage();
  });

  document.querySelectorAll('[data-audit-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.auditFilter = btn.getAttribute('data-audit-filter') || 'ALL';
      renderPage();
    });
  });

  const buildAdminAuditPayload = () => {
    const rows = getFilteredAudit();
    return {
      title: t('security.auditTitle'),
      subtitle: t('security.auditSub'),
      docCode: `SHD-${Date.now().toString().slice(-6)}`,
      fileName: 'ORDA_Shield_Audit',
      metaPairs: [
        [t('admin.colUser'), state.user?.email || ''],
        [t('common.status'), state.auditFilter],
        ['Events', String(rows.length)],
      ],
      columns: [
        { label: t('common.date') },
        { label: t('common.status') },
        { label: t('transfers.colOp') },
        { label: t('invest.colDetails') },
      ],
      rows: rows.slice(0, 35).map((r) => [
        formatDateTime(r.createdAt || r.at),
        `${r.type} (${r.level})`,
        r.title,
        r.details || '—',
      ]),
    };
  };

  document.getElementById('admin-audit-pdf-btn')?.addEventListener('click', () => {
    downloadOrdaPdf(buildAdminAuditPayload());
  });

  document.getElementById('admin-audit-print-direct')?.addEventListener('click', () => {
    printOrdaDocument(buildAdminAuditPayload());
  });
}

async function init() {
  readTabFromHash();
  const user = await getCurrentUser();
  if (user?.role !== 'ADMIN') {
    window.location.replace('/login.html?tab=admin');
    return;
  }
  state.user = user;
  state.data = await getAdminDashboardData();
  renderPage();
}

window.addEventListener('hashchange', () => {
  readTabFromHash();
  renderPage();
});

init();
