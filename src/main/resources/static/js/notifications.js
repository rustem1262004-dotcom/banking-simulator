// Экран «Уведомления» для телефона: полный список вместо маленького выпадающего окна.
import { getCurrentUser, getNotifications, markAllNotificationsRead, clearNotifications } from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml } from './utils.js';
import { renderShell, refreshNotificationsBadge, openOrdaAiDrawer, showGlobalNotice } from './layout.js';
import { mt, icon } from './mobile-app.js';

const rootEl = document.getElementById('notifications-content-root');

const state = { user: null, items: [], loading: true, error: '' };

const ICON_OF_TYPE = { WARN: 'shield', IN: 'wallet', OUT: 'transfer' };
const TONE_OF_TYPE = { WARN: 'red', IN: 'green', OUT: 'blue' };

function notifText(n) {
  const amount =
    n.amount !== null && n.amount !== undefined
      ? n.currency === '%'
        ? `${Math.round(Number(n.amount))}%`
        : formatMoney(n.amount, n.currency || '₸')
      : '';
  const account = translateDynamic(n.account || '');
  return {
    title: n.titleKey ? t(n.titleKey, { amount }) : n.titleText || '',
    message: n.msgKey ? t(n.msgKey, { amount, account }) : n.msgText || '',
  };
}

function renderPage() {
  if (!rootEl) return;
  document.title = `ORDA Digital — ${mt('notifications')}`;
  renderShell({
    activeNavId: 'notifications',
    user: state.user || { fullName: '...', initials: 'Р' },
    onLanguageChange: renderPage,
  });
  refreshNotificationsBadge();

  const rows = state.items
    .map((n) => {
      const { title, message } = notifText(n);
      const tone = TONE_OF_TYPE[n.type] || 'gold';
      const inner = `
        <span class="orda-m-row-icon orda-m-row-icon--${tone}">${icon(ICON_OF_TYPE[n.type] || 'bell', 21)}</span>
        <span class="orda-m-row-main">
          <span class="orda-m-notif-top">
            <strong>${escapeHtml(title)}</strong>
            <time>${escapeHtml(formatDateTime(n.createdAt))}</time>
          </span>
          <small class="orda-m-notif-msg">${escapeHtml(message)}</small>
        </span>
        ${n.read ? '' : '<span class="orda-m-unread" aria-hidden="true"></span>'}`;
      return n.actionHref
        ? `<a href="${escapeHtml(n.actionHref)}" class="orda-m-row orda-m-row--notif">${inner}</a>`
        : `<div class="orda-m-row orda-m-row--notif">${inner}</div>`;
    })
    .join('');

  rootEl.innerHTML = `
    <div class="orda-m-notifs">
      <div class="orda-m-page-head">
        <h1 class="orda-m-page-title">${escapeHtml(mt('notifications'))}</h1>
        ${state.items.length ? `<button type="button" class="orda-m-link-btn" id="notif-clear">${escapeHtml(mt('clearAll'))}</button>` : ''}
      </div>

      ${state.items.some((n) => !n.read) ? `<button type="button" class="orda-m-link-btn orda-m-link-btn--center" id="notif-read-all">${escapeHtml(mt('markAllRead'))}</button>` : ''}

      <div class="orda-m-quick2">
        <button type="button" class="orda-m-quick-tile" id="notif-ai">
          <span class="orda-m-row-icon orda-m-row-icon--gold">${icon('support', 22)}</span>
          <span>${escapeHtml(mt('writeAi'))}</span>
        </button>
        <a href="/support.html" class="orda-m-quick-tile">
          <span class="orda-m-row-icon">${icon('bell', 22)}</span>
          <span>${escapeHtml(mt('supportChat'))}</span>
        </a>
      </div>

      ${
        state.loading
          ? '<div class="orda-skeleton" style="height:260px;border-radius:20px;"></div>'
          : state.error
          ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>`
          : rows
          ? `<section class="orda-m-block"><div class="orda-m-list">${rows}</div></section>`
          : `<div class="orda-m-empty">${icon('bell', 34)}<p>${escapeHtml(mt('emptyNotif'))}</p></div>`
      }
    </div>
  `;

  document.getElementById('notif-ai')?.addEventListener('click', () => openOrdaAiDrawer());
  document.getElementById('notif-read-all')?.addEventListener('click', async () => {
    try {
      state.items = (await markAllNotificationsRead()) || state.items.map((n) => ({ ...n, read: true }));
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message || 'Error');
    }
  });
  document.getElementById('notif-clear')?.addEventListener('click', async () => {
    try {
      await clearNotifications();
      state.items = [];
      renderPage();
    } catch (err) {
      showGlobalNotice(err.message || 'Error');
    }
  });
}

async function init() {
  renderPage();
  try {
    const [user, items] = await Promise.all([getCurrentUser(), getNotifications()]);
    state.user = user;
    state.items = Array.isArray(items) ? items : [];
  } catch (err) {
    state.error = err.message || 'Error';
  }
  state.loading = false;
  renderPage();
}

init();
