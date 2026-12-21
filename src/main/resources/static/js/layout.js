// Общий каркас ORDA Digital: точный логотип-книга, шёлковые золотые волны с кантом,
// Halyk-стиль мега-меню разделов, переключатель фона (default/light/dark),
// живые уведомления (со сбросом красной точки при открытии) и глобальный ORDA AI ассистент.
import { getLang, setLang, t, translateDynamic } from './i18n.js';
import {
  logoutSession,
  getNotifications,
  markAllNotificationsRead,
  clearNotifications,
  resetAllDemoData,
  askOrdaAi,
  getSecurityState,
  requestSecurityOtp,
  verifySecurityPin,
  logSecurityEvent,
  getAvailableAiModels,
  getAccounts,
  getCards,
  getAllTransactions,
  getInvestState,
  getSavingsAccounts,
  getSavingsGoals,
  getDepositProducts,
  getCreditPrograms,
  getEducationContracts,
  getServiceCatalog,
  getBonusesSummary,
  getPaymentTemplates,
} from './api.js';
import { formatMoney, formatDateTime, escapeHtml } from './utils.js';
import { mountMobileApp } from './mobile-app.js';

const THEMES = ['default', 'light', 'dark'];

export function getTheme() {
  const saved = localStorage.getItem('orda_theme');
  return THEMES.includes(saved) ? saved : 'default';
}

export function setTheme(theme) {
  const next = THEMES.includes(theme) ? theme : 'default';
  localStorage.setItem('orda_theme', next);
  document.documentElement.setAttribute('data-theme', next);
  document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-theme-pick') === next);
  });
}

// Инициализируем сохранённую тему сразу при загрузке модуля
document.documentElement.setAttribute('data-theme', getTheme());

const NAV_ITEMS = [
  { id: 'home', href: '/index.html', icon: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>' },
  { id: 'cards', href: '/cards.html', icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>' },
  { id: 'transfers', href: '/transfers.html', icon: '<path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/>' },
  { id: 'payments', href: '/payments.html', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>' },
  { id: 'credits', href: '/credits.html', icon: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>' },
  { id: 'savings', href: '/savings.html', icon: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>' },
  { id: 'education', href: '/education.html', icon: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>' },
  { id: 'bonuses', href: '/bonuses.html', icon: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>' },
  { id: 'support', href: '/support.html', icon: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>' },
];

const SECONDARY_ITEMS = [
  { id: 'settings', href: '/settings.html', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' },
];

const ADMIN_ITEMS = [
  { id: 'adminOverview', tab: 'overview', icon: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>' },
  { id: 'adminClients', tab: 'clients', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { id: 'adminShield', tab: 'shield', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>' },
  { id: 'adminAudit', tab: 'audit', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>' },
];

const INVEST_ITEMS = [
  { id: 'stocks', tab: 'stocks', icon: '<path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/>' },
  { id: 'exchange', tab: 'exchange', icon: '<path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/>' },
  { id: 'investHistory', tab: 'history', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
  { id: 'investAccount', tab: 'account', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>' },
];

// Точный 3D-логотип ORDA Digital (многослойная золотая раскрытая книга с отделёнными страницами)
export const ORDA_BOOK_SVG = `
  <!-- Логотип ORDA: казахский орнамент «қошқар мүйіз» (рога барана) -->
  <svg width="42" height="42" viewBox="5 5 34 34" fill="none" aria-hidden="true">
    <defs><linearGradient id="odLogoGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe0a2"/><stop offset=".5" stop-color="#e5b862"/><stop offset="1" stop-color="#b8852f"/></linearGradient></defs>
    <g stroke="url(#odLogoGold)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(0 22 22)"/><path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(0 22 22) translate(44 0) scale(-1 1)"/>
      <path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(90 22 22)"/><path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(90 22 22) translate(44 0) scale(-1 1)"/>
      <path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(180 22 22)"/><path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(180 22 22) translate(44 0) scale(-1 1)"/>
      <path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(270 22 22)"/><path d="M22 18.5 C22 11 27 6.5 32.5 8.5 C37 10.2 36.5 16.5 32 16.8 C29.3 17 28.4 14 30.5 12.8" transform="rotate(270 22 22) translate(44 0) scale(-1 1)"/>
    </g>
    <path d="M22 17.5 L26.5 22 L22 26.5 L17.5 22 Z" fill="url(#odLogoGold)"/>
  </svg>
`;

function filterNotificationList(notifs, filterMode = 'all') {
  if (!Array.isArray(notifs)) return [];
  if (filterMode === 'smart') {
    return notifs.filter((n) => n.smartCategory === 'smart');
  }
  if (filterMode === 'security') {
    return notifs.filter(
      (n) =>
        n.smartCategory === 'security' ||
        String(n.titleKey || '').startsWith('notif.sec') ||
        String(n.titleText || '').includes('Shield')
    );
  }
  return notifs;
}

function renderNotificationRows(notifs) {
  const filterMode = window.__ordaNotifFilter || 'all';
  window.__ordaLastNotifications = Array.isArray(notifs) ? notifs : [];
  const visible = filterNotificationList(notifs, filterMode);

  if (!visible.length) {
    return `<div style="padding:18px 8px; text-align:center; font-size:13px; color:var(--orda-text-muted);">${escapeHtml(t('notif.empty'))}</div>`;
  }

  return visible
    .slice(0, 10)
    .map((n) => {
      const formattedAmt =
        n.amount !== null && n.amount !== undefined
          ? n.currency === '%'
            ? `${Math.round(Number(n.amount))}%`
            : formatMoney(n.amount, n.currency || '₸')
          : '';
      const localizedAccount = translateDynamic(n.account || '');
      const title = n.titleKey ? t(n.titleKey, { amount: formattedAmt }) : n.titleText || '';
      const message = n.msgKey
        ? t(n.msgKey, { amount: formattedAmt, account: localizedAccount })
        : n.msgText || '';
      const dotColor =
        n.type === 'WARN'
          ? '#DC2626'
          : n.type === 'IN'
          ? '#16A34A'
          : n.type === 'OUT'
          ? '#2347D6'
          : '#E8B04A';
      const inner = `
        <span style="width:8px; height:8px; border-radius:50%; background:${dotColor}; margin-top:5px; flex-shrink:0; opacity:${n.read ? '0.45' : '1'};"></span>
        <div style="flex:1; min-width:0;">
          <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
            <strong style="color:var(--orda-text); font-size:13px;">${escapeHtml(title)}</strong>
            <span style="font-size:11px; color:var(--orda-text-muted); white-space:nowrap;">${escapeHtml(formatDateTime(n.createdAt))}</span>
          </div>
          <div style="margin-top:2px; line-height:1.38;">${escapeHtml(message)}</div>
        </div>
      `;
      if (n.actionHref) {
        return `<a href="${escapeHtml(n.actionHref)}" class="orda-notif-row is-clickable">${inner}</a>`;
      }
      return `<div class="orda-notif-row">${inner}</div>`;
    })
    .join('');
}

export async function refreshNotificationsBadge() {
  const notifs = await getNotifications().catch(() => []);
  const hasUnread = notifs.some((n) => !n.read);
  const dotEl = document.getElementById('orda-notif-dot');
  const listEl = document.getElementById('orda-notif-list');
  if (dotEl) {
    dotEl.style.display = hasUnread ? 'block' : 'none';
  }
  if (listEl) {
    listEl.innerHTML = renderNotificationRows(notifs);
  }
}

// Инициализация Halyk-стиля всплывающего мега-меню разделов при наведении на сайдбар
// с защитой от диагонального смещения курсора (hover-intent) и стабильным переключением
function setupMegaFlyout(sidebarEl) {
  if (!sidebarEl) return;
  let flyout = document.getElementById('orda-mega-flyout');
  if (!flyout) {
    flyout = document.createElement('div');
    flyout.id = 'orda-mega-flyout';
    flyout.className = 'orda-mega-flyout';
    document.body.appendChild(flyout);
  }

  let hideTimer = null;
  let switchTimer = null;
  let activeNavId = null;
  let lastPointerX = 0;
  let lastMoveTs = 0;
  let movingRightward = false;

  if (!window.__ordaMegaPointerBound) {
    document.addEventListener(
      'mousemove',
      (ev) => {
        const now = performance.now();
        const dx = ev.clientX - lastPointerX;
        if (now - lastMoveTs < 120) {
          movingRightward = dx > 1.2;
        } else {
          movingRightward = false;
        }
        lastPointerX = ev.clientX;
        lastMoveTs = now;
      },
      { passive: true },
    );
    window.__ordaMegaPointerBound = true;
  }

  const cancelHide = () => {
    clearTimeout(hideTimer);
    hideTimer = null;
  };

  const cancelSwitch = () => {
    clearTimeout(switchTimer);
    switchTimer = null;
  };

  const hideFlyout = () => {
    cancelSwitch();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      flyout.classList.remove('is-open');
      activeNavId = null;
    }, 520);
  };

  const showForItem = (itemEl) => {
    if (window.innerWidth < 1000) return;
    const navId = itemEl.getAttribute('data-nav-id');
    const rawData = t(`megaMenu.${navId}`);
    if (!rawData || typeof rawData !== 'object' || !Array.isArray(rawData.columns)) return;
    const data = rawData;

    cancelHide();
    if (activeNavId === navId && flyout.classList.contains('is-open')) {
      return;
    }
    activeNavId = navId;

    const rect = itemEl.getBoundingClientRect();
    const clampedTop = Math.min(Math.max(rect.top - 24, 68), Math.max(80, window.innerHeight - 340));
    flyout.style.top = `${clampedTop}px`;

    flyout.innerHTML = `
      <div class="orda-mega-head">
        <h3 class="orda-mega-title">${escapeHtml(data.title)}</h3>
        ${data.badge ? `<span class="orda-pill orda-pill--gold">${escapeHtml(data.badge)}</span>` : ''}
      </div>
      <div class="orda-mega-cols">
        ${data.columns
          .map(
            (col) => `
          <div>
            <h4 class="orda-mega-col-title">${escapeHtml(col.heading)}</h4>
            <div class="orda-mega-links">
              ${col.links
                .map(
                  (lnk) => `
                <a href="${escapeHtml(lnk.href)}" class="orda-mega-link" ${lnk.href === '#orda-ai' ? 'data-mega-ai="1"' : ''}>
                  <span>${escapeHtml(lnk.label)}</span>
                  ${lnk.badge ? `<span class="orda-pill orda-pill--blue" style="font-size:10.5px;padding:2px 7px;">${escapeHtml(lnk.badge)}</span>` : '<span style="color:var(--orda-text-muted);font-size:12px;">→</span>'}
                </a>
              `,
                )
                .join('')}
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
    `;

    flyout.querySelectorAll('a.orda-mega-link').forEach((a) => {
      a.addEventListener('click', (e) => {
        if (a.hasAttribute('data-mega-ai')) {
          e.preventDefault();
          flyout.classList.remove('is-open');
          activeNavId = null;
          openOrdaAiDrawer();
          return;
        }
        flyout.classList.remove('is-open');
        activeNavId = null;
      });
    });

    flyout.classList.add('is-open');
  };

  sidebarEl.querySelectorAll('.orda-nav-item[data-nav-id]').forEach((item) => {
    item.addEventListener('mouseenter', () => {
      cancelHide();
      const targetId = item.getAttribute('data-nav-id');
      if (flyout.classList.contains('is-open') && activeNavId && activeNavId !== targetId && movingRightward) {
        cancelSwitch();
        switchTimer = setTimeout(() => {
          showForItem(item);
        }, 180);
      } else {
        cancelSwitch();
        showForItem(item);
      }
    });
    item.addEventListener('mouseleave', () => {
      cancelSwitch();
      hideFlyout();
    });
  });

  if (!flyout.dataset.bound) {
    flyout.addEventListener('mouseenter', () => {
      cancelSwitch();
      cancelHide();
    });
    flyout.addEventListener('mousemove', () => {
      cancelSwitch();
      cancelHide();
    });
    flyout.addEventListener('mouseleave', hideFlyout);
    flyout.dataset.bound = '1';
  }
}

// Глобальный помощник ORDA AI (кнопка + выдвижной чат на всех страницах)
export function openOrdaAiDrawer(prefillQuestion = '') {
  const drawer = document.getElementById('orda-ai-drawer');
  if (drawer) {
    drawer.classList.add('is-open');
    const input = document.getElementById('orda-ai-input');
    if (prefillQuestion && input) {
      input.value = prefillQuestion;
    }
    input?.focus();
  }
}

function mountOrdaAiAssistant() {
  if (!window.__ordaAiState) {
    const savedPref = localStorage.getItem('orda_ai_model');
    const normalizedPref = savedPref === 'openrouter' ? 'openrouter' : 'claude-haiku';
    localStorage.setItem('orda_ai_model', normalizedPref);
    window.__ordaAiState = {
      loading: false,
      messages: [],
      modelPreference: normalizedPref,
      models: window.__ordaAiModels || [
        { id: 'claude-haiku', label: 'Claude 3.5 Haiku (Anthropic)', configured: false, fallbackActive: true },
        { id: 'openrouter', label: 'OpenRouter', configured: false, fallbackActive: true },
      ],
    };
  }

  let fab = document.getElementById('orda-ai-fab');
  if (!fab) {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'orda-ai-fab';
    fab.className = 'orda-ai-fab';
    document.body.appendChild(fab);
  }
  fab.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4C858" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.5L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.5z"/>
      <path d="M5 19l1-2 2-1-2-1-1-2-1 2-2 1 2 1z"/>
    </svg>
    <span>${escapeHtml(t('ai.fabLabel'))}</span>
  `;

  let drawer = document.getElementById('orda-ai-drawer');
  if (!drawer) {
    drawer = document.createElement('section');
    drawer.id = 'orda-ai-drawer';
    drawer.className = 'orda-ai-drawer';
    document.body.appendChild(drawer);
  }

  const renderDrawerContent = () => {
    const prompts = t('ai.prompts') || [];
    const msgs = window.__ordaAiState.messages;
    const isLoading = window.__ordaAiState.loading;
    const models = window.__ordaAiState.models || [];
    const activePref = window.__ordaAiState.modelPreference || 'auto';

    drawer.innerHTML = `
      <div class="orda-ai-header">
        <div>
          <div style="font-size:15px;font-weight:700;">${escapeHtml(t('ai.title'))}</div>
          <div style="font-size:11.5px;opacity:0.84;">${escapeHtml(t('ai.subtitle'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" id="orda-ai-clear" title="${escapeHtml(t('ai.clearBtn'))}" style="padding:5px 9px;border-radius:8px;background:rgba(255,255,255,0.14);color:#fff;font-size:11px;font-weight:600;">
            ${escapeHtml(t('ai.clearBtn'))}
          </button>
          <button type="button" id="orda-ai-close" style="width:28px;height:28px;border-radius:8px;background:rgba(255,255,255,0.14);color:#fff;font-size:16px;">✕</button>
        </div>
      </div>

      <div class="orda-ai-body" id="orda-ai-messages">
        <div class="orda-ai-msg is-ai">${escapeHtml(t('ai.welcome'))}</div>
        ${msgs
          .map(
            (m, idx) => `
          <div class="orda-ai-msg ${m.role === 'user' ? 'is-user' : 'is-ai'}" ${
              idx === msgs.length - 1 && m.streaming ? 'id="orda-ai-live-bubble"' : ''
            }>${escapeHtml(m.text)}</div>
        `,
          )
          .join('')}
        ${
          isLoading && (!msgs.length || !msgs[msgs.length - 1]?.streaming)
            ? `<div class="orda-ai-msg is-ai" id="orda-ai-live-bubble" style="opacity:0.78;">${escapeHtml(t('ai.thinking'))}</div>`
            : ''
        }
      </div>

      ${
        msgs.length === 0 && Array.isArray(prompts)
          ? `
        <div class="orda-ai-prompts">
          ${prompts
            .map(
              (p) => `<button type="button" class="orda-ai-prompt-btn" data-ai-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`,
            )
            .join('')}
        </div>
      `
          : ''
      }

      <div class="orda-ai-footer">
        <form class="orda-ai-input-row" id="orda-ai-form">
          <input type="text" class="orda-input" id="orda-ai-input" placeholder="${escapeHtml(t('ai.placeholder'))}" style="height:40px;font-size:13px;" ${isLoading ? 'disabled' : ''} />
          <button type="submit" class="orda-btn-primary" style="width:auto;height:40px;padding:0 14px;font-size:13px;" ${isLoading ? 'disabled' : ''}>
            ${escapeHtml(t('ai.sendBtn'))}
          </button>
        </form>
        <div style="margin-top:6px;font-size:10.5px;color:var(--orda-text-muted);text-align:center;">${escapeHtml(t('ai.note'))}</div>
      </div>
    `;

    const msgContainer = document.getElementById('orda-ai-messages');
    if (msgContainer) msgContainer.scrollTop = msgContainer.scrollHeight;

    document.getElementById('orda-ai-close')?.addEventListener('click', () => {
      drawer.classList.remove('is-open');
    });

    document.getElementById('orda-ai-clear')?.addEventListener('click', () => {
      window.__ordaAiState.messages = [];
      renderDrawerContent();
    });

    document.getElementById('orda-ai-model-select')?.addEventListener('change', (e) => {
      const next = e.target.value;
      window.__ordaAiState.modelPreference = next;
      localStorage.setItem('orda_ai_model', next);
    });

    const submitQuestion = async (text) => {
      const clean = String(text || '').trim();
      if (!clean || window.__ordaAiState.loading) return;
      const historyBefore = window.__ordaAiState.messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
      window.__ordaAiState.messages.push({ role: 'user', text: clean });
      window.__ordaAiState.messages.push({ role: 'ai', text: t('ai.thinking'), streaming: true });
      window.__ordaAiState.loading = true;
      renderDrawerContent();

      let finalReply = '';
      try {
        const res = await askOrdaAi({
          message: clean,
          lang: getLang(),
          history: historyBefore,
          modelPreference: window.__ordaAiState.modelPreference,
          onChunk: (partial) => {
            finalReply = partial;
            const last = window.__ordaAiState.messages[window.__ordaAiState.messages.length - 1];
            if (last && last.role === 'ai') last.text = partial;
            const liveBubble = document.getElementById('orda-ai-live-bubble');
            if (liveBubble) {
              liveBubble.style.opacity = '1';
              liveBubble.textContent = partial;
              const container = document.getElementById('orda-ai-messages');
              if (container) container.scrollTop = container.scrollHeight;
            }
          },
        });
        const replyText = typeof res === 'string' ? res : res?.reply || finalReply;
        const last = window.__ordaAiState.messages[window.__ordaAiState.messages.length - 1];
        if (last && last.role === 'ai') {
          last.text = replyText || 'Не удалось получить ответ. Попробуйте ещё раз.';
          last.streaming = false;
        }
      } catch (err) {
        const last = window.__ordaAiState.messages[window.__ordaAiState.messages.length - 1];
        if (last && last.role === 'ai') {
          last.text = err.message || 'AI error';
          last.streaming = false;
        }
      } finally {
        window.__ordaAiState.loading = false;
        renderDrawerContent();
        document.getElementById('orda-ai-input')?.focus();
      }
    };

    drawer.querySelectorAll('[data-ai-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => submitQuestion(btn.getAttribute('data-ai-prompt')));
    });

    document.getElementById('orda-ai-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('orda-ai-input');
      submitQuestion(input?.value);
    });
  };

  renderDrawerContent();

  if (!window.__ordaAiModelsLoaded) {
    window.__ordaAiModelsLoaded = true;
    getAvailableAiModels().then((list) => {
      if (Array.isArray(list) && list.length > 0) {
        const allowed = list.filter((m) => m.id === 'claude-haiku' || m.id === 'openrouter');
        if (allowed.length > 0) {
          window.__ordaAiModels = allowed;
          window.__ordaAiState.models = allowed;
          if (!allowed.some((m) => m.id === window.__ordaAiState.modelPreference)) {
            window.__ordaAiState.modelPreference = allowed[0].id;
            localStorage.setItem('orda_ai_model', allowed[0].id);
          }
          renderDrawerContent();
        }
      }
    });
  }

  fab.onclick = () => {
    drawer.classList.toggle('is-open');
    if (drawer.classList.contains('is-open')) {
      document.getElementById('orda-ai-input')?.focus();
    }
  };
}

export function renderShell({
  activeNavId,
  user,
  onLanguageChange,
  mode = 'bank',
  onInvestTabSelect = null,
  onAdminTabSelect = null,
}) {
  const sidebarEl = document.getElementById('orda-sidebar');
  const topbarEl = document.getElementById('orda-topbar');
  const footerEl = document.getElementById('orda-footer');
  const currentLang = getLang();
  const currentTheme = getTheme();
  const isAdminUser = user?.role === 'ADMIN';
  document.documentElement.lang = currentLang;
  document.documentElement.setAttribute('data-theme', currentTheme);
  mountMobileApp({ activeNavId, mode });

  if (sidebarEl) {
    sidebarEl.classList.toggle('is-admin-sidebar', mode === 'admin');
    const buildLinks = (items) =>
      items
        .map((item) => {
          const isActive = item.id === activeNavId;
          if (mode === 'invest' && item.tab) {
            return `
              <button type="button"
                      data-invest-tab="${item.tab}"
                      class="orda-nav-item ${isActive ? 'is-active' : ''}"
                      style="width:100%; text-align:left;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  ${item.icon}
                </svg>
                <span>${escapeHtml(t(`nav.${item.id}`))}</span>
              </button>
            `;
          }
          if (mode === 'admin' && item.tab) {
            return `
              <button type="button"
                      data-admin-tab="${item.tab}"
                      class="orda-nav-item ${isActive ? 'is-active' : ''}"
                      style="width:100%; text-align:left;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  ${item.icon}
                </svg>
                <span>${escapeHtml(t(`nav.${item.id}`))}</span>
              </button>
            `;
          }
          return `
            <a href="${item.href}"
               data-nav-id="${item.id}"
               class="orda-nav-item ${isActive ? 'is-active' : ''}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                ${item.icon}
              </svg>
              <span>${escapeHtml(t(`nav.${item.id}`))}</span>
            </a>
          `;
        })
        .join('');

    let sidebarMainHtml = '';
    if (mode === 'invest') {
      sidebarMainHtml = `
        <a href="/index.html" class="orda-sidebar-back-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          <span>${escapeHtml(t('nav.backToBank'))}</span>
        </a>
        <nav class="orda-nav" id="orda-nav-list" aria-label="Invest navigation">
          ${buildLinks(INVEST_ITEMS)}
        </nav>
        <button type="button" class="orda-sidebar-reset-btn" id="orda-sidebar-reset-btn">
          ${escapeHtml(t('nav.resetDemoShort'))}
        </button>
      `;
    } else if (mode === 'admin') {
      sidebarMainHtml = `
        <a href="/index.html" class="orda-sidebar-back-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M12 12v8"/></svg>
          <span>${escapeHtml(t('admin.openClientView'))}</span>
        </a>
        <nav class="orda-nav" id="orda-nav-list" aria-label="Admin navigation">
          ${buildLinks(ADMIN_ITEMS)}
        </nav>
      `;
    } else {
      sidebarMainHtml = `
        ${
          isAdminUser
            ? `<a href="/admin.html" class="orda-sidebar-back-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>${escapeHtml(t('nav.backToAdmin'))}</span>
              </a>`
            : ''
        }
        <nav class="orda-nav" id="orda-nav-list" aria-label="Navigation">
          ${buildLinks(NAV_ITEMS)}
          <div class="orda-nav-divider"></div>
          ${buildLinks(SECONDARY_ITEMS)}
        </nav>
      `;
    }

    sidebarEl.innerHTML = `
      <svg class="orda-sidebar-wave-mid" viewBox="0 0 234 150" fill="none" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <filter id="ordaSilkSoftTop" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="2.2"/>
          </filter>
          <linearGradient id="ordaSilkGoldRimTop" x1="18" y1="110" x2="234" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#0C1C4F" stop-opacity="0"/>
            <stop offset="28%" stop-color="#6B6462" stop-opacity="0.48"/>
            <stop offset="68%" stop-color="#B8955F" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#D3AC6E" stop-opacity="0.82"/>
          </linearGradient>
          <linearGradient id="ordaSilkGoldFoldTop" x1="20" y1="138" x2="234" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#0A1A4B" stop-opacity="0"/>
            <stop offset="45%" stop-color="#2E3F75" stop-opacity="0.78"/>
            <stop offset="85%" stop-color="#192D6D" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#0D1F5A" stop-opacity="1"/>
          </linearGradient>
        </defs>
        <path d="M-8 112 C48 104, 118 42, 238 14 L238 150 L-8 150 Z" fill="url(#ordaSilkGoldRimTop)" filter="url(#ordaSilkSoftTop)"/>
        <path d="M-8 134 C68 112, 134 86, 238 56 L238 150 L-8 150 Z" fill="url(#ordaSilkGoldFoldTop)"/>
      </svg>

      <svg class="orda-sidebar-wave-bottom" viewBox="0 0 234 150" fill="none" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <filter id="ordaSilkSoftBot" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="2.5"/>
          </filter>
          <linearGradient id="ordaSilkGoldRimBot" x1="8" y1="142" x2="210" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#EAD09A" stop-opacity="0.86"/>
            <stop offset="42%" stop-color="#B99660" stop-opacity="0.76"/>
            <stop offset="76%" stop-color="#3C4E86" stop-opacity="0.52"/>
            <stop offset="100%" stop-color="#132B73" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="ordaSilkDeepBot" x1="18" y1="150" x2="234" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#9A8579" stop-opacity="0.82"/>
            <stop offset="35%" stop-color="#304178" stop-opacity="0.88"/>
            <stop offset="75%" stop-color="#0F2360" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#0B1B4B" stop-opacity="1"/>
          </linearGradient>
        </defs>
        <path d="M-12 138 C62 84, 154 44, 244 26 L244 152 L-12 152 Z" fill="url(#ordaSilkGoldRimBot)" filter="url(#ordaSilkSoftBot)"/>
        <path d="M-12 150 C74 102, 160 72, 244 58 L244 152 L-12 152 Z" fill="url(#ordaSilkDeepBot)"/>
      </svg>

      <div class="orda-brand">
        <a href="${mode === 'admin' ? '/admin.html' : '/index.html'}" class="orda-brand-lockup">
          <div class="orda-brand-logo">${ORDA_BOOK_SVG}</div>
          <div class="orda-brand-title">
            ORDA<span>${mode === 'admin' ? 'Admin' : 'Digital'}</span>
          </div>
        </a>
        <div class="orda-brand-sub">${escapeHtml(mode === 'admin' ? 'ORDA Shield · Operations Control' : t('brandSub'))}</div>
      </div>

      <button type="button" class="orda-mobile-toggle" id="orda-mobile-menu-btn" aria-label="Menu">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M4 7h16M4 12h16M4 17h16"/>
        </svg>
      </button>

      ${sidebarMainHtml}
    `;

    document.getElementById('orda-mobile-menu-btn')?.addEventListener('click', () => {
      document.getElementById('orda-nav-list')?.classList.toggle('is-open');
    });

    if (mode === 'invest' && typeof onInvestTabSelect === 'function') {
      sidebarEl.querySelectorAll('[data-invest-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          onInvestTabSelect(btn.getAttribute('data-invest-tab'));
        });
      });
      document.getElementById('orda-sidebar-reset-btn')?.addEventListener('click', () => {
        resetAllDemoData();
      });
    } else if (mode === 'admin' && typeof onAdminTabSelect === 'function') {
      sidebarEl.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          onAdminTabSelect(btn.getAttribute('data-admin-tab'));
        });
      });
    } else {
      setupMegaFlyout(sidebarEl);
    }
  }

  if (topbarEl) {
    const firstName = user?.firstName || (user?.fullName || 'Рүстем').split(' ')[0];
    topbarEl.innerHTML = `
      <div class="orda-topbar-inner">
        <div style="flex-shrink:0;">
          <h2 class="orda-greeting-title">${escapeHtml(t('greetingTitle', { name: firstName }))}</h2>
          <p class="orda-greeting-sub">${escapeHtml(t('greetingSub'))}</p>
        </div>

        <div class="orda-global-search" id="orda-global-search">
          <div class="orda-global-search-box">
            <span class="orda-global-search-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
            </span>
            <input
              type="text"
              id="orda-global-search-input"
              class="orda-global-search-input"
              placeholder="${escapeHtml(t('search.placeholder'))}"
              autocomplete="off"
              aria-label="${escapeHtml(t('search.placeholder'))}"
            />
            <button type="button" id="orda-global-search-clear" class="orda-global-search-clear" aria-label="${escapeHtml(t('search.clearAria'))}">&times;</button>
            <span class="orda-global-search-kbd" id="orda-global-search-kbd">${escapeHtml(t('search.hint'))}</span>
          </div>
          <div class="orda-global-search-panel" id="orda-global-search-panel" role="listbox">
            <div class="orda-global-search-results" id="orda-global-search-results"></div>
            <div class="orda-search-footer">
              <span>${escapeHtml(t('search.footerHint'))}</span>
            </div>
          </div>
        </div>

        <div class="orda-topbar-actions">
          <button type="button" class="orda-icon-btn" id="orda-topbar-lock-btn" title="${escapeHtml(t('menu.lockScreen'))}" aria-label="${escapeHtml(t('menu.lockScreen'))}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2"/>
              <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
            </svg>
          </button>

          <div class="orda-dropdown-wrap">
            <button type="button" class="orda-icon-btn" id="orda-notif-btn" aria-label="${escapeHtml(t('notif.title'))}">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
              </svg>
              <span class="orda-notif-dot" id="orda-notif-dot" style="display:none;"></span>
            </button>

            <div class="orda-dropdown" id="orda-notif-dropdown" style="width:350px;">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
                <span style="font-weight:700; font-size:14px;">${escapeHtml(t('notif.title'))}</span>
                <button type="button" id="orda-notif-clear-btn" style="font-size:12px; font-weight:600; color:var(--orda-blue);">${escapeHtml(t('notif.clear'))}</button>
              </div>
              <div class="orda-notif-filters" id="orda-notif-filters">
                ${['all', 'smart', 'security']
                  .map((fk) => {
                    const active = (window.__ordaNotifFilter || 'all') === fk;
                    const labelKey = fk === 'smart' ? 'notif.filterSmart' : fk === 'security' ? 'notif.filterSecurity' : 'notif.filterAll';
                    return `<button type="button" class="orda-notif-filter-btn ${active ? 'is-active' : ''}" data-notif-filter="${fk}">${escapeHtml(t(labelKey))}</button>`;
                  })
                  .join('')}
              </div>
              <div id="orda-notif-list" style="max-height:320px; overflow-y:auto;"></div>
            </div>
          </div>

          <div class="orda-dropdown-wrap">
            <button type="button" class="orda-profile-btn" id="orda-profile-btn">
              <span class="orda-avatar">${escapeHtml(user?.initials || 'Р')}</span>
              <span class="orda-profile-name">${escapeHtml(user?.fullName || 'Рустем А.')}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M6 9l6 6 6-6"/>
              </svg>
            </button>

            <div class="orda-dropdown" id="orda-profile-dropdown">
              <div class="orda-dropdown-hero">
                <div>
                  <div class="orda-dropdown-hero-name">${escapeHtml(user?.fullName || 'Рустем А.')}</div>
                  <div class="orda-dropdown-hero-badge">${escapeHtml(isAdminUser ? t('menu.adminBadge') : t('menu.studentBadge'))}</div>
                </div>
                <span class="orda-avatar" style="background:rgba(232,176,74,0.22);color:#F7D382;">${escapeHtml(user?.initials || 'Р')}</span>
              </div>

              <div class="orda-dropdown-search-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
                </svg>
                <input type="text" class="orda-dropdown-search" id="orda-menu-quick-search" placeholder="${escapeHtml(t('menu.searchPlaceholder'))}">
              </div>

              ${
                isAdminUser
                  ? `
                <a href="/admin.html" class="orda-dropdown-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  <span>${escapeHtml(t('menu.adminCabinet'))}</span>
                </a>
              `
                  : ''
              }
              <a href="/history.html" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                <span>${escapeHtml(t('menu.history'))}</span>
              </a>
              <a href="/analytics.html" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M21.2 15.9A9 9 0 1 1 8.1 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>
                <span>${escapeHtml(t('menu.analytics'))}</span>
              </a>
              <a href="/limits.html" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>
                <span>${escapeHtml(t('menu.budgets'))}</span>
              </a>
              <a href="/cards.html" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
                <span>${escapeHtml(t('menu.topup'))}</span>
              </a>
              <a href="/invest.html" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>
                <span>${escapeHtml(t('menu.stocks'))}</span>
              </a>
              <a href="/invest.html?tab=exchange" class="orda-dropdown-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20"/></svg>
                <span>${escapeHtml(t('menu.rates'))}</span>
              </a>
              <button type="button" class="orda-dropdown-item" id="orda-lock-screen-btn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                <span>${escapeHtml(t('menu.lockScreen'))}</span>
              </button>
              <button type="button" class="orda-dropdown-item" id="orda-menu-ai-btn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3l1.9 5.5L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.5z"/></svg>
                <span>${escapeHtml(t('menu.aiAssistant'))}</span>
              </button>

              <div class="orda-dropdown-divider"></div>

              <div class="orda-lang-switch" role="group" aria-label="Language">
                <button type="button" class="orda-lang-btn ${currentLang === 'ru' ? 'is-active' : ''}" data-lang="ru">рус</button>
                <button type="button" class="orda-lang-btn ${currentLang === 'kk' ? 'is-active' : ''}" data-lang="kk">қаз</button>
                <button type="button" class="orda-lang-btn ${currentLang === 'en' ? 'is-active' : ''}" data-lang="en">eng</button>
              </div>

              <div class="orda-dropdown-sublabel">${escapeHtml(t('theme.label'))}</div>
              <div class="orda-theme-switch" role="group" aria-label="Theme">
                <button type="button" class="orda-theme-btn ${currentTheme === 'default' ? 'is-active' : ''}" data-theme-pick="default">
                  <span>●</span><span>${escapeHtml(t('theme.default'))}</span>
                </button>
                <button type="button" class="orda-theme-btn ${currentTheme === 'light' ? 'is-active' : ''}" data-theme-pick="light">
                  <span>☀</span><span>${escapeHtml(t('theme.light'))}</span>
                </button>
                <button type="button" class="orda-theme-btn ${currentTheme === 'dark' ? 'is-active' : ''}" data-theme-pick="dark">
                  <span>🌙</span><span>${escapeHtml(t('theme.dark'))}</span>
                </button>
              </div>

              <div class="orda-dropdown-divider"></div>

              <button type="button" class="orda-dropdown-item is-danger" id="orda-logout-btn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                  <polyline points="16 17 21 12 16 7"/>
                  <line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
                <span>${escapeHtml(t('menu.logout'))}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const notifBtn = document.getElementById('orda-notif-btn');
    const notifDrop = document.getElementById('orda-notif-dropdown');
    const profBtn = document.getElementById('orda-profile-btn');
    const profDrop = document.getElementById('orda-profile-dropdown');

    refreshNotificationsBadge();

    document.getElementById('orda-notif-filters')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-notif-filter]');
      if (!btn) return;
      e.stopPropagation();
      window.__ordaNotifFilter = btn.getAttribute('data-notif-filter') || 'all';
      document.querySelectorAll('[data-notif-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-notif-filter') === window.__ordaNotifFilter);
      });
      const listEl = document.getElementById('orda-notif-list');
      if (listEl) {
        listEl.innerHTML = renderNotificationRows(window.__ordaLastNotifications || []);
      }
    });

    notifBtn?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const willOpen = !notifDrop?.classList.contains('is-open');
      notifDrop?.classList.toggle('is-open');
      profDrop?.classList.remove('is-open');

      if (willOpen) {
        const dotEl = document.getElementById('orda-notif-dot');
        if (dotEl) dotEl.style.display = 'none';
        const updated = await markAllNotificationsRead().catch(() => []);
        const listEl = document.getElementById('orda-notif-list');
        if (listEl) listEl.innerHTML = renderNotificationRows(updated);
      }
    });

    document.getElementById('orda-notif-clear-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await clearNotifications();
      await refreshNotificationsBadge();
    });

    profBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      profDrop?.classList.toggle('is-open');
      notifDrop?.classList.remove('is-open');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.orda-dropdown-wrap')) {
        notifDrop?.classList.remove('is-open');
        profDrop?.classList.remove('is-open');
      }
    });

    document.getElementById('orda-menu-quick-search')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      profDrop?.querySelectorAll('a.orda-dropdown-item').forEach((link) => {
        link.style.display = link.textContent.toLowerCase().includes(q) ? 'flex' : 'none';
      });
    });

    document.getElementById('orda-menu-ai-btn')?.addEventListener('click', () => {
      profDrop?.classList.remove('is-open');
      openOrdaAiDrawer();
    });

    topbarEl.querySelectorAll('.orda-lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.getAttribute('data-lang');
        setLang(nextLang);
        if (typeof onLanguageChange === 'function') {
          onLanguageChange(nextLang);
        }
      });
    });

    topbarEl.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTheme(btn.getAttribute('data-theme-pick'));
      });
    });

    document.getElementById('orda-topbar-lock-btn')?.addEventListener('click', () => {
      lockScreenNow();
    });

    document.getElementById('orda-lock-screen-btn')?.addEventListener('click', () => {
      profDrop?.classList.remove('is-open');
      lockScreenNow();
    });

    document.getElementById('orda-logout-btn')?.addEventListener('click', async () => {
      await logoutSession();
      window.location.href = '/login.html';
    });
  }

  if (footerEl) {
    footerEl.innerHTML = `
      <div class="orda-footer-inner">
        <div class="orda-footer-left">
          <span class="orda-footer-brand">ORDA Bank</span>
          <a href="/support.html">${escapeHtml(t('footer.contact'))}</a>
          <a href="/support.html" class="orda-branch-pill">${escapeHtml(t('footer.address'))}</a>
        </div>
        <span>${escapeHtml(t('footer.simNote'))}</span>
      </div>
    `;
  }

  mountGlobalSiteSearch({ isAdminUser });
  mountOrdaAiAssistant();
  setupPinSecurityGuard();
}

// ============================================================================
// Глобальный живой поиск по всему сайту ORDA Digital
// ============================================================================
function getStaticSearchSections(isAdminUser) {
  let list = [
    { group: 'sections', icon: '⌂', title: t('nav.home'), sub: t('greetingSub'), href: '/index.html', kw: 'главная басты home dashboard баланс обзор main' },
    { group: 'sections', icon: '▤', title: t('nav.cards'), sub: `${t('home.requisites')}, ${t('home.limits')}, PIN`, href: '/cards.html', kw: 'карты карта счета счет реквизиты iban visa заморозить пополнение снятие картылар cards account' },
    { group: 'sections', icon: '⇄', title: t('nav.transfers'), sub: 'ORDA, Kaspi, Halyk, SWIFT, Visa Direct', href: '/transfers.html', kw: 'переводы перевод аударымдар аударым transfers swift visa international международные комиссия телефон' },
    { group: 'sections', icon: '🌍', title: t('transfers.methods.international.title'), sub: 'SWIFT · Visa Direct · KZ → TR / AE / US / DE', href: '/transfers.html?method=international', kw: 'международный перевод swift bic страна отправки назначения халықаралық international зарубеж' },
    { group: 'sections', icon: '🧾', title: t('nav.payments'), sub: 'Beeline, Activ, Onay, коммуналка, госуслуги', href: '/payments.html', kw: 'платежи платеж оплата төлемдер төлем payments услуги мобильная связь интернет коммунальные' },
    { group: 'sections', icon: '◎', title: t('menu.budgets'), sub: 'Лимиты по категориям и расходам', href: '/limits.html', kw: 'лимиты лимит бюджеты бюджет расходы контроль limits budgets' },
    { group: 'sections', icon: '◔', title: t('menu.analytics'), sub: 'Графики расходов и доходов', href: '/analytics.html', kw: 'аналитика графики диаграмма статистика расходы analytics' },
    { group: 'sections', icon: '⏱', title: t('menu.history'), sub: 'CSV, PDF, Печать выписок', href: '/history.html', kw: 'история выписка транзакции операции чек pdf печать тарих history' },
    { group: 'sections', icon: '◈', title: t('nav.credits'), sub: 'Кредитные программы и калькулятор', href: '/credits.html', kw: 'кредиты кредит несиелер несие рассрочка заем калькулятор ипотека автокредит credits loan' },
    { group: 'sections', icon: '⬡', title: t('nav.savings'), sub: 'Вклады, депозиты и финансовые цели', href: '/savings.html', kw: 'накопления накопление жинақтар депозиты депозит вклады вклад цели цель копилка savings deposit' },
    { group: 'sections', icon: '🎓', title: t('nav.education'), sub: 'Контракты вузов и оплата обучения', href: '/education.html', kw: 'обучение оқу университет контракт стипендия есенов yessenov education учеба' },
    { group: 'sections', icon: '★', title: t('nav.bonuses'), sub: 'Кешбэк категории и начисления', href: '/bonuses.html', kw: 'бонусы бонус кешбэк кэшбэк cashback подарки акции bonuses' },
    { group: 'sections', icon: '↗', title: t('nav.stocks'), sub: 'AAPL, TSLA, NVDA, KSPI, MSFT, GOOGL', href: '/invest.html', kw: 'биржа акции акция инвестиции портфель купить продать stocks invest market' },
    { group: 'sections', icon: '¤', title: t('nav.exchange'), sub: 'USD, EUR, RUB ↔ KZT в реальном времени', href: '/invest.html?tab=exchange', kw: 'обмен валют курсы валют курс валюта доллар евро рубль тенге fx exchange rates' },
    { group: 'sections', icon: '?', title: t('nav.support'), sub: 'Чат, карта отделения, FAQ', href: '/support.html', kw: 'поддержка қолдау контакты отделение карта google maps актау помощь support' },
    { group: 'sections', icon: '⚙', title: t('nav.settings'), sub: 'Язык, тема, безопасность PIN / 2FA', href: '/settings.html', kw: 'настройки настройка баптаулар профиль язык тема пароль безопасность pin 2fa settings' },
    { group: 'sections', icon: '✦', title: t('search.openAi'), sub: 'AI-помощник по финансам и банку', action: 'ai', kw: 'ии ai ассистент помощник orda ai чат bot' },
  ];

  if (isAdminUser) {
    list.push({
      group: 'sections',
      icon: '🛡',
      title: t('menu.adminCabinet'),
      sub: 'ORDA Shield · Контроль банка',
      href: '/admin.html',
      kw: 'админ администратор защита shield аудит admin security',
    });
  }
  return list;
}

function normalizeSearchText(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .trim();
}

async function buildDynamicSearchItems() {
  const [accounts, cards, txs, invest, savings, goals, deposits, credits, edu, catalog, bonuses, templates] =
    await Promise.all([
      getAccounts().catch(() => []),
      getCards().catch(() => []),
      getAllTransactions().catch(() => []),
      Promise.race([
        getInvestState().catch(() => null),
        new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
      ]),
      getSavingsAccounts().catch(() => []),
      getSavingsGoals().catch(() => []),
      getDepositProducts().catch(() => []),
      getCreditPrograms().catch(() => ({})),
      getEducationContracts().catch(() => []),
      getServiceCatalog().catch(() => []),
      getBonusesSummary().catch(() => null),
      getPaymentTemplates().catch(() => []),
    ]);

  const items = [];

  try {
    (Array.isArray(accounts) ? accounts : []).forEach((acc) => {
      const matchedCard = (Array.isArray(cards) ? cards : []).find((c) => String(c.accountId) === String(acc.id));
      items.push({
        group: 'accounts',
        icon: acc.currency === 'USD' ? '$' : acc.currency === 'EUR' ? '€' : '₸',
        title: translateDynamic(acc.ownerLabel || acc.title || acc.accountNumber),
        sub: `${acc.accountNumber}${matchedCard ? ` · ${matchedCard.maskedNumber}` : ''} · ${acc.currency || 'KZT'}`,
        meta: formatMoney(acc.balance, acc.currency === 'USD' ? '$' : acc.currency === 'EUR' ? '€' : '₸'),
        href: '/cards.html',
        kw: `${acc.accountNumber} ${acc.iban || ''} ${matchedCard?.fullNumber || ''} ${matchedCard?.maskedNumber || ''} ${acc.currency || ''} счет карта`,
      });
    });
  } catch { /* ignore */ }

  try {
    (Array.isArray(txs) ? txs : []).slice(0, 60).forEach((tx) => {
      const isIn = tx.direction === 'IN';
      items.push({
        group: 'operations',
        icon: isIn ? '↙' : '↗',
        title: translateDynamic(tx.title || tx.type),
        sub: `${tx.txCode || ''} · ${translateDynamic(tx.counterparty || '')} · ${formatDateTime(tx.createdAt)}`,
        meta: formatMoney(isIn ? tx.amount : -Number(tx.amount), '₸', isIn),
        href: '/history.html',
        kw: `${tx.txCode || ''} ${tx.title || ''} ${tx.counterparty || ''} ${tx.categoryName || ''} ${tx.accountNumber || ''} ${tx.amount || ''} ${tx.type || ''}`,
      });
    });
  } catch { /* ignore */ }

  try {
    if (Array.isArray(invest?.stocks)) {
      invest.stocks.forEach((st) => {
        const pct = Number(st.changePct || 0);
        items.push({
          group: 'market',
          icon: String(st.symbol || '').slice(0, 2),
          title: `${st.symbol} · ${st.name}`,
          sub: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}% · ${t('nav.stocks')}`,
          meta: `$${Number(st.price || 0).toFixed(2)}`,
          href: '/invest.html',
          kw: `${st.symbol} ${st.name} акция акции биржа stock invest`,
        });
      });
    }
    if (invest?.rates) {
      [
        { code: 'USD', name: 'Доллар США / KZT', val: invest.rates.USD_KZT, sym: '$' },
        { code: 'EUR', name: 'Евро / KZT', val: invest.rates.EUR_KZT, sym: '€' },
        { code: 'RUB', name: 'Российский рубль / KZT', val: invest.rates.RUB_KZT, sym: '₽' },
      ].forEach((fx) => {
        if (!fx.val) return;
        items.push({
          group: 'market',
          icon: fx.sym,
          title: `${fx.code} — ${fx.name}`,
          sub: t('nav.exchange'),
          meta: `${Number(fx.val).toFixed(2)} ₸`,
          href: '/invest.html?tab=exchange',
          kw: `${fx.code} ${fx.name} валюта курс обмен fx exchange`,
        });
      });
    }
  } catch { /* ignore */ }

  try {
    (Array.isArray(savings) ? savings : []).forEach((s) => {
      items.push({
        group: 'products',
        icon: '⬡',
        title: translateDynamic(s.name || s.title || 'Депозит'),
        sub: `${s.annualRate || s.rate ? `${s.annualRate || s.rate}% · ` : ''}${t('nav.savings')}`,
        meta: formatMoney(s.balance || 0),
        href: '/savings.html',
        kw: `${s.name || ''} ${s.title || ''} ${s.accountNumber || ''} вклад депозит накопления`,
      });
    });

    (Array.isArray(goals) ? goals : []).forEach((g) => {
      items.push({
        group: 'products',
        icon: '◎',
        title: translateDynamic(g.title || 'Цель'),
        sub: `${t('nav.savings')} · ${formatMoney(g.currentAmount || 0)} / ${formatMoney(g.targetAmount || 0)}`,
        href: '/savings.html',
        kw: `${g.title || ''} ${g.category || ''} цель копилка`,
      });
    });

    (Array.isArray(deposits) ? deposits : []).forEach((d) => {
      items.push({
        group: 'products',
        icon: '%',
        title: translateDynamic(d.name || d.title || 'Вклад'),
        sub: `${d.annualRate || d.rate || ''}% · ${d.defaultMonths || d.termMonths || 12} мес.`,
        href: '/savings.html',
        kw: `${d.name || ''} ${d.title || ''} ${d.shortDesc || ''} депозит вклад`,
      });
    });
  } catch { /* ignore */ }

  try {
    // MOCK_CREDIT_PROGRAMS is an object { cash: [...], mortgage: [...], auto: [...] }
    const creditList = Array.isArray(credits)
      ? credits
      : credits && typeof credits === 'object'
        ? Object.values(credits).flat()
        : [];
    creditList.forEach((c) => {
      if (!c) return;
      items.push({
        group: 'products',
        icon: '◈',
        title: translateDynamic(c.name || c.title || 'Кредит'),
        sub: `${c.rate || ''}% · ${t('nav.credits')}`,
        href: '/credits.html',
        kw: `${c.name || ''} ${c.title || ''} кредит ипотека автокредит рассрочка заем`,
      });
    });
  } catch { /* ignore */ }

  try {
    (Array.isArray(edu) ? edu : []).forEach((e) => {
      const remain = Math.max(0, Number(e.totalFee ?? e.totalAmount ?? 0) - Number(e.paidAmount ?? 0));
      items.push({
        group: 'products',
        icon: '🎓',
        title: translateDynamic(e.institution || e.university || e.title || 'Обучение'),
        sub: `${e.studentName || ''} · ${e.contractNumber || ''}`,
        meta: formatMoney(remain),
        href: '/education.html',
        kw: `${e.institution || ''} ${e.university || ''} ${e.contractNumber || ''} ${e.studentName || ''} ${e.semesterLabel || ''} обучение вуз контракт`,
      });
    });
  } catch { /* ignore */ }

  try {
    // MOCK_SERVICE_CATEGORIES is an array of categories, each with .name ({ru,kk,en}) and .providers
    const lang = getLang();
    if (Array.isArray(catalog)) {
      catalog.forEach((cat) => {
        const catTitle =
          typeof cat?.name === 'object'
            ? cat.name[lang] || cat.name.ru || cat.name.en || ''
            : String(cat?.name || '');
        const allCatKw =
          typeof cat?.name === 'object'
            ? `${cat.name.ru || ''} ${cat.name.kk || ''} ${cat.name.en || ''}`
            : catTitle;
        (Array.isArray(cat?.providers) ? cat.providers : []).forEach((p) => {
          items.push({
            group: 'products',
            icon: '•',
            title: translateDynamic(p.name || p.title || ''),
            sub: `${catTitle || t('nav.payments')}${p.hint ? ` · ${p.hint}` : ''}`,
            href: '/payments.html',
            kw: `${p.name || ''} ${p.title || ''} ${allCatKw} оплата платеж услуга`,
          });
        });
      });
    }
  } catch { /* ignore */ }

  try {
    (Array.isArray(templates) ? templates : []).forEach((tpl) => {
      items.push({
        group: 'products',
        icon: '⚡',
        title: translateDynamic(tpl.title || tpl.providerName || ''),
        sub: `${tpl.requisite || ''} · ${t('payments.templatesTitle')}`,
        meta: tpl.amount ? formatMoney(tpl.amount) : '',
        href: '/payments.html',
        kw: `${tpl.title || ''} ${tpl.providerName || ''} ${tpl.requisite || ''} шаблон`,
      });
    });

    (Array.isArray(bonuses?.categories) ? bonuses.categories : []).forEach((b) => {
      items.push({
        group: 'products',
        icon: '★',
        title: translateDynamic(b.name || b.title || ''),
        sub: `${b.rate || b.percent || 0}% кешбэк · ${t('nav.bonuses')}`,
        href: '/bonuses.html',
        kw: `${b.name || ''} ${b.title || ''} бонус кешбэк кэшбэк`,
      });
    });
  } catch { /* ignore */ }

  return items;
}

function mountGlobalSiteSearch({ isAdminUser }) {
  const wrap = document.getElementById('orda-global-search');
  const input = document.getElementById('orda-global-search-input');
  const panel = document.getElementById('orda-global-search-panel');
  const resultsEl = document.getElementById('orda-global-search-results');
  const clearBtn = document.getElementById('orda-global-search-clear');
  const kbdEl = document.getElementById('orda-global-search-kbd');
  if (!wrap || !input || !panel || !resultsEl) return;

  const staticItems = getStaticSearchSections(isAdminUser);
  let dynamicItems = [];
  let dynamicLoadedAt = 0;
  let dynamicPromise = null;
  let flatMatches = [];
  let selectedIdx = -1;

  const closePanel = () => {
    panel.classList.remove('is-open');
    selectedIdx = -1;
  };

  const executeItem = (item) => {
    if (!item) return;
    closePanel();
    input.value = '';
    clearBtn?.classList.remove('is-visible');
    if (kbdEl) kbdEl.style.display = '';
    if (item.action === 'ai') {
      openOrdaAiDrawer();
      return;
    }
    if (item.href) {
      window.location.href = item.href;
    }
  };

  const renderResults = (query) => {
    const items = [...staticItems, ...dynamicItems];
    const q = normalizeSearchText(query);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    let matched;
    if (!tokens.length) {
      matched = staticItems.slice(0, 10);
    } else {
      matched = items
        .map((it) => {
          const hay = normalizeSearchText(`${it.title} ${it.sub || ''} ${it.meta || ''} ${it.kw || ''}`);
          if (!tokens.every((tok) => hay.includes(tok))) return null;
          let score = 0;
          const titleLow = normalizeSearchText(it.title);
          if (titleLow.startsWith(q)) score += 35;
          else if (titleLow.includes(q)) score += 20;
          if (it.group === 'sections') score += 12;
          if (it.group === 'market') score += 7;
          if (it.group === 'accounts') score += 6;
          return { it, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24)
        .map((x) => x.it);
    }

    flatMatches = matched;
    selectedIdx = matched.length ? 0 : -1;

    if (!matched.length) {
      resultsEl.innerHTML = `
        <div class="orda-search-empty">
          <div class="orda-search-empty-title">${escapeHtml(t('search.noResults', { query }))}</div>
          <div class="orda-search-empty-sub">${escapeHtml(t('search.noResultsHint'))}</div>
        </div>
      `;
      return;
    }

    const groupOrder = ['sections', 'accounts', 'market', 'operations', 'products'];
    const grouped = new Map();
    matched.forEach((m) => {
      if (!grouped.has(m.group)) grouped.set(m.group, []);
      grouped.get(m.group).push(m);
    });

    let globalIdx = 0;
    let html = '';
    groupOrder.forEach((gk) => {
      const list = grouped.get(gk);
      if (!list || !list.length) return;
      html += `<div class="orda-search-group-label">${escapeHtml(t(`search.groups.${gk}`))}</div>`;
      list.forEach((it) => {
        const idx = globalIdx++;
        html += `
          <button type="button" class="orda-search-item ${idx === selectedIdx ? 'is-selected' : ''}" data-search-idx="${idx}" role="option">
            <span class="orda-search-item-icon" aria-hidden="true">${escapeHtml(it.icon || '•')}</span>
            <span class="orda-search-item-body">
              <span class="orda-search-item-title">${escapeHtml(it.title)}</span>
              ${it.sub ? `<span class="orda-search-item-sub">${escapeHtml(it.sub)}</span>` : ''}
            </span>
            ${it.meta ? `<span class="orda-search-item-meta">${escapeHtml(it.meta)}</span>` : ''}
          </button>
        `;
      });
    });

    resultsEl.innerHTML = html;
    resultsEl.querySelectorAll('[data-search-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-search-idx'));
        executeItem(flatMatches[idx]);
      });
    });
  };

  const ensureDynamicLoaded = () => {
    if (Date.now() - dynamicLoadedAt < 20000 && dynamicItems.length) return;
    if (dynamicPromise) return;
    dynamicPromise = buildDynamicSearchItems()
      .then((res) => {
        dynamicItems = Array.isArray(res) ? res : [];
        dynamicLoadedAt = Date.now();
        if (panel.classList.contains('is-open')) {
          renderResults(input.value);
        }
      })
      .catch(() => {})
      .finally(() => {
        dynamicPromise = null;
      });
  };

  const refreshSearch = () => {
    const val = input.value;
    const hasVal = val.trim().length > 0;
    clearBtn?.classList.toggle('is-visible', hasVal);
    if (kbdEl) kbdEl.style.display = hasVal ? 'none' : '';
    panel.classList.add('is-open');
    // Показываем разделы и уже загруженные результаты мгновенно (без ожидания сети!)
    renderResults(val);
    ensureDynamicLoaded();
  };

  input.addEventListener('focus', refreshSearch);
  input.addEventListener('input', refreshSearch);

  clearBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    input.value = '';
    input.focus();
    refreshSearch();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePanel();
      input.blur();
      return;
    }
    if (!panel.classList.contains('is-open')) return;
    if (e.key === 'ArrowDown' && flatMatches.length) {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % flatMatches.length;
    } else if (e.key === 'ArrowUp' && flatMatches.length) {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + flatMatches.length) % flatMatches.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!flatMatches.length) renderResults(input.value);
      executeItem(flatMatches[selectedIdx >= 0 ? selectedIdx : 0]);
      return;
    } else {
      return;
    }
    resultsEl.querySelectorAll('[data-search-idx]').forEach((btn) => {
      const active = Number(btn.getAttribute('data-search-idx')) === selectedIdx;
      btn.classList.toggle('is-selected', active);
      if (active) btn.scrollIntoView({ block: 'nearest' });
    });
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) closePanel();
  });

  if (!window.__ordaSearchHotkeyBound) {
    window.__ordaSearchHotkeyBound = true;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const el = document.getElementById('orda-global-search-input');
        el?.focus();
        el?.select();
      }
    });
  }
}

export function showGlobalNotice(message) {
  let banner = document.getElementById('orda-global-toast');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'orda-global-toast';
    banner.style.cssText =
      'position:fixed;left:26px;bottom:24px;z-index:130;max-width:420px;background:#081330;color:#fff;padding:13px 18px;border-radius:14px;font-size:13.5px;font-weight:500;box-shadow:0 12px 30px rgba(8,19,48,0.32);border:1px solid rgba(232,176,74,0.35);';
    document.body.appendChild(banner);
  }
  banner.textContent = message;
  banner.style.display = 'block';
  clearTimeout(window.__ordaToastTimer);
  window.__ordaToastTimer = setTimeout(() => {
    banner.style.display = 'none';
  }, 4200);
}

// ============================================================================
// ORDA Shield: Экран PIN-блокировки и 2FA OTP подтверждение крупных переводов
// ============================================================================
export function lockScreenNow() {
  sessionStorage.setItem('orda_screen_locked', '1');
  mountPinOverlay();
}

function mountPinOverlay() {
  if (document.getElementById('orda-pin-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'orda-pin-overlay';
  overlay.className = 'orda-pin-overlay';
  overlay.innerHTML = `
    <div class="orda-pin-card">
      <div class="orda-pin-shield-badge">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="M9 12l2 2 4-4"/>
        </svg>
      </div>
      <h2 style="margin:0 0 6px;font-size:20px;font-weight:700;color:var(--orda-text);">${escapeHtml(t('security.pinScreenTitle'))}</h2>
      <p style="margin:0 0 18px;font-size:13px;line-height:1.45;color:var(--orda-text-secondary);">${escapeHtml(t('security.pinScreenSub'))}</p>
      <form id="orda-pin-form" novalidate>
        <input type="password" inputmode="numeric" maxlength="4" class="orda-input orda-pin-input" id="orda-pin-input" placeholder="••••" autofocus />
        <div id="orda-pin-err" class="orda-alert orda-alert--error" style="display:none;margin-top:12px;text-align:left;"></div>
        <button type="submit" class="orda-btn-primary" style="margin-top:14px;">${escapeHtml(t('security.pinUnlockBtn'))}</button>
      </form>
      <button type="button" id="orda-pin-logout" style="margin-top:14px;font-size:12.5px;font-weight:600;color:var(--orda-text-muted);">${escapeHtml(t('menu.logout'))}</button>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById('orda-pin-input')?.focus();

  document.getElementById('orda-pin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = document.getElementById('orda-pin-input')?.value || '';
    const errEl = document.getElementById('orda-pin-err');
    let serverError = null;
    const ok = await verifySecurityPin(val).catch((err) => {
      serverError = err.message; // PIN проверяет сервер: он же считает попытки и блокирует подбор
      return false;
    });
    if (ok) {
      sessionStorage.removeItem('orda_screen_locked');
      overlay.remove();
      window.__ordaLastActivity = Date.now();
    } else if (errEl) {
      errEl.textContent = serverError || t('security.pinWrongErr');
      errEl.style.display = 'flex';
      const inp = document.getElementById('orda-pin-input');
      if (inp) {
        inp.value = '';
        inp.focus();
      }
    }
  });

  document.getElementById('orda-pin-logout')?.addEventListener('click', async () => {
    sessionStorage.removeItem('orda_screen_locked');
    await logoutSession();
    window.location.href = '/login.html';
  });
}

function setupPinSecurityGuard() {
  if (sessionStorage.getItem('orda_screen_locked') === '1') {
    mountPinOverlay();
  }

  if (window.__ordaIdleGuardBound) return;
  window.__ordaIdleGuardBound = true;
  window.__ordaLastActivity = Date.now();

  const touch = () => {
    window.__ordaLastActivity = Date.now();
  };
  ['mousemove', 'keydown', 'click', 'touchstart'].forEach((evt) => {
    document.addEventListener(evt, touch, { passive: true });
  });

  setInterval(async () => {
    if (document.getElementById('orda-pin-overlay')) return;
    const sec = await getSecurityState().catch(() => null);
    if (!sec || !sec.pinEnabled) return;
    const idleMs = Date.now() - (window.__ordaLastActivity || Date.now());
    const limitMs = Math.max(1, Number(sec.autoLockMinutes || 5)) * 60000;
    if (idleMs >= limitMs) {
      lockScreenNow();
    }
  }, 15000);
}

export async function requestOtpConfirmation({ amountLabel, details = '' }) {
  const sec = await getSecurityState().catch(() => ({ twoFactorEnabled: false }));
  if (!sec.twoFactorEnabled) return true;
  // Возвращает введённый код (строку), true — если 2FA не нужна, null — если клиент отменил.

  // Код выдаёт и проверяет сервер (учебная замена SMS: код приходит в ответе и показывается уведомлением).
  let code;
  try {
    code = (await requestSecurityOtp()).code;
  } catch (e) {
    showGlobalNotice(e.message);
    return null;
  }
  showGlobalNotice(`ORDA Shield OTP: ${code}`);

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'orda-otp-overlay';
    overlay.className = 'orda-otp-overlay';
    overlay.innerHTML = `
      <div class="orda-otp-box">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div style="width:42px;height:42px;border-radius:12px;background:var(--orda-blue-soft);color:var(--orda-blue);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </div>
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:700;color:var(--orda-text);">${escapeHtml(t('security.otpModalTitle'))}</h3>
            <div style="font-size:12.5px;color:var(--orda-text-secondary);margin-top:2px;">${escapeHtml(t('security.otpModalSub', { amount: amountLabel }))}</div>
          </div>
        </div>

        ${details ? `<div style="font-size:12.5px;color:var(--orda-text-secondary);margin-bottom:12px;padding:9px 12px;border-radius:10px;background:var(--orda-field-bg);border:1px solid var(--orda-border);">${escapeHtml(details)}</div>` : ''}

        <div class="orda-gold-callout" style="margin-bottom:14px;font-weight:600;">
          ${escapeHtml(t('security.otpHint', { code }))}
        </div>

        <form id="orda-otp-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="orda-otp-input">${escapeHtml(t('security.otpInputLabel'))}</label>
            <input type="text" inputmode="numeric" maxlength="6" class="orda-input orda-pin-input" id="orda-otp-input" placeholder="••••••" autofocus />
          </div>
          <div id="orda-otp-err" class="orda-alert orda-alert--error" style="display:none;margin-bottom:12px;"></div>
          <div style="display:flex;gap:10px;justify-content:flex-end;">
            <button type="button" class="orda-btn-secondary" id="orda-otp-cancel">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" class="orda-btn-primary" style="width:auto;padding:0 18px;height:44px;border-radius:12px;">${escapeHtml(t('security.otpConfirmBtn'))}</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('orda-otp-input')?.focus();

    const finish = (ok) => {
      overlay.remove();
      resolve(ok);
    };

    document.getElementById('orda-otp-cancel')?.addEventListener('click', () => finish(false));

    document.getElementById('orda-otp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entered = (document.getElementById('orda-otp-input')?.value || '').trim();
      const errEl = document.getElementById('orda-otp-err');
      if (/^\d{6}$/.test(entered)) {
        finish(entered); // сверяет код сервер при самой операции; неверный код вернётся ошибкой перевода
      } else if (errEl) {
        errEl.textContent = t('security.otpWrongErr');
        errEl.style.display = 'flex';
      }
    });
  });
}
