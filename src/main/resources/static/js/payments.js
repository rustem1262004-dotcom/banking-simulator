import {
  getCurrentUser,
  getAccounts,
  getExpenseCategories,
  getServiceCatalog,
  getPaymentTemplates,
  createPaymentTemplate,
  getRecentPayments,
  createPayment,
} from './api.js';
import { getLang, t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import { renderShell, showGlobalNotice, refreshNotificationsBadge } from './layout.js';
import { isMobileView } from './mobile-app.js';

// На телефоне форма оплаты находится ниже списка провайдеров: после выбора прокручиваем к ней.
function scrollToPayFormOnPhone() {
  if (!isMobileView()) return;
  document.getElementById('pay-form-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const CATEGORY_ICONS = {
  mobile: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  utilities: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
  transport: '<rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16M8 21l2-4m6 4l-2-4"/>',
  education: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  internet: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
  gov: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3l9-5z"/>',
};

const state = {
  user: null,
  accounts: [],
  expenseCategories: [],
  catalog: [],
  templates: [],
  recentPayments: [],
  loading: true,
  loadError: null,
  searchQuery: '',
  selectedCategoryId: 'mobile',
  selectedProviderId: 'activ',
  selectedAccountId: '',
  requisite: '',
  amountStr: '',
  selectedExpenseCatId: '1',
  saveTemplateChecked: false,
  isSubmitting: false,
  formError: null,
  receipt: null,
};

async function init() {
  try {
    state.loading = true;
    renderLoading();

    const [user, accounts, expenseCategories, catalog, templates, recentPayments] =
      await Promise.all([
        getCurrentUser(),
        getAccounts(),
        getExpenseCategories(),
        getServiceCatalog(),
        getPaymentTemplates().catch(() => []),
        getRecentPayments(),
      ]);

    state.user = user;
    state.accounts = accounts;
    state.expenseCategories = expenseCategories;
    state.catalog = catalog;
    state.templates = templates;
    state.recentPayments = recentPayments;
    state.selectedAccountId = accounts[0] ? String(accounts[0].id) : '';

    // Категория расходов по умолчанию берётся из открытой категории услуг
    // (раньше стояло '1', и оплата связи попадала в расходы «Food»).
    const startCat = catalog.find((c) => c.id === state.selectedCategoryId) || catalog[0];
    if (startCat) state.selectedExpenseCatId = String(startCat.defaultExpenseCategoryId);

    const searchParams = new URLSearchParams(window.location.search);
    const urlCategory = searchParams.get('category') || searchParams.get('cat');
    if (urlCategory) {
      const matchedCat = catalog.find((c) => c.id === urlCategory);
      if (matchedCat) {
        state.selectedCategoryId = matchedCat.id;
        state.selectedProviderId = matchedCat.providers[0].id;
        state.selectedExpenseCatId = String(matchedCat.defaultExpenseCategoryId);
      }
    }

    state.loading = false;
    state.loadError = null;

    renderPage();
  } catch (err) {
    state.loading = false;
    state.loadError = err.message || 'Error';
    renderShell({
      activeNavId: 'payments',
      user: { fullName: 'Рустем А.', initials: 'Р' },
      onLanguageChange: () => renderPage(),
    });
    renderErrorState();
  }
}

function renderLoading() {
  renderShell({
    activeNavId: 'payments',
    user: { fullName: '...', initials: 'Р' },
    onLanguageChange: () => renderPage(),
  });

  document.getElementById('pay-catalog-container').innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:12px;">
      <div class="orda-skeleton" style="height:108px;"></div>
      <div class="orda-skeleton" style="height:108px;"></div>
      <div class="orda-skeleton" style="height:108px;"></div>
    </div>
  `;
  document.getElementById('pay-form-container').innerHTML = `
    <div class="orda-skeleton" style="height:26px; width:55%; margin-bottom:18px;"></div>
    <div class="orda-skeleton" style="height:48px; margin-bottom:14px;"></div>
    <div class="orda-skeleton" style="height:48px; margin-bottom:14px;"></div>
    <div class="orda-skeleton" style="height:52px;"></div>
  `;
  document.getElementById('pay-recent-container').innerHTML = `
    <div class="orda-skeleton" style="height:44px; margin-bottom:10px;"></div>
    <div class="orda-skeleton" style="height:44px;"></div>
  `;
}

function renderErrorState() {
  const html = `
    <div class="orda-alert orda-alert--error">
      <span>${escapeHtml(state.loadError)}</span>
    </div>
    <button type="button" class="orda-btn-secondary" id="pay-retry-btn">${escapeHtml(t('payments.retryBtn'))}</button>
  `;
  document.getElementById('pay-form-container').innerHTML = html;
  document.getElementById('pay-retry-btn')?.addEventListener('click', init);
}

function applyStaticTranslations() {
  document.title = t('payments.pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(key);
  });
  const searchEl = document.getElementById('pay-search-input');
  if (searchEl) searchEl.placeholder = t('payments.searchPlaceholder');
}

function getSelectedCategory() {
  return state.catalog.find((c) => c.id === state.selectedCategoryId) || state.catalog[0];
}

function getSelectedProvider() {
  const cat = getSelectedCategory();
  if (!cat) return null;
  return cat.providers.find((p) => p.id === state.selectedProviderId) || cat.providers[0];
}

function computePreviewNumbers() {
  const provider = getSelectedProvider();
  const amount = Number(String(state.amountStr).replace(',', '.'));
  const validAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;

  let fee = 0;
  if (validAmount > 0 && provider && Number(provider.feePercent) > 0) {
    fee = Math.max(
      Number(provider.feeMin || 0),
      (validAmount * Number(provider.feePercent)) / 100
    );
  }
  const total = validAmount + fee;
  return { validAmount, fee, total };
}

function renderTemplates() {
  const section = document.getElementById('pay-templates-section');
  const grid = document.getElementById('pay-templates-grid');
  if (!section || !grid) return;

  if (!state.templates.length) {
    section.style.display = 'none';
    return;
  }
  section.style.display = 'block';

  grid.innerHTML = state.templates
    .map((tpl) => {
      const cat = state.catalog.find((c) => c.id === tpl.categoryId);
      const iconClass = cat ? cat.iconClass : 'cat-mobile';
      const iconSvg = CATEGORY_ICONS[tpl.categoryId] || CATEGORY_ICONS.mobile;
      return `
        <button type="button" class="orda-template-card" data-tpl-id="${tpl.id}">
          <div style="display:flex; align-items:center; gap:12px; min-width:0;">
            <div class="orda-template-icon ${iconClass}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                ${iconSvg}
              </svg>
            </div>
            <div style="min-width:0;">
              <p class="orda-template-name">${escapeHtml(translateDynamic(tpl.title))}</p>
              <p class="orda-template-meta">${escapeHtml(tpl.requisite)}</p>
            </div>
          </div>
          <span class="orda-template-sum">${escapeHtml(formatMoney(tpl.amount))}</span>
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-tpl-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-tpl-id'));
      const tpl = state.templates.find((x) => x.id === id);
      if (!tpl) return;
      state.selectedCategoryId = tpl.categoryId;
      state.selectedProviderId = tpl.providerId;
      state.requisite = tpl.requisite;
      state.amountStr = String(Number(tpl.amount));
      state.selectedExpenseCatId = String(tpl.expenseCategoryId);
      state.receipt = null;
      state.formError = null;
      renderCatalog();
      renderForm();
    });
  });
}

function renderCatalog() {
  const container = document.getElementById('pay-catalog-container');
  if (!container) return;

  const lang = getLang();
  const q = state.searchQuery.trim().toLowerCase();

  const filteredCategories = state.catalog.filter((cat) => {
    if (!q) return true;
    const catName = (cat.name[lang] || cat.name.ru).toLowerCase();
    const providerMatch = cat.providers.some((p) => p.name.toLowerCase().includes(q));
    return catName.includes(q) || providerMatch;
  });

  if (filteredCategories.length === 0) {
    container.innerHTML = `
      <div class="orda-empty-state">
        <h4>${escapeHtml(t('payments.emptyTitle'))}</h4>
        <p>${escapeHtml(t('payments.emptyDesc'))}</p>
        <button type="button" class="orda-btn-secondary" id="pay-clear-search">${escapeHtml(t('payments.resetFilter'))}</button>
      </div>
    `;
    document.getElementById('pay-clear-search')?.addEventListener('click', () => {
      state.searchQuery = '';
      document.getElementById('pay-search-input').value = '';
      renderCatalog();
    });
    return;
  }

  if (!filteredCategories.some((c) => c.id === state.selectedCategoryId)) {
    state.selectedCategoryId = filteredCategories[0].id;
    state.selectedProviderId = filteredCategories[0].providers[0].id;
    state.selectedExpenseCatId = String(filteredCategories[0].defaultExpenseCategoryId);
  }

  const activeCategory = getSelectedCategory();

  const tilesHtml = filteredCategories
    .map((cat) => {
      const isActive = cat.id === activeCategory.id;
      const title = cat.name[lang] || cat.name.ru;
      return `
        <button type="button" class="orda-service-tile ${isActive ? 'is-active' : ''}" data-cat-id="${cat.id}">
          <div class="orda-service-icon ${cat.iconClass}">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              ${CATEGORY_ICONS[cat.id] || ''}
            </svg>
          </div>
          <div>
            <div class="orda-service-name">${escapeHtml(title)}</div>
            <div class="orda-service-count">${cat.providers.length} ${escapeHtml(t('payments.providersCount'))}</div>
          </div>
        </button>
      `;
    })
    .join('');

  const visibleProviders = activeCategory.providers.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || (activeCategory.name[lang] || '').toLowerCase().includes(q)
  );

  const providersHtml = (visibleProviders.length ? visibleProviders : activeCategory.providers)
    .map((prov) => {
      const isActive = prov.id === state.selectedProviderId;
      const feeText =
        Number(prov.feePercent) > 0
          ? `${t('transfers.feeLabel')} ${prov.feePercent}% (${formatMoney(prov.feeMin)})`
          : t('payments.feeFree');
      return `
        <button type="button" class="orda-provider-btn ${isActive ? 'is-active' : ''}" data-prov-id="${prov.id}">
          <div>
            <div class="orda-provider-title">${escapeHtml(translateDynamic(prov.name))}</div>
            <div class="orda-provider-fee">${escapeHtml(feeText)}</div>
          </div>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0; opacity:${isActive ? '1' : '0.4'}; color:var(--orda-blue);">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="orda-services-grid">${tilesHtml}</div>
    <div class="orda-providers-block">
      <div class="orda-section-label">
        <span>${escapeHtml(t('payments.providersTitle'))}</span>
      </div>
      <div class="orda-providers-list">${providersHtml}</div>
    </div>
  `;

  container.querySelectorAll('[data-cat-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-cat-id');
      const nextCat = state.catalog.find((c) => c.id === id);
      if (!nextCat) return;
      state.selectedCategoryId = nextCat.id;
      state.selectedProviderId = nextCat.providers[0].id;
      state.selectedExpenseCatId = String(nextCat.defaultExpenseCategoryId);
      state.receipt = null;
      state.formError = null;
      renderCatalog();
      renderForm();
    });
  });

  container.querySelectorAll('[data-prov-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedProviderId = btn.getAttribute('data-prov-id');
      state.receipt = null;
      state.formError = null;
      renderCatalog();
      renderForm();
      scrollToPayFormOnPhone();
    });
  });
}

function renderForm() {
  const container = document.getElementById('pay-form-container');
  if (!container) return;

  if (state.receipt) {
    const r = state.receipt;
    container.innerHTML = `
      <div class="orda-receipt">
        <div class="orda-receipt-badge">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 6L9 17l-5-5"/>
          </svg>
        </div>
        <span class="orda-pill orda-pill--success">${escapeHtml(t('payments.statusSuccess'))}</span>
        <div class="orda-receipt-amount">${escapeHtml(formatMoney(r.amount))}</div>
        <div style="font-size:14px; font-weight:600; color:var(--orda-text);">${escapeHtml(t('payments.receiptTitle'))}</div>

        <div class="orda-receipt-details">
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('payments.receiptCode'))}</span>
            <span>${escapeHtml(r.txCode)}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('payments.receiptProvider'))}</span>
            <span>${escapeHtml(translateDynamic(r.providerName))}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('payments.receiptRequisite'))}</span>
            <span>${escapeHtml(r.requisite)}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('payments.feeLabel'))}</span>
            <span>${escapeHtml(formatMoney(r.fee))}</span>
          </div>
          <div class="orda-receipt-line">
            <span>${escapeHtml(t('payments.receiptNewBalance'))} (${escapeHtml(r.accountNumber)})</span>
            <span style="color:var(--orda-blue);">${escapeHtml(formatMoney(r.newBalance ?? 0))}</span>
          </div>
        </div>

        <div class="orda-receipt-actions-3 orda-no-print">
          <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="pay-print-receipt" style="height:50px; border-radius:14px;">
            ${pdfIconSvg(15)}<span>${escapeHtml(t('payments.receiptPrintBtn'))}</span>
          </button>
          <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="pay-print-direct" style="height:50px; border-radius:14px; padding:0 16px;">
            ${printerIconSvg(15)}<span>${escapeHtml(t('common.printBtn'))}</span>
          </button>
          <button type="button" class="orda-btn-primary" id="pay-new-payment">
            ${escapeHtml(t('payments.receiptNewBtn'))}
          </button>
        </div>
      </div>
    `;

    const payDocPayload = {
      title: t('payments.receiptTitle'),
      subtitle: translateDynamic(r.providerName),
      docCode: r.txCode,
      fileName: `ORDA_Payment_${r.txCode}`,
      metaPairs: [
        [t('payments.receiptCode'), r.txCode],
        [t('common.date'), formatDateTime(r.createdAt)],
        [t('payments.receiptProvider'), translateDynamic(r.providerName)],
        [t('payments.receiptRequisite'), r.requisite],
        [t('payments.accountLabel'), r.accountNumber],
      ],
      summaryPairs: [
        [t('payments.paymentAmountLabel'), formatMoney(r.amount), false],
        [t('payments.feeLabel'), formatMoney(r.fee), false],
        [t('payments.receiptNewBalance'), formatMoney(r.newBalance ?? 0), true],
      ],
    };

    document.getElementById('pay-print-receipt')?.addEventListener('click', () => {
      downloadOrdaPdf(payDocPayload);
    });
    document.getElementById('pay-print-direct')?.addEventListener('click', () => {
      printOrdaDocument(payDocPayload);
    });
    document.getElementById('pay-new-payment')?.addEventListener('click', () => {
      state.receipt = null;
      state.amountStr = '';
      renderForm();
    });
    return;
  }

  const provider = getSelectedProvider();
  const selectedAccount =
    state.accounts.find((a) => String(a.id) === state.selectedAccountId) || state.accounts[0];
  const selectedExpCat = state.expenseCategories.find(
    (c) => String(c.id) === state.selectedExpenseCatId
  );

  const { validAmount, fee, total } = computePreviewNumbers();

  let budgetBoxHtml = '';
  if (selectedExpCat) {
    const limitNum = Number(selectedExpCat.monthlyLimit || 0);
    const spentNum = Number(selectedExpCat.spentThisMonth || 0);
    const projectedSpent = spentNum + validAmount;
    const pct = limitNum > 0 ? Math.min(100, Math.round((projectedSpent / limitNum) * 100)) : 0;
    const isOver = limitNum > 0 && projectedSpent > limitNum;
    const isWarn = !isOver && pct >= 80;

    budgetBoxHtml = `
      <div class="orda-budget-box">
        <div class="orda-budget-row">
          <span>${escapeHtml(t('payments.budgetTitle'))}: <strong>${escapeHtml(translateDynamic(selectedExpCat.name))}</strong></span>
          <span>${escapeHtml(formatMoney(spentNum))} ${escapeHtml(t('payments.budgetOf'))} ${escapeHtml(formatMoney(limitNum))}</span>
        </div>
        <div class="orda-budget-bar">
          <div class="orda-budget-fill ${isOver ? 'is-over' : isWarn ? 'is-warn' : ''}" style="width:${pct}%"></div>
        </div>
        ${
          isOver
            ? `<div style="margin-top:8px; font-size:12px; font-weight:600; color:var(--orda-danger);">
                 ${escapeHtml(t('payments.budgetExceeded'))} ${escapeHtml(formatMoney(projectedSpent - limitNum))}
               </div>`
            : ''
        }
      </div>
    `;
  }

  const accountOptions = state.accounts
    .map(
      (acc) => `
      <option value="${acc.id}" ${String(acc.id) === String(selectedAccount?.id) ? 'selected' : ''}>
        ${escapeHtml(t('common.account'))} ${escapeHtml(acc.accountNumber)} — ${escapeHtml(translateDynamic(acc.ownerLabel))} (${escapeHtml(formatMoney(acc.balance))})
      </option>
    `
    )
    .join('');

  const categoryOptions = state.expenseCategories
    .map(
      (c) => `
      <option value="${c.id}" ${String(c.id) === state.selectedExpenseCatId ? 'selected' : ''}>
        ${escapeHtml(translateDynamic(c.name))}
      </option>
    `
    )
    .join('');

  const matchingTemplates = state.templates.filter(
    (tpl) => tpl.categoryId === state.selectedCategoryId
  );

  const feePillHtml =
    Number(provider?.feePercent || 0) > 0
      ? `<span class="orda-pill orda-pill--gold">${escapeHtml(provider.feePercent)}% (${escapeHtml(formatMoney(provider.feeMin))})</span>`
      : `<span class="orda-pill orda-pill--success">${escapeHtml(t('payments.feeFree'))}</span>`;

  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
      <h2 class="orda-card-title" style="margin:0;">${escapeHtml(provider ? translateDynamic(provider.name) : '')}</h2>
      ${feePillHtml}
    </div>

    <form id="pay-submit-form" novalidate>
      <div class="orda-field">
        <label class="orda-label" for="pay-account-select">${escapeHtml(t('payments.accountLabel'))}</label>
        <select id="pay-account-select" class="orda-select">${accountOptions}</select>
      </div>

      <div class="orda-field">
        <label class="orda-label" for="pay-requisite-input">
          <span>${escapeHtml(t('payments.requisiteLabel'))}</span>
          <span class="orda-label-hint">${escapeHtml(provider?.hint || '')}</span>
        </label>
        <input
          type="text"
          id="pay-requisite-input"
          class="orda-input"
          value="${escapeHtml(state.requisite)}"
          placeholder="${escapeHtml(provider?.placeholder || '')}"
        />
        ${
          matchingTemplates.length
            ? `<div class="orda-amount-chips" style="margin-top:8px;">
                ${matchingTemplates
                  .map(
                    (tpl) =>
                      `<button type="button" class="orda-chip" data-quick-tpl="${tpl.id}">${escapeHtml(translateDynamic(tpl.title))} · ${escapeHtml(tpl.requisite)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>

      <div class="orda-field">
        <label class="orda-label" for="pay-amount-input">${escapeHtml(t('payments.amountLabel'))}</label>
        <div class="orda-input-wrap">
          <input
            type="number"
            step="0.01"
            min="1"
            id="pay-amount-input"
            class="orda-input has-suffix"
            value="${escapeHtml(state.amountStr)}"
            placeholder="0.00"
          />
          <span class="orda-input-suffix">KZT</span>
        </div>
        <div class="orda-amount-chips">
          ${[1000, 2000, 5000, 10000]
            .map(
              (preset) =>
                `<button type="button" class="orda-chip" data-preset="${preset}">${preset.toLocaleString('ru-RU')} ₸</button>`
            )
            .join('')}
        </div>
      </div>

      <details class="orda-optional-details">
        <summary>
          <span>${escapeHtml(t('payments.optionalBudgetToggle'))}${selectedExpCat ? `: ${escapeHtml(translateDynamic(selectedExpCat.name))}` : ''}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
        </summary>
        <div class="orda-optional-body">
          <div class="orda-field">
            <label class="orda-label" for="pay-expense-cat">${escapeHtml(t('payments.categoryLabel'))}</label>
            <select id="pay-expense-cat" class="orda-select">
              <option value="">${escapeHtml(t('payments.categoryPlaceholder'))}</option>
              ${categoryOptions}
            </select>
          </div>

          ${budgetBoxHtml}

          <label style="display:flex; align-items:center; gap:9px; font-size:13px; color:var(--orda-text-secondary); cursor:pointer;">
            <input type="checkbox" id="pay-save-tpl" ${state.saveTemplateChecked ? 'checked' : ''} style="width:16px; height:16px; accent-color:var(--orda-blue);" />
            <span>${escapeHtml(t('payments.saveTemplateLabel'))}</span>
          </label>
        </div>
      </details>

      <div class="orda-summary-box" style="margin:14px 0 18px;">
        <div class="orda-summary-row">
          <span>${escapeHtml(t('payments.feeLabel'))}</span>
          <span class="tabular" id="pay-preview-fee">${escapeHtml(formatMoney(fee))}</span>
        </div>
        <div class="orda-summary-total">
          <span>${escapeHtml(t('payments.totalLabel'))}</span>
          <strong class="tabular" id="pay-preview-total">${escapeHtml(formatMoney(total))}</strong>
        </div>
      </div>

      ${
        state.formError
          ? `<div class="orda-alert orda-alert--error" role="alert">${escapeHtml(state.formError)}</div>`
          : ''
      }

      <button type="submit" class="orda-btn-primary" id="pay-submit-btn" ${state.isSubmitting ? 'disabled' : ''}>
        ${escapeHtml(state.isSubmitting ? t('payments.submittingBtn') : validAmount > 0 ? `${t('payments.submitBtn')} ${formatMoney(total)}` : t('payments.submitBtn'))}
      </button>
    </form>
  `;

  const updateSummaryLive = () => {
    const p = computePreviewNumbers();
    const fEl = document.getElementById('pay-preview-fee');
    const tEl = document.getElementById('pay-preview-total');
    const btnEl = document.getElementById('pay-submit-btn');
    if (fEl) fEl.textContent = formatMoney(p.fee);
    if (tEl) tEl.textContent = formatMoney(p.total);
    if (btnEl && !state.isSubmitting) {
      btnEl.textContent = p.validAmount > 0 ? `${t('payments.submitBtn')} ${formatMoney(p.total)}` : t('payments.submitBtn');
    }
  };

  document.getElementById('pay-account-select')?.addEventListener('change', (e) => {
    state.selectedAccountId = e.target.value;
    state.formError = null;
  });

  document.getElementById('pay-requisite-input')?.addEventListener('input', (e) => {
    state.requisite = e.target.value;
    state.formError = null;
  });

  document.getElementById('pay-amount-input')?.addEventListener('input', (e) => {
    state.amountStr = e.target.value;
    state.formError = null;
    updateSummaryLive();
  });

  document.getElementById('pay-expense-cat')?.addEventListener('change', (e) => {
    state.selectedExpenseCatId = e.target.value;
    state.formError = null;
    renderForm();
  });

  document.getElementById('pay-save-tpl')?.addEventListener('change', (e) => {
    state.saveTemplateChecked = e.target.checked;
  });

  container.querySelectorAll('[data-quick-tpl]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const id = Number(chip.getAttribute('data-quick-tpl'));
      const tpl = state.templates.find((x) => x.id === id);
      if (!tpl) return;
      state.requisite = tpl.requisite;
      state.amountStr = String(Number(tpl.amount));
      state.formError = null;
      renderForm();
    });
  });

  container.querySelectorAll('[data-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.amountStr = chip.getAttribute('data-preset');
      state.formError = null;
      renderForm();
    });
  });

  document.getElementById('pay-submit-form')?.addEventListener('submit', handlePaymentSubmit);
}

async function handlePaymentSubmit(e) {
  e.preventDefault();
  if (state.isSubmitting) return;

  const account = state.accounts.find((a) => String(a.id) === state.selectedAccountId);
  const provider = getSelectedProvider();
  const { validAmount, fee, total } = computePreviewNumbers();

  if (!account) {
    state.formError = t('payments.errSelectAccount');
    renderForm();
    return;
  }
  if (state.requisite.trim().length < 5) {
    state.formError = t('payments.errRequisite');
    renderForm();
    return;
  }
  if (validAmount <= 0) {
    state.formError = t('payments.errAmount');
    renderForm();
    return;
  }
  if (!state.selectedExpenseCatId) {
    state.formError = t('payments.errCategory');
    renderForm();
    return;
  }
  if (total > Number(account.balance)) {
    state.formError = `${t('payments.errInsufficient')} (${formatMoney(account.balance)})`;
    renderForm();
    return;
  }

  state.isSubmitting = true;
  state.formError = null;
  renderForm();

  try {
    const result = await createPayment({
      accountId: account.id,
      providerId: provider.id,
      providerName: provider.name,
      requisite: state.requisite.trim(),
      amount: validAmount.toFixed(2),
      previewFee: fee.toFixed(2),
      expenseCategoryId: Number(state.selectedExpenseCatId),
    });

    refreshNotificationsBadge();
    if (state.saveTemplateChecked) {
      await createPaymentTemplate({
        providerId: provider.id,
        providerName: provider.name,
        requisite: state.requisite.trim(),
        amount: validAmount.toFixed(2),
        expenseCategoryId: Number(state.selectedExpenseCatId),
      }).catch(() => {});
      state.templates = await getPaymentTemplates().catch(() => state.templates);
      state.saveTemplateChecked = false;
      showGlobalNotice(t('payments.errSaveTemplateHint'));
    }
    const [freshAccounts, freshCategories, freshPayments] = await Promise.all([
      getAccounts(),
      getExpenseCategories(),
      getRecentPayments(),
    ]);

    state.accounts = freshAccounts;
    state.expenseCategories = freshCategories;
    state.recentPayments = freshPayments;
    state.receipt = result;
    state.isSubmitting = false;

    renderForm();
    renderRecentPayments();
  } catch (err) {
    state.isSubmitting = false;
    state.formError = err.message;
    renderForm();
  }
}

function renderRecentPayments() {
  const container = document.getElementById('pay-recent-container');
  if (!container) return;

  if (!state.recentPayments.length) {
    container.innerHTML = `
      <div class="orda-empty-state">
        <h4>${escapeHtml(t('payments.emptyPaymentsTitle'))}</h4>
        <p>${escapeHtml(t('payments.emptyPaymentsDesc'))}</p>
      </div>
    `;
    return;
  }

  const rowsHtml = state.recentPayments
    .map((tx) => {
      let pillClass = 'orda-pill--success';
      let statusLabel = t('payments.statusSuccess');
      if (tx.status === 'PENDING') {
        pillClass = 'orda-pill--pending';
        statusLabel = t('payments.statusPending');
      } else if (tx.status === 'FAILED') {
        pillClass = 'orda-pill--error';
        statusLabel = t('payments.statusError');
      }

      return `
        <tr>
          <td style="color:var(--orda-text-secondary); white-space:nowrap;">${escapeHtml(formatDateTime(tx.createdAt))}</td>
          <td>
            <div style="font-weight:600; color:var(--orda-text);">${escapeHtml(translateDynamic(tx.providerName))}</div>
            <div style="font-size:12px; color:var(--orda-text-muted);">${escapeHtml(tx.requisite)} · ${escapeHtml(tx.txCode)}</div>
          </td>
          <td style="color:var(--orda-text-secondary); white-space:nowrap;">${escapeHtml(tx.accountNumber)}</td>
          <td style="color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(tx.expenseCategoryName))}</td>
          <td style="font-weight:700; text-align:right; white-space:nowrap;">− ${escapeHtml(formatMoney(tx.amount))}</td>
          <td style="text-align:right;"><span class="orda-pill ${pillClass}">${escapeHtml(statusLabel)}</span></td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="orda-table-wrap">
      <table class="orda-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('payments.colDate'))}</th>
            <th>${escapeHtml(t('payments.colService'))}</th>
            <th>${escapeHtml(t('payments.colAccount'))}</th>
            <th>${escapeHtml(t('payments.colCategory'))}</th>
            <th style="text-align:right;">${escapeHtml(t('payments.colAmount'))}</th>
            <th style="text-align:right;">${escapeHtml(t('payments.colStatus'))}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderPage() {
  renderShell({
    activeNavId: 'payments',
    user: state.user || { fullName: 'Рустем А.', initials: 'Р' },
    onLanguageChange: () => renderPage(),
  });
  applyStaticTranslations();
  renderTemplates();
  renderCatalog();
  renderForm();
  renderRecentPayments();
}

document.getElementById('pay-search-input')?.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderCatalog();
});

document.getElementById('pay-back-btn')?.addEventListener('click', () => {
  window.location.href = '/index.html';
});

init();
