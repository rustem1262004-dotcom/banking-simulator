import {
  getCurrentUser,
  getExpenseCategories,
  getCards,
  createExpenseCategory,
  updateExpenseCategoryName,
  saveAllCategoryLimits,
  updateCardLimit,
} from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, escapeHtml } from './utils.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';

const rootEl = document.getElementById('limits-content-root');

const state = {
  user: null,
  categories: [],
  cards: [],
  draftLimits: {},
  cardDraftLimits: {},
  editingCategoryId: null,
  editingName: '',
  newCategoryName: '',
  loading: true,
  savingLimits: false,
  addingCategory: false,
  error: '',
};

function initDrafts() {
  state.draftLimits = {};
  for (const cat of state.categories) {
    state.draftLimits[cat.id] = Number(cat.monthlyLimit || 0).toFixed(2);
  }
  state.cardDraftLimits = {};
  for (const card of state.cards) {
    state.cardDraftLimits[card.id] = Number(card.dailyLimit || 0).toFixed(2);
  }
}

function renderLoading() {
  renderShell({
    activeNavId: 'limits',
    user: { fullName: '...', initials: 'Р' },
    onLanguageChange: renderPage,
  });
  if (!rootEl) return;
  rootEl.innerHTML = `
    <div class="orda-limits-grid">
      <div class="orda-skeleton" style="height:420px; border-radius:20px;"></div>
      <div class="orda-skeleton" style="height:420px; border-radius:20px;"></div>
    </div>
  `;
}

function getCurrentMonthYearLabel() {
  const now = new Date();
  const months = t('limits.months');
  const monthName = Array.isArray(months) && months[now.getMonth()] ? months[now.getMonth()] : '';
  return `${monthName} ${now.getFullYear()}`.trim();
}

function renderPage() {
  if (!rootEl) return;
  document.title = t('limits.pageTitle');
  renderShell({
    activeNavId: 'limits',
    user: state.user || { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: renderPage,
  });
  refreshNotificationsBadge();

  const monthYear = getCurrentMonthYearLabel();

  const categoriesHtml = state.categories
    .map((cat) => {
      const isEditing = Number(state.editingCategoryId) === Number(cat.id);
      if (isEditing) {
        return `
          <div class="orda-limits-cat-row" style="gap:8px;">
            <input type="text" class="orda-input" id="lim-edit-input-${cat.id}" value="${escapeHtml(state.editingName)}" style="height:38px; flex:1;" />
            <button type="button" class="orda-btn-primary" data-save-edit-cat="${cat.id}" style="width:auto; height:38px; padding:0 12px; border-radius:10px; font-size:13px;">✓</button>
            <button type="button" class="orda-btn-secondary" id="lim-cancel-edit-cat" style="height:38px; padding:0 12px;">✕</button>
          </div>
        `;
      }
      return `
        <div class="orda-limits-cat-row">
          <span style="font-size:14.5px; font-weight:500; color:var(--orda-text);">${escapeHtml(translateDynamic(cat.name))}</span>
          <button type="button" class="orda-limits-cat-edit-btn" data-edit-cat="${cat.id}" title="${escapeHtml(t('limits.renameHint'))}" aria-label="${escapeHtml(t('limits.renameHint'))}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
          </button>
        </div>
      `;
    })
    .join('');

  const budgetRowsHtml = state.categories
    .map((cat) => {
      const spent = Number(cat.spentThisMonth || 0);
      const draftVal = state.draftLimits[cat.id] ?? Number(cat.monthlyLimit || 0).toFixed(2);
      const limitNum = Number(draftVal);
      const pct = limitNum > 0 ? Math.round((spent / limitNum) * 100) : spent > 0 ? 100 : 0;
      const barPct = Math.min(100, Math.max(0, pct));
      const fillCls = pct > 100 ? 'is-over' : pct >= 80 ? 'is-warn' : '';

      return `
        <div class="orda-limits-budget-row" data-budget-row="${cat.id}">
          <div class="orda-limits-budget-top">
            <div style="font-size:15.5px; font-weight:700; color:var(--orda-text);">
              ${escapeHtml(translateDynamic(cat.name))}
            </div>
            <div class="orda-limits-input-box">
              <label for="lim-budget-inp-${cat.id}">${escapeHtml(t('limits.limitInputLabel'))}</label>
              <input type="number" step="100" min="0" class="orda-input tabular" id="lim-budget-inp-${cat.id}" data-limit-input="${cat.id}" value="${escapeHtml(draftVal)}" />
            </div>
          </div>
          <div id="lim-meta-${cat.id}" class="tabular" style="font-size:12.5px; color:var(--orda-text-secondary); margin-bottom:8px;">
            ${escapeHtml(formatMoney(spent))} / ${escapeHtml(formatMoney(Number.isFinite(limitNum) && limitNum >= 0 ? limitNum : 0))} (${pct}%)
          </div>
          <div class="orda-budget-bar">
            <div id="lim-bar-${cat.id}" class="orda-budget-fill ${fillCls}" style="width:${barPct}%;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const cardLimitsHtml = state.cards
    .map((card) => {
      const draftCardVal = state.cardDraftLimits[card.id] ?? Number(card.dailyLimit || 0).toFixed(2);
      return `
        <div class="orda-account-item" style="display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;">
          <div>
            <div style="font-weight:700; color:var(--orda-text);">${escapeHtml(card.maskedNumber)} · ${escapeHtml(card.accountNumber)}</div>
            <div style="font-size:12.5px; color:var(--orda-text-muted); margin-top:2px;">${escapeHtml(t('limits.cardDailySub'))}</div>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <input type="number" step="1000" min="1000" class="orda-input tabular" data-card-limit-inp="${card.id}" value="${escapeHtml(draftCardVal)}" style="width:165px; height:40px; text-align:right; font-weight:600;" />
            <button type="button" class="orda-btn-secondary" data-save-card-limit="${card.id}" style="height:40px;">${escapeHtml(t('common.save'))}</button>
          </div>
        </div>
      `;
    })
    .join('');

  rootEl.innerHTML = `
    <div class="orda-page-header">
      <div class="orda-page-header-left">
        <a href="/cards.html" class="orda-back-btn" aria-label="Back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </a>
        <div>
          <h1 class="orda-page-title">${escapeHtml(t('limits.title'))}</h1>
          <p class="orda-page-subtitle">${escapeHtml(t('limits.subtitle'))}</p>
        </div>
      </div>
    </div>

    ${state.error ? `<div class="orda-alert orda-alert--error" style="margin-bottom:18px;">${escapeHtml(state.error)}</div>` : ''}

    <div class="orda-limits-grid" style="margin-bottom:22px;">
      <section class="orda-card">
        <h2 class="orda-card-title" style="margin-bottom:14px;">${escapeHtml(t('limits.categoriesCardTitle'))}</h2>

        <div class="orda-limits-cat-list">
          ${categoriesHtml}
        </div>

        <form id="lim-add-cat-form" style="margin-top:18px;" novalidate>
          <div class="orda-field" style="margin-bottom:12px;">
            <label class="orda-label" for="lim-new-cat-name">${escapeHtml(t('limits.newCategoryLabel'))}</label>
            <input type="text" class="orda-input" id="lim-new-cat-name" value="${escapeHtml(state.newCategoryName)}" placeholder="${escapeHtml(t('limits.newCategoryPlaceholder'))}" />
          </div>
          <button type="submit" class="orda-btn-primary" id="lim-add-cat-btn" ${state.addingCategory ? 'disabled' : ''}>
            ${escapeHtml(t('limits.addCategoryBtn'))}
          </button>
        </form>
      </section>

      <section class="orda-card">
        <h2 class="orda-card-title" style="margin-bottom:10px;">
          ${escapeHtml(t('limits.budgetCardTitle', { period: monthYear }))}
        </h2>

        <form id="lim-budgets-form" novalidate>
          <div>
            ${budgetRowsHtml}
          </div>

          <div style="display:flex; align-items:center; gap:10px; margin-top:20px; flex-wrap:wrap;">
            <button type="button" class="orda-btn-secondary" id="lim-cancel-btn" style="height:44px;">
              ${escapeHtml(t('limits.cancelBtn'))}
            </button>
            <button type="submit" class="orda-btn-primary" id="lim-save-btn" style="width:auto; height:44px; padding:0 22px;" ${state.savingLimits ? 'disabled' : ''}>
              ${escapeHtml(t('limits.saveBtn'))}
            </button>
          </div>
        </form>
      </section>
    </div>

    <section class="orda-card">
      <div class="orda-card-head">
        <h2 class="orda-card-title">${escapeHtml(t('limits.cardLimitsTitle'))}</h2>
        <a href="/cards.html" class="orda-link-more">${escapeHtml(t('nav.cards'))} →</a>
      </div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${cardLimitsHtml}
      </div>
    </section>
  `;

  bindEvents();
}

function bindEvents() {
  rootEl.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const catId = Number(btn.getAttribute('data-edit-cat'));
      const cat = state.categories.find((c) => c.id === catId);
      if (!cat) return;
      state.editingCategoryId = catId;
      state.editingName = cat.name;
      state.error = '';
      renderPage();
    });
  });

  document.getElementById('lim-cancel-edit-cat')?.addEventListener('click', () => {
    state.editingCategoryId = null;
    state.editingName = '';
    renderPage();
  });

  rootEl.querySelectorAll('[data-save-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const catId = Number(btn.getAttribute('data-save-edit-cat'));
      const inp = document.getElementById(`lim-edit-input-${catId}`);
      const nextName = inp ? inp.value : state.editingName;
      btn.disabled = true;
      state.error = '';
      try {
        const updated = await updateExpenseCategoryName(catId, nextName);
        state.categories = state.categories.map((c) => (c.id === catId ? updated : c));
        state.editingCategoryId = null;
        state.editingName = '';
        showGlobalNotice(t('limits.noticeCategoryRenamed'));
        renderPage();
      } catch (err) {
        state.error = err.message;
        renderPage();
      }
    });
  });

  document.getElementById('lim-new-cat-name')?.addEventListener('input', (e) => {
    state.newCategoryName = e.target.value;
  });

  document.getElementById('lim-add-cat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.addingCategory) return;
    state.error = '';
    state.addingCategory = true;
    try {
      const created = await createExpenseCategory({ name: state.newCategoryName, monthlyLimit: '50000.00' });
      state.categories.push(created);
      state.draftLimits[created.id] = Number(created.monthlyLimit || 50000).toFixed(2);
      state.newCategoryName = '';
      showGlobalNotice(t('limits.noticeCategoryAdded', { name: created.name }));
    } catch (err) {
      state.error = err.message;
    } finally {
      state.addingCategory = false;
      renderPage();
    }
  });

  rootEl.querySelectorAll('[data-limit-input]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const catId = Number(inp.getAttribute('data-limit-input'));
      state.draftLimits[catId] = e.target.value;
      const cat = state.categories.find((c) => c.id === catId);
      if (!cat) return;
      const spent = Number(cat.spentThisMonth || 0);
      const limitNum = Number(e.target.value);
      const pct = limitNum > 0 ? Math.round((spent / limitNum) * 100) : spent > 0 ? 100 : 0;
      const metaEl = document.getElementById(`lim-meta-${catId}`);
      const barEl = document.getElementById(`lim-bar-${catId}`);
      if (metaEl) {
        metaEl.textContent = `${formatMoney(spent)} / ${formatMoney(Number.isFinite(limitNum) && limitNum >= 0 ? limitNum : 0)} (${pct}%)`;
      }
      if (barEl) {
        barEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
        barEl.className = `orda-budget-fill ${pct > 100 ? 'is-over' : pct >= 80 ? 'is-warn' : ''}`;
      }
    });
  });

  document.getElementById('lim-cancel-btn')?.addEventListener('click', () => {
    state.error = '';
    initDrafts();
    renderPage();
  });

  document.getElementById('lim-budgets-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.savingLimits) return;
    state.error = '';
    state.savingLimits = true;
    try {
      const updates = state.categories.map((cat) => ({
        id: cat.id,
        monthlyLimit: state.draftLimits[cat.id] ?? cat.monthlyLimit,
      }));
      state.categories = await saveAllCategoryLimits(updates);
      initDrafts();
      showGlobalNotice(t('limits.noticeLimitsSaved'));
    } catch (err) {
      state.error = err.message;
    } finally {
      state.savingLimits = false;
      renderPage();
    }
  });

  rootEl.querySelectorAll('[data-card-limit-inp]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const cardId = Number(inp.getAttribute('data-card-limit-inp'));
      state.cardDraftLimits[cardId] = e.target.value;
    });
  });

  rootEl.querySelectorAll('[data-save-card-limit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cardId = Number(btn.getAttribute('data-save-card-limit'));
      const val = state.cardDraftLimits[cardId];
      btn.disabled = true;
      state.error = '';
      try {
        const updated = await updateCardLimit(cardId, val);
        state.cards = state.cards.map((c) => (c.id === cardId ? updated : c));
        state.cardDraftLimits[cardId] = Number(updated.dailyLimit).toFixed(2);
        showGlobalNotice(t('home.limitUpdated', { amount: formatMoney(updated.dailyLimit) }));
      } catch (err) {
        state.error = err.message;
      } finally {
        btn.disabled = false;
        renderPage();
      }
    });
  });
}

async function init() {
  try {
    state.loading = true;
    renderLoading();
    const [user, categories, cards] = await Promise.all([
      getCurrentUser(),
      getExpenseCategories(),
      getCards(),
    ]);
    state.user = user;
    state.categories = categories;
    state.cards = cards;
    initDrafts();
    state.loading = false;
    renderPage();
  } catch (err) {
    state.loading = false;
    state.error = err.message || 'Error';
    renderPage();
  }
}

init();
