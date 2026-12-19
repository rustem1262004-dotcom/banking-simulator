import { getCurrentUser } from './api.js';
import { t } from './i18n.js';
import { escapeHtml } from './utils.js';
import { renderShell } from './layout.js';

const rootEl = document.getElementById('security-content-root');
let currentUser = null;

function renderPage() {
  document.title = t('security.pageTitle');
  renderShell({
    activeNavId: 'home',
    user: currentUser || { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: renderPage,
  });

  if (!rootEl) return;
  rootEl.innerHTML = `
    <div style="max-width:620px;margin:28px auto;">
      <section class="orda-card" style="padding:32px;text-align:center;">
        <div style="width:58px;height:58px;border-radius:16px;background:var(--orda-blue-soft);color:var(--orda-blue);display:inline-flex;align-items:center;justify-content:center;margin-bottom:16px;">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <path d="M9 12l2 2 4-4"/>
          </svg>
        </div>
        <h1 class="orda-page-title" style="font-size:22px;margin-bottom:10px;">${escapeHtml(t('security.restrictedTitle'))}</h1>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.58;color:var(--orda-text-secondary);">
          ${escapeHtml(t('security.restrictedSub'))}
        </p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
          <a href="/login.html?tab=admin" class="orda-btn-primary" style="width:auto;padding:0 22px;height:46px;border-radius:12px;">
            ${escapeHtml(t('security.restrictedLoginBtn'))}
          </a>
          <a href="/index.html" class="orda-btn-secondary" style="height:46px;border-radius:12px;">
            ${escapeHtml(t('security.restrictedHomeBtn'))}
          </a>
        </div>
      </section>
    </div>
  `;
}

async function init() {
  const user = await getCurrentUser();
  if (user?.role === 'ADMIN') {
    window.location.replace('/admin.html#shield');
    return;
  }
  currentUser = user;
  renderPage();
}

init();
