import { getCurrentUser, getAccounts, getAllTransactions } from './api.js';
import { t, translateDynamic } from './i18n.js';
import { formatMoney, formatDateTime, escapeHtml, printOrdaDocument, downloadOrdaPdf, pdfIconSvg, printerIconSvg } from './utils.js';
import { renderShell } from './layout.js';

const state = {
  user: null,
  accounts: [],
  transactions: [],
  query: '',
  typeFilter: 'ALL',
  accountFilter: 'ALL',
  minAmount: '',
  maxAmount: '',
};

async function init() {
  const [user, accounts, txs] = await Promise.all([
    getCurrentUser(),
    getAccounts(),
    getAllTransactions(),
  ]);
  state.user = user;
  state.accounts = accounts;
  state.transactions = txs;

  const params = new URLSearchParams(window.location.search);
  const urlAcc = params.get('account');
  if (urlAcc) state.accountFilter = urlAcc;
  const urlType = params.get('type');
  if (['DEPOSIT', 'TRANSFER', 'PAYMENT', 'WITHDRAWAL'].includes(urlType)) {
    state.typeFilter = urlType;
  }

  renderPage();
}

function getFiltered() {
  const q = state.query.trim().toLowerCase();
  const minA = state.minAmount ? Number(state.minAmount) : null;
  const maxA = state.maxAmount ? Number(state.maxAmount) : null;

  return state.transactions.filter((tx) => {
    if (state.typeFilter !== 'ALL' && tx.type !== state.typeFilter) return false;
    if (state.accountFilter !== 'ALL' && tx.accountNumber !== state.accountFilter) return false;
    const amt = Number(tx.amount);
    if (minA !== null && amt < minA) return false;
    if (maxA !== null && amt > maxA) return false;
    if (!q) return true;
    return (
      tx.txCode.toLowerCase().includes(q) ||
      tx.title.toLowerCase().includes(q) ||
      translateDynamic(tx.title).toLowerCase().includes(q) ||
      tx.counterparty.toLowerCase().includes(q) ||
      tx.categoryName.toLowerCase().includes(q) ||
      translateDynamic(tx.categoryName).toLowerCase().includes(q)
    );
  });
}

function renderTableHtml(filtered) {
  if (!filtered.length) {
    return `<div class="orda-empty-state"><h4>${escapeHtml(t('history.emptyTitle'))}</h4><p>${escapeHtml(t('history.emptyDesc'))}</p></div>`;
  }
  return `<div class="orda-table-wrap"><table class="orda-table">
    <thead>
      <tr>
        <th>${escapeHtml(t('history.colCodeDate'))}</th>
        <th>${escapeHtml(t('history.colOperation'))}</th>
        <th>${escapeHtml(t('common.account'))}</th>
        <th>${escapeHtml(t('common.category'))}</th>
        <th style="text-align:right;">${escapeHtml(t('common.sum'))}</th>
        <th style="text-align:right;">${escapeHtml(t('common.status'))}</th>
      </tr>
    </thead>
    <tbody>
      ${filtered
        .map((tx) => {
          const isIn = tx.direction === 'IN';
          return `
            <tr>
              <td>
                <div style="font-weight:600; font-size:13px;">${escapeHtml(tx.txCode)}</div>
                <div style="font-size:12px; color:var(--orda-text-muted);">${escapeHtml(formatDateTime(tx.createdAt))}</div>
              </td>
              <td>
                <div style="font-weight:600;">${escapeHtml(translateDynamic(tx.title))}</div>
                <div style="font-size:12px; color:var(--orda-text-muted);">${escapeHtml(translateDynamic(tx.counterparty))}</div>
              </td>
              <td style="color:var(--orda-text-secondary);">${escapeHtml(tx.accountNumber)}</td>
              <td style="color:var(--orda-text-secondary);">${escapeHtml(translateDynamic(tx.categoryName))}</td>
              <td style="text-align:right; font-weight:700; color:${isIn ? 'var(--orda-success)' : 'var(--orda-text)'}; white-space:nowrap;">
                ${escapeHtml(formatMoney(isIn ? tx.amount : -Number(tx.amount), '₸', isIn))}
              </td>
              <td style="text-align:right;">
                <span class="orda-pill ${tx.status === 'FAILED' ? 'orda-pill--error' : 'orda-pill--success'}">
                  ${escapeHtml(tx.status === 'FAILED' ? t('common.failed') : t('common.completed'))}
                </span>
              </td>
            </tr>
          `;
        })
        .join('')}
    </tbody>
  </table></div>`;
}

function renderPage() {
  document.title = t('history.pageTitle');
  renderShell({
    activeNavId: 'home',
    user: state.user || { fullName: '', initials: '' },
    onLanguageChange: renderPage,
  });

  const root = document.getElementById('history-content-root');
  if (!root) return;

  const filtered = getFiltered();
  const totalIn = filtered
    .filter((tx) => tx.direction === 'IN' && tx.status === 'COMPLETED')
    .reduce((s, tx) => s + Number(tx.amount), 0);
  const totalOut = filtered
    .filter((tx) => tx.direction === 'OUT' && tx.status === 'COMPLETED')
    .reduce((s, tx) => s + Number(tx.amount), 0);

  root.innerHTML = `
    <div class="orda-page-header">
      <div>
        <h1 class="orda-page-title">${escapeHtml(t('history.title'))}</h1>
        <p class="orda-page-subtitle">${escapeHtml(t('history.subtitle'))}</p>
      </div>
      <div class="orda-doc-actions orda-no-print">
        <button type="button" class="orda-btn-secondary" id="hist-export-csv">${escapeHtml(t('history.exportCsv'))}</button>
        <button type="button" class="orda-btn-primary orda-btn-inline-icon" id="hist-export-pdf" style="width:auto;height:42px;padding:0 16px;border-radius:12px;">${pdfIconSvg(15)}<span>${escapeHtml(t('history.exportPdf'))}</span></button>
        <button type="button" class="orda-btn-secondary orda-btn-inline-icon" id="hist-print-direct" style="height:42px;padding:0 16px;border-radius:12px;">${printerIconSvg(15)}<span>${escapeHtml(t('common.printBtn'))}</span></button>
      </div>
    </div>

    <div class="orda-grid-3" style="margin-bottom:20px;">
      <div class="orda-card"><div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(t('history.foundCount'))}</div><div style="font-size:24px; font-weight:700; margin-top:6px;">${filtered.length}</div></div>
      <div class="orda-card"><div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(t('history.inflow'))}</div><div style="font-size:24px; font-weight:700; color:var(--orda-success); margin-top:6px;">+ ${escapeHtml(formatMoney(totalIn))}</div></div>
      <div class="orda-card"><div style="font-size:12.5px; color:var(--orda-text-secondary);">${escapeHtml(t('history.outflow'))}</div><div style="font-size:24px; font-weight:700; margin-top:6px;">− ${escapeHtml(formatMoney(totalOut))}</div></div>
    </div>

    <section class="orda-card">
      <div class="orda-filter-bar">
        <div style="flex:1; min-width:200px;">
          <label class="orda-label">${escapeHtml(t('history.searchLabel'))}</label>
          <input type="text" id="hist-search" class="orda-input" value="${escapeHtml(state.query)}" placeholder="${escapeHtml(t('history.searchPlaceholder'))}" />
        </div>
        <div style="width:170px;">
          <label class="orda-label">${escapeHtml(t('history.typeLabel'))}</label>
          <select id="hist-type" class="orda-select">
            <option value="ALL" ${state.typeFilter === 'ALL' ? 'selected' : ''}>${escapeHtml(t('history.typeAll'))}</option>
            <option value="DEPOSIT" ${state.typeFilter === 'DEPOSIT' ? 'selected' : ''}>${escapeHtml(t('history.typeDeposit'))}</option>
            <option value="TRANSFER" ${state.typeFilter === 'TRANSFER' ? 'selected' : ''}>${escapeHtml(t('history.typeTransfer'))}</option>
            <option value="PAYMENT" ${state.typeFilter === 'PAYMENT' ? 'selected' : ''}>${escapeHtml(t('history.typePayment'))}</option>
            <option value="WITHDRAWAL" ${state.typeFilter === 'WITHDRAWAL' ? 'selected' : ''}>${escapeHtml(t('history.typeWithdrawal'))}</option>
          </select>
        </div>
        <div style="width:180px;">
          <label class="orda-label">${escapeHtml(t('history.accountLabel'))}</label>
          <select id="hist-acc" class="orda-select">
            <option value="ALL">${escapeHtml(t('history.allAccounts'))}</option>
            ${state.accounts.map((a) => `<option value="${escapeHtml(a.accountNumber)}" ${state.accountFilter === a.accountNumber ? 'selected' : ''}>${escapeHtml(a.accountNumber)}</option>`).join('')}
          </select>
        </div>
        <div style="width:130px;">
          <label class="orda-label">${escapeHtml(t('history.minAmount'))}</label>
          <input type="number" id="hist-min" class="orda-input" value="${escapeHtml(state.minAmount)}" placeholder="0" />
        </div>
        <div style="width:130px;">
          <label class="orda-label">${escapeHtml(t('history.maxAmount'))}</label>
          <input type="number" id="hist-max" class="orda-input" value="${escapeHtml(state.maxAmount)}" placeholder="∞" />
        </div>
      </div>

      <div id="hist-table-slot">${renderTableHtml(filtered)}</div>
    </section>
  `;

  document.getElementById('hist-search')?.addEventListener('input', (e) => {
    state.query = e.target.value;
    updateTableOnly();
  });
  document.getElementById('hist-type')?.addEventListener('change', (e) => {
    state.typeFilter = e.target.value;
    renderPage();
  });
  document.getElementById('hist-acc')?.addEventListener('change', (e) => {
    state.accountFilter = e.target.value;
    renderPage();
  });
  document.getElementById('hist-min')?.addEventListener('input', (e) => {
    state.minAmount = e.target.value;
    updateTableOnly();
  });
  document.getElementById('hist-max')?.addEventListener('input', (e) => {
    state.maxAmount = e.target.value;
    updateTableOnly();
  });

  document.getElementById('hist-export-csv')?.addEventListener('click', () => {
    const rows = getFiltered().map((tx) => [
      tx.txCode,
      formatDateTime(tx.createdAt),
      tx.type,
      `"${translateDynamic(tx.title)}"`,
      tx.accountNumber,
      tx.amount,
      tx.status,
    ]);
    const csv = '\uFEFF' + ['Code;Date;Type;Description;Account;Amount;Status', ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'orda_history.csv';
    a.click();
  });

  const buildHistoryDocPayload = () => {
    const rows = getFiltered();
    const sumIn = rows
      .filter((tx) => tx.direction === 'IN' && tx.status === 'COMPLETED')
      .reduce((s, tx) => s + Number(tx.amount), 0);
    const sumOut = rows
      .filter((tx) => tx.direction === 'OUT' && tx.status === 'COMPLETED')
      .reduce((s, tx) => s + Number(tx.amount), 0);

    return {
      title: t('history.title'),
      subtitle: t('history.subtitle'),
      docCode: `HST-${Date.now().toString().slice(-6)}`,
      fileName: 'ORDA_History_Statement',
      metaPairs: [
        [t('cards.reqTitle'), state.user?.fullName || ''],
        [t('history.accountLabel'), state.accountFilter === 'ALL' ? t('history.allAccounts') : state.accountFilter],
        [t('history.typeLabel'), state.typeFilter === 'ALL' ? t('history.typeAll') : state.typeFilter],
        [t('history.foundCount'), String(rows.length)],
      ],
      columns: [
        { label: t('history.colCodeDate') },
        { label: t('history.colOperation') },
        { label: t('common.account') },
        { label: t('common.category') },
        { label: t('common.sum'), align: 'right' },
      ],
      rows: rows.slice(0, 40).map((tx) => {
        const isIn = tx.direction === 'IN';
        return [
          `${tx.txCode} · ${formatDateTime(tx.createdAt)}`,
          tx.counterparty ? `${translateDynamic(tx.title)} (${translateDynamic(tx.counterparty)})` : translateDynamic(tx.title),
          tx.accountNumber,
          translateDynamic(tx.categoryName),
          formatMoney(isIn ? tx.amount : -Number(tx.amount), '₸', isIn),
        ];
      }),
      summaryPairs: [
        [t('history.inflow'), `+ ${formatMoney(sumIn)}`, false],
        [t('history.outflow'), `− ${formatMoney(sumOut)}`, false],
        [t('history.foundCount'), String(rows.length), true],
      ],
    };
  };

  document.getElementById('hist-export-pdf')?.addEventListener('click', () => {
    downloadOrdaPdf(buildHistoryDocPayload());
  });

  document.getElementById('hist-print-direct')?.addEventListener('click', () => {
    printOrdaDocument(buildHistoryDocPayload());
  });
}

function updateTableOnly() {
  const slot = document.getElementById('hist-table-slot');
  if (!slot) return;
  slot.innerHTML = renderTableHtml(getFiltered());
}

init();
