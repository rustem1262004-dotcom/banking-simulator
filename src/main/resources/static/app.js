// ===== Словарь: казахский (kk), русский (ru), английский (en) =====
const T = {
  en: { signin:'Sign in', register:'Register', email:'Email', password:'Password', fullName:'Full name', logout:'Log out',
    accounts:'Accounts', transfer:'Transfer', history:'History', newAccount:'New account', accName:'Account name',
    currency:'Currency', initial:'Initial deposit', create:'Create', deposit:'Deposit', withdraw:'Withdraw', amount:'Amount',
    desc:'Description', from:'From account', to:'To my account', toId:'Or destination account ID', send:'Send',
    date:'Date', type:'Type', status:'Status', all:'All', month:'Month', account:'Account', print:'Print / PDF',
    csv:'Download CSV', income:'Income', expense:'Expenses', empty:'No data yet', ok:'Done', hello:'Hello',
    DEPOSIT:'Deposit', WITHDRAWAL:'Withdrawal', TRANSFER:'Transfer', COMPLETED:'Completed', FAILED:'Failed',
    e_funds:'Insufficient funds', e_login:'Invalid email or password', e_taken:'This email is already registered',
    e_owner:'This account does not belong to you', sub:'Educational banking simulator', myAccounts:'My accounts', total:'Total balance', cancel:'Cancel', confirm:'Confirm', fromCol:'From', toCol:'To', search:'Search', dFrom:'Date from', dTo:'Date to', min:'Min amount', max:'Max amount', confirmPw:'Confirm password', e_match:'Passwords do not match', CUSTOMER:'Customer', ADMIN:'Admin', statement:'Statement', period:'Period', thisMonth:'This month', lastMonth:'Last month', last3:'Last 3 months', opening:'Opening balance', closing:'Closing balance', reports:'Reports', profile:'Profile', net:'Net balance', incVsExp:'Income vs expenses', close:'Close', details:'Transaction details', idLong:'Transaction ID', role:'Role' },
  ru: { signin:'Войти', register:'Регистрация', email:'Эл. почта', password:'Пароль', fullName:'Полное имя', logout:'Выйти',
    accounts:'Счета', transfer:'Перевод', history:'История', newAccount:'Новый счёт', accName:'Название счёта',
    currency:'Валюта', initial:'Начальный взнос', create:'Создать', deposit:'Пополнить', withdraw:'Снять', amount:'Сумма',
    desc:'Описание', from:'Со счёта', to:'На мой счёт', toId:'Или ID счёта получателя', send:'Отправить',
    date:'Дата', type:'Тип', status:'Статус', all:'Все', month:'Месяц', account:'Счёт', print:'Печать / PDF',
    csv:'Скачать CSV', income:'Приход', expense:'Расход', empty:'Пока нет данных', ok:'Готово', hello:'Здравствуйте',
    DEPOSIT:'Пополнение', WITHDRAWAL:'Снятие', TRANSFER:'Перевод', COMPLETED:'Выполнено', FAILED:'Ошибка',
    e_funds:'Недостаточно средств', e_login:'Неверная почта или пароль', e_taken:'Эта почта уже зарегистрирована',
    e_owner:'Этот счёт вам не принадлежит', sub:'Учебный банковский симулятор', myAccounts:'Мои счета', total:'Общий баланс', cancel:'Отмена', confirm:'Подтвердить', fromCol:'Откуда', toCol:'Куда', search:'Найти', dFrom:'Дата с', dTo:'Дата по', min:'Сумма от', max:'Сумма до', confirmPw:'Повторите пароль', e_match:'Пароли не совпадают', CUSTOMER:'Клиент', ADMIN:'Админ', statement:'Выписка', period:'Период', thisMonth:'Этот месяц', lastMonth:'Прошлый месяц', last3:'3 месяца', opening:'Остаток на начало', closing:'Остаток на конец', reports:'Отчёты', profile:'Профиль', net:'Итого', incVsExp:'Доходы и расходы', close:'Закрыть', details:'Детали операции', idLong:'ID операции', role:'Роль' },
  kk: { signin:'Кіру', register:'Тіркелу', email:'Электрондық пошта', password:'Құпия сөз', fullName:'Толық аты-жөні', logout:'Шығу',
    accounts:'Шоттар', transfer:'Аударым', history:'Тарих', newAccount:'Жаңа шот', accName:'Шот атауы',
    currency:'Валюта', initial:'Бастапқы сома', create:'Құру', deposit:'Толықтыру', withdraw:'Ақша алу', amount:'Сома',
    desc:'Сипаттама', from:'Қай шоттан', to:'Өз шотыма', toId:'Немесе алушы шотының ID-і', send:'Жіберу',
    date:'Күні', type:'Түрі', status:'Күйі', all:'Барлығы', month:'Ай', account:'Шот', print:'Басып шығару / PDF',
    csv:'CSV жүктеп алу', income:'Кіріс', expense:'Шығыс', empty:'Әзірге деректер жоқ', ok:'Орындалды', hello:'Сәлеметсіз бе',
    DEPOSIT:'Толықтыру', WITHDRAWAL:'Ақша алу', TRANSFER:'Аударым', COMPLETED:'Орындалды', FAILED:'Қате',
    e_funds:'Шотта қаражат жеткіліксіз', e_login:'Пошта немесе құпия сөз қате', e_taken:'Бұл пошта тіркелген',
    e_owner:'Бұл шот сізге тиесілі емес', sub:'Оқу банк симуляторы', myAccounts:'Менің шоттарым', total:'Жалпы қалдық', cancel:'Бас тарту', confirm:'Растау', fromCol:'Қайдан', toCol:'Қайда', search:'Іздеу', dFrom:'Күні бастап', dTo:'Күніне дейін', min:'Сома бастап', max:'Сома дейін', confirmPw:'Құпия сөзді қайталаңыз', e_match:'Құпия сөздер сәйкес емес', CUSTOMER:'Клиент', ADMIN:'Әкімші', statement:'Үзінді көшірме', period:'Кезең', thisMonth:'Осы ай', lastMonth:'Өткен ай', last3:'3 ай', opening:'Басындағы қалдық', closing:'Соңындағы қалдық', reports:'Есептер', profile:'Профиль', net:'Нәтиже', incVsExp:'Кіріс пен шығыс', close:'Жабу', details:'Операция мәліметтері', idLong:'Операция ID-і', role:'Рөлі' }
};
// Сообщения сервера (на английском) -> ключи словаря
const ERR = { 'Insufficient funds':'e_funds', 'Invalid email or password':'e_login',
  'This email is already registered':'e_taken', 'This account does not belong to you':'e_owner', 'Passwords do not match':'e_match' };
const LOC = { en:'en-GB', ru:'ru-RU', kk:'kk-KZ' };

// ===== Помощники =====
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let lang = localStorage.getItem('lang') || 'ru', user = null, accs = [], txs = [];
const t = k => (T[lang] && T[lang][k]) || T.en[k] || k;
const money = n => Number(n).toLocaleString(LOC[lang], { minimumFractionDigits:2, maximumFractionDigits:2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function note(text, bad) {
  const d = document.querySelector('dialog[open]'), m = d ? d.querySelector('.dmsg') : $('#msg'); m.textContent = text; m.className = 'note ' + (bad ? 'bad' : 'good'); m.hidden = !text;
  clearTimeout(note.timer); note.timer = setTimeout(() => m.hidden = true, 4000);
}
const fail = e => note(ERR[e.message] ? t(ERR[e.message]) : e.message, true);

// Один запрос к серверу. Сессия идёт в cookie автоматически.
async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers:{ 'Content-Type':'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && url !== '/api/auth/login') showAuth();
    throw new Error((d && d.error) || 'Error ' + r.status);
  }
  return d;
}

// ===== Переключение экранов и языка =====
function show(v) {
  $$('.view').forEach(e => e.hidden = e.id !== v);
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v || (v === 'statement' && b.dataset.v === 'history')));
}
function showAuth() { user = null; $('#nav').hidden = true; $('#logout').hidden = true; $('#who').hidden = true; show('auth'); }
function applyLang() {
  document.documentElement.lang = lang;
  $$('[data-i]').forEach(e => e.textContent = t(e.dataset.i));
  $('#lang').value = lang;
  if (user) { $('#role').textContent = t(user.role); renderAccounts(); fillSelects(); refreshViews(); }
}
async function enter(u) {
  user = u; lang = u.language || lang; localStorage.setItem('lang', lang);
  $('#nav').hidden = false; $('#logout').hidden = false; $('#who').hidden = false; $('#uname').textContent = u.fullName;
  await loadAccounts(); applyLang(); show('accounts');
}

// ===== Счета =====
async function loadAccounts() { accs = await api('/api/accounts'); renderAccounts(); fillSelects(); }
function renderAccounts() {
  const tot = {}; accs.forEach(a => tot[a.currency] = (tot[a.currency] || 0) + Number(a.balance));
  $('#total').textContent = Object.entries(tot).map(([c, v]) => money(v) + ' ' + c).join(' · ') || money(0);
  $('#accList').innerHTML = accs.length ? accs.map(a => `
    <div class="card acc">
      <div class="muted">${esc(a.name)} · ID ${a.id}</div>
      <div class="big">${money(a.balance)} ${esc(a.currency)}</div>
      <div class="muted small">${esc(a.number)}</div>
      <div class="acts">
        <button data-act="deposit" data-id="${a.id}">${t('deposit')}</button>
        <button data-act="withdraw" data-id="${a.id}" class="alt">${t('withdraw')}</button>
        <button data-act="transfer" data-id="${a.id}" class="alt">${t('transfer')}</button>
      </div>
    </div>`).join('') : `<p class="muted">${t('empty')}</p>`;
}
function fillSelects() {
  for (const id of ['#trFrom', '#trTo', '#hAcc', '#sAcc', '#rAcc', '#opAcc']) {
    const el = $(id), old = el.value;
    el.innerHTML = accs.map(a => `<option value="${a.id}">${esc(a.name)} (${money(a.balance)} ${esc(a.currency)})</option>`).join('');
    if (old) el.value = old;
  }
}

// ===== История, выписка, отчёты, профиль =====
// Знак операции относительно выбранного счёта: +1 приход, -1 расход
function sign(x, id) { return x.type === 'DEPOSIT' ? 1 : x.type === 'WITHDRAWAL' ? -1 : (x.fromAccountId == id ? -1 : 1); }
const day = x => String(x.createdAt).slice(0, 10);
const fmtDate = d => new Date(d).toLocaleString(LOC[lang]);
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const empty = n => `<tr><td colspan="${n}" class="muted">${t('empty')}</td></tr>`;
function rowHtml(x, id) {
  const s = sign(x, id);
  return `<tr data-k="${x.id}"><td class="muted">${esc(String(x.uuid || x.id).slice(0, 8))}</td><td>${fmtDate(x.createdAt)}</td>
    <td>${t(x.type)}</td><td>${x.fromAccountId ?? '—'}</td><td>${x.toAccountId ?? '—'}</td>
    <td class="num ${s > 0 ? 'in' : 'out'}">${s > 0 ? '+' : '−'}${money(x.amount)}</td><td>${t(x.status)}</td></tr>`;
}
async function loadTx() {
  const id = $('#hAcc').value;
  txs = id ? await api('/api/transactions?accountId=' + id) : [];
  refreshViews();
}
function refreshViews() { renderTx(); renderStatement(); renderReport(); renderProfile(); }

function filtered() {   // фильтры на экране «История»
  const ty = $('#fType').value, d1 = $('#fFrom').value, d2 = $('#fTo').value, lo = $('#fMin').value, hi = $('#fMax').value;
  return txs.filter(x => (!ty || x.type === ty) && (!d1 || day(x) >= d1) && (!d2 || day(x) <= d2)
    && (lo === '' || Number(x.amount) >= +lo) && (hi === '' || Number(x.amount) <= +hi));
}
function renderTx() {
  const id = $('#hAcc').value; let inc = 0, out = 0;
  const rows = filtered();
  rows.forEach(x => { if (x.status === 'COMPLETED') sign(x, id) > 0 ? inc += Number(x.amount) : out += Number(x.amount); });
  $('#txBody').innerHTML = rows.map(x => rowHtml(x, id)).join('') || empty(7);
  $('#sumIn').textContent = money(inc); $('#sumOut').textContent = money(out);
}

function period() {     // границы периода выписки
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), v = $('#sPer').value, far = '9999-12-31';
  if (v === 'm1') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
  if (v === 'm3') return [ymd(new Date(y, m - 2, 1)), far];
  if (v === 'all') return ['0000-01-01', far];
  return [ymd(new Date(y, m, 1)), far];
}
const stRows = () => { const [a, b] = period(); return txs.filter(x => day(x) >= a && day(x) <= b); };
function renderStatement() {
  const id = $('#sAcc').value, [a, b] = period(), acc = accs.find(x => x.id == id), cur = acc ? ' ' + acc.currency : '';
  let inc = 0, out = 0, after = 0;
  txs.forEach(x => {
    if (x.status !== 'COMPLETED') return;
    const s = sign(x, id), v = Number(x.amount);
    if (day(x) > b) after += s * v; else if (day(x) >= a) s > 0 ? inc += v : out += v;
  });
  const close = (acc ? Number(acc.balance) : 0) - after;   // остаток на конец периода
  $('#sOpen').textContent = money(close - inc + out) + cur; $('#sInc').textContent = money(inc);
  $('#sExp').textContent = money(out); $('#sClose').textContent = money(close) + cur;
  $('#sBody').innerHTML = stRows().map(x => rowHtml(x, id)).join('') || empty(7);
}
function downloadCsv() {
  const id = $('#sAcc').value, q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['ID','Date','Type','From','To','Amount','Status'],
    ...stRows().map(x => [x.uuid, x.createdAt, x.type, x.fromAccountId, x.toAccountId, (sign(x, id) * Number(x.amount)).toFixed(2), x.status])];
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type:'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'statement.csv'; a.click();
  URL.revokeObjectURL(a.href);
}

function renderReport() {   // доходы и расходы по месяцам (без категорий, их пока нет на сервере)
  const id = $('#rAcc').value, mo = $('#rMonth').value; if (!mo) return;
  const sum = m => { let i = 0, o = 0;
    txs.forEach(x => { if (x.status === 'COMPLETED' && String(x.createdAt).startsWith(m)) sign(x, id) > 0 ? i += Number(x.amount) : o += Number(x.amount); });
    return [i, o]; };
  const [i, o] = sum(mo), [y, m] = mo.split('-').map(Number), data = [];
  $('#rInc').textContent = money(i); $('#rExp').textContent = money(o); $('#rNet').textContent = money(i - o);
  for (let k = 5; k >= 0; k--) { const d = new Date(y, m - 1 - k, 1); data.push([ymd(d).slice(0, 7), ...sum(ymd(d).slice(0, 7))]); }
  const max = Math.max(1, ...data.flatMap(r => [r[1], r[2]]));
  $('#bars').innerHTML = data.map(([k, a, b]) => `<div class="bg"><div class="pair"><i class="bi" style="height:${a / max * 100}%"></i><i class="bo" style="height:${b / max * 100}%"></i></div><small class="muted">${k.slice(2)}</small></div>`).join('');
}
function renderProfile() {
  if (!user) return;
  $('#profBox').innerHTML = `<div class="big">${esc(user.fullName)}</div><p class="muted">${esc(user.email)}</p><p>${t('role')}: <span class="badge">${t(user.role)}</span></p>`;
}
// Клик по строке операции открывает окно с деталями
document.addEventListener('click', e => {
  const tr = e.target.closest('.rows tr[data-k]'); if (!tr) return;
  const x = txs.find(v => v.id == tr.dataset.k); if (!x) return;
  const s = sign(x, $('#hAcc').value);
  $('#txBox').innerHTML = `<h3>${t('details')}</h3><div class="big ${s > 0 ? 'in' : 'out'}">${s > 0 ? '+' : '−'}${money(x.amount)}</div><p>${t(x.status)}</p><dl>` +
    [['idLong', x.uuid], ['type', t(x.type)], ['date', fmtDate(x.createdAt)], ['fromCol', x.fromAccountId ?? '—'], ['toCol', x.toAccountId ?? '—'], ['desc', x.description || '—']]
      .map(([k, v]) => `<dt>${t(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>';
  $('#txDlg').showModal();
});

// ===== События =====
const on = (sel, fn) => $(sel).addEventListener('submit', async e => {
  e.preventDefault();
  try { await fn(e); } catch (x) { fail(x); }
});
async function go(v) {
  show(v);
  try { await loadAccounts(); if (['history', 'statement', 'reports'].includes(v)) await loadTx(); } catch (x) { fail(x); }
}

$('#lang').onchange = e => { lang = e.target.value; localStorage.setItem('lang', lang); applyLang(); };
$$('.tabs button').forEach(b => b.onclick = () => {
  $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $('#loginForm').hidden = b.dataset.t !== 'login'; $('#regForm').hidden = b.dataset.t !== 'reg';
});
$$('#nav button').forEach(b => b.onclick = () => go(b.dataset.v));
$$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('#logout').onclick = async () => { try { await api('/api/auth/logout', 'POST'); } catch {} showAuth(); };
for (const id of ['#hAcc', '#sAcc', '#rAcc'])       // выбранный счёт общий для истории, выписки и отчёта
  $(id).onchange = e => { ['#hAcc', '#sAcc', '#rAcc'].forEach(j => $(j).value = e.target.value); loadTx(); };
$('#sPer').onchange = renderStatement; $('#rMonth').onchange = renderReport;
$('#toStatement').onclick = () => go('statement');
$('#printBtn').onclick = () => window.print(); $('#csvBtn').onclick = downloadCsv;
$('#rMonth').value = ymd(new Date()).slice(0, 7);
$('#newBtn').onclick = () => $('#accDlg').showModal();
$('#accList').onclick = e => {          // кнопки на карточке счёта
  const b = e.target.closest('button[data-act]'); if (!b) return;
  if (b.dataset.act === 'transfer') { $('#trFrom').value = b.dataset.id; go('transfer'); return; }
  $('#opType').value = b.dataset.act; $('#opAcc').value = b.dataset.id; $('#opDlg').showModal();
};

on('#loginForm', async e => enter(await api('/api/auth/login', 'POST', Object.fromEntries(new FormData(e.target)))));
on('#regForm', async e => {
  const d = Object.fromEntries(new FormData(e.target));
  if (d.password !== d.confirm) throw new Error('Passwords do not match');
  await api('/api/auth/register', 'POST', { fullName: d.fullName, email: d.email, password: d.password, language: lang });
  await enter(await api('/api/auth/login', 'POST', { email: d.email, password: d.password }));
});
on('#accForm', async e => {
  const d = Object.fromEntries(new FormData(e.target));
  await api('/api/accounts', 'POST', { name: d.name, currency: d.currency, initialDeposit: Number(d.initialDeposit) || 0 });
  e.target.reset(); $('#accDlg').close(); note(t('ok')); await loadAccounts();
});
on('#opForm', async e => {              // пополнение или снятие
  await api('/api/transactions/' + $('#opType').value, 'POST',
    { accountId: +$('#opAcc').value, amount: +$('#opAmt').value, description: $('#opDesc').value });
  e.target.reset(); $('#opDlg').close(); note(t('ok')); await loadAccounts();
});
on('#trForm', async e => {
  const to = $('#trToId').value || $('#trTo').value;
  await api('/api/transactions/transfer', 'POST', { fromAccountId: +$('#trFrom').value, toAccountId: +to,
    amount: +$('#trAmount').value, description: $('#trDesc').value });
  e.target.reset(); note(t('ok')); await loadAccounts();
});
on('#fForm', async () => renderTx());

// ===== Старт: если сессия ещё жива, сразу заходим =====
applyLang();
api('/api/auth/me').then(enter).catch(showAuth);
