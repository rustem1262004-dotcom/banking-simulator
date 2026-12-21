import { renderShell, showGlobalNotice, refreshNotificationsBadge, getTheme, setTheme } from './layout.js';
import { getLang, setLang, t, translateDynamic } from './i18n.js';
import {
  getCurrentUser,
  updateUserProfile,
  getExpenseCategories,
  updateCategoryLimit,
  resetAllDemoData,
} from './api.js';
import { formatMoney, escapeHtml } from './utils.js';

const rootEl = document.getElementById('settings-content-root');

const state = {
  user: null,
  categories: [],
  savingProfile: false,
  savingCatId: null,
  error: '',
};

function renderPage() {
  const currentLang = getLang();
  const currentTheme = getTheme();
  document.title = t('settings.pageTitle');
  renderShell({
    activeNavId: 'settings',
    user: state.user,
    onLanguageChange: () => renderPage(),
  });
  refreshNotificationsBadge();

  if (!state.user) {
    rootEl.innerHTML = `<div class="orda-card orda-skeleton" style="height:260px;"></div>`;
    return;
  }

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/index.html" class="orda-back-btn" aria-label="Home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('settings.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('settings.subtitle'))}</p>
        </div>
      </div>
    </div>

    ${state.error ? `<div class="orda-alert orda-alert--error">${escapeHtml(state.error)}</div>` : ''}

    <div class="orda-grid-2" style="margin-bottom:24px;">
      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('settings.profileTitle'))}</h2>
        <form id="settings-profile-form" novalidate>
          <div class="orda-field">
            <label class="orda-label" for="set-fullname-input">${escapeHtml(t('settings.nameLabel'))}</label>
            <input type="text" class="orda-input" id="set-fullname-input" value="${escapeHtml(state.user.fullName)}" />
          </div>
          <div class="orda-field">
            <label class="orda-label">${escapeHtml(t('settings.roleLabel'))}</label>
            <div><span class="orda-pill orda-pill--blue">${escapeHtml(t('settings.verifiedClientPill'))}</span></div>
          </div>
          <button type="submit" class="orda-btn-primary" id="set-profile-btn" ${state.savingProfile ? 'disabled' : ''}>
            ${escapeHtml(state.savingProfile ? t('settings.savingProfileBtn') : t('settings.saveProfileBtn'))}
          </button>
        </form>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title">${escapeHtml(t('settings.langAndDataTitle'))}</h2>
        <div class="orda-field">
          <label class="orda-label">${escapeHtml(t('settings.langLabel'))}</label>
          <div class="orda-lang-switch" style="margin:0;">
            <button type="button" class="orda-lang-btn ${currentLang === 'ru' ? 'is-active' : ''}" data-set-lang="ru">Русский (рус)</button>
            <button type="button" class="orda-lang-btn ${currentLang === 'kk' ? 'is-active' : ''}" data-set-lang="kk">Қазақша (қаз)</button>
            <button type="button" class="orda-lang-btn ${currentLang === 'en' ? 'is-active' : ''}" data-set-lang="en">English (eng)</button>
          </div>
        </div>

        <div class="orda-field" style="margin-top:16px;">
          <label class="orda-label">${escapeHtml(t('theme.label'))}</label>
          <p style="margin:0 0 10px;font-size:12.5px;color:var(--orda-text-secondary);">${escapeHtml(t('theme.desc'))}</p>
          <div class="orda-theme-grid">
            ${[
              { id: 'default', label: t('theme.defaultFull') },
              { id: 'light', label: t('theme.light') },
              { id: 'dark', label: t('theme.dark') },
            ]
              .map(
                (th) => `
              <button type="button" class="orda-theme-card ${currentTheme === th.id ? 'is-active' : ''}" data-set-theme="${th.id}">
                <div class="orda-theme-preview orda-theme-preview--${th.id}">
                  <div class="p-side"></div>
                  <div class="p-main"></div>
                </div>
                <div style="font-size:13px;font-weight:700;color:var(--orda-text);">${escapeHtml(th.label)}</div>
              </button>
            `,
              )
              .join('')}
          </div>
        </div>

        <div class="orda-gold-callout" style="margin:18px 0;">
          ${escapeHtml(t('settings.resetNote'))}
        </div>

        <button type="button" class="orda-btn-secondary" id="reset-demo-btn" style="color:var(--orda-danger);border-color:rgba(220,38,38,0.3);">
          ${escapeHtml(t('settings.resetBtn'))}
        </button>
      </section>
    </div>

    <section class="orda-card" id="limits">
      <div class="orda-card-head">
        <div>
          <h2 class="orda-card-title" style="margin-bottom:4px;">${escapeHtml(t('settings.limitsTitle'))}</h2>
          <p style="margin:0;font-size:13px;color:var(--orda-text-secondary);">${escapeHtml(t('settings.limitsSub'))}</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="orda-pill orda-pill--blue">${escapeHtml(t('settings.categoriesCount', { count: state.categories.length }))}</span>
          <a href="/limits.html" class="orda-btn-secondary" style="height:36px;font-size:12.5px;">${escapeHtml(t('settings.openFullLimitsBtn'))}</a>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;">
        ${state.categories
          .map((cat) => {
            const limit = Number(cat.monthlyLimit) || 0;
            const spent = Number(cat.spentThisMonth) || 0;
            const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
            const over = limit > 0 && spent > limit;
            return `
              <div class="orda-account-item">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:220px;">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                      <strong style="font-size:15px;">${escapeHtml(translateDynamic(cat.name))}</strong>
                      <span class="orda-pill ${over ? 'orda-pill--error' : pct > 80 ? 'orda-pill--pending' : 'orda-pill--success'}">
                        ${escapeHtml(over ? t('settings.limitExceeded') : t('settings.limitUsedPct', { pct }))}
                      </span>
                    </div>
                    <div class="orda-budget-row">
                      <span>${escapeHtml(t('settings.spentThisMonth'))}: <strong class="tabular">${formatMoney(spent)}</strong></span>
                      <span class="tabular">${escapeHtml(t('settings.currentLimit'))}: <strong>${formatMoney(limit)}</strong></span>
                    </div>
                    <div class="orda-budget-bar">
                      <div class="orda-budget-fill ${over ? 'is-over' : pct > 80 ? 'is-warn' : ''}" style="width:${pct}%;"></div>
                    </div>
                  </div>

                  <div style="display:flex;align-items:center;gap:8px;">
                    <input type="number" class="orda-input tabular" id="cat-limit-input-${cat.id}" value="${escapeHtml(cat.monthlyLimit)}" min="0" step="1000" style="width:150px;height:42px;" />
                    <button type="button" class="orda-btn-secondary" data-save-limit="${cat.id}" ${state.savingCatId === cat.id ? 'disabled' : ''}>
                      ${state.savingCatId === cat.id ? '...' : escapeHtml(t('common.save'))}
                    </button>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>
  `;

  bindEvents();
}

function bindEvents() {
  document.getElementById('settings-profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.savingProfile) return;
    const fullName = document.getElementById('set-fullname-input').value;
    state.error = '';
    state.savingProfile = true;
    renderPage();

    try {
      state.user = await updateUserProfile({ fullName });
      showGlobalNotice(t('settings.noticeProfileSaved'));
    } catch (err) {
      state.error = err.message || 'Error';
    } finally {
      state.savingProfile = false;
      renderPage();
    }
  });

  rootEl.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.getAttribute('data-set-lang'));
      renderPage();
    });
  });

  rootEl.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.getAttribute('data-set-theme'));
      renderPage();
    });
  });

  document.getElementById('reset-demo-btn')?.addEventListener('click', () => {
    resetAllDemoData();
  });

  rootEl.querySelectorAll('[data-save-limit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.getAttribute('data-save-limit'));
      const input = document.getElementById(`cat-limit-input-${id}`);
      state.error = '';
      state.savingCatId = id;
      renderPage();

      try {
        await updateCategoryLimit(id, input.value);
        state.categories = await getExpenseCategories();
        showGlobalNotice(t('settings.noticeLimitSaved'));
      } catch (err) {
        state.error = err.message || 'Error';
      } finally {
        state.savingCatId = null;
        renderPage();
      }
    });
  });
}

async function init() {
  renderShell({
    activeNavId: 'settings',
    user: { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: () => renderPage(),
  });
  try {
    const [user, categories] = await Promise.all([
      getCurrentUser(),
      getExpenseCategories(),
    ]);
    state.user = user;
    state.categories = categories;
    renderPage();
  } catch (err) {
    rootEl.innerHTML = `<div class="orda-card"><div class="orda-alert orda-alert--error">${escapeHtml(err.message)}</div></div>`;
  }
}

init();
