// Мобильный вид ORDA Digital (экран телефона до 767px):
// нижняя панель вкладок, лист «Ещё», блоки главной (баннеры, сервисы, курсы валют).
// На компьютере ничего из этого не видно: всё скрыто стилями в style.css (блок «Мобильное приложение»).
import { getLang } from './i18n.js';
import { escapeHtml } from './utils.js';

export const MOBILE_MAX_WIDTH = 767;

export function isMobileView() {
  return window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`).matches;
}

const TEXT = {
  ru: {
    home: 'Главная', myBank: 'Мой банк', transfer: 'Перевод', qr: 'QR-код', payments: 'Платежи', more: 'Ещё',
    allSections: 'Все разделы', close: 'Закрыть',
    cards: 'Карты', deposits: 'Депозиты', credits: 'Кредиты', invest: 'Инвестиции', education: 'Обучение',
    bonuses: 'Бонусы', history: 'История', support: 'Поддержка', analytics: 'Аналитика', limits: 'Лимиты',
    security: 'Безопасность', settings: 'Настройки', transfers: 'Переводы', notifications: 'Уведомления',
    services: 'Сервисы', allServices: 'Все сервисы', fx: 'Обмен валют', fxOpen: 'Обменять валюту',
    buy: 'покупка', sell: 'продажа',
    promo1Title: 'Обучение в рассрочку 0·0·12', promo1Sub: 'Ноутбуки и курсы без переплат',
    promo2Title: 'Вклады до 16% годовых', promo2Sub: 'Капитализация каждый месяц',
    promo3Title: 'Биржа ORDA Invest', promo3Sub: 'Apple, NVIDIA и Kaspi в одном окне',
    bonusRate: '1 бонус = 1 ₸', analyticsLine: 'Ваши расходы за месяц', openCard: 'Открыть новую карту',
    currentAccounts: 'Текущие счета', openAccount: 'Открыть счёт', openDeposit: 'Открыть депозит',
    openDepositSub: 'Вклады до 16% годовых', openCredit: 'Оформить кредит', openCreditSub: 'Образовательный кредит онлайн',
    debt: 'Остаток долга', perMonth: 'в месяц', rate: 'годовых',
    markAllRead: 'Отметить все прочитанным', clearAll: 'Очистить', emptyNotif: 'Пока нет уведомлений',
    writeAi: 'Написать ассистенту', supportChat: 'Обращение в поддержку', frozen: 'Заморожена',
  },
  kk: {
    home: 'Басты', myBank: 'Менің банкім', transfer: 'Аударым', qr: 'QR-код', payments: 'Төлемдер', more: 'Тағы',
    allSections: 'Барлық бөлімдер', close: 'Жабу',
    cards: 'Карталар', deposits: 'Депозиттер', credits: 'Несиелер', invest: 'Инвестиция', education: 'Оқу',
    bonuses: 'Бонустар', history: 'Тарих', support: 'Қолдау', analytics: 'Аналитика', limits: 'Лимиттер',
    security: 'Қауіпсіздік', settings: 'Баптаулар', transfers: 'Аударымдар', notifications: 'Хабарламалар',
    services: 'Сервистер', allServices: 'Барлық сервистер', fx: 'Валюта айырбастау', fxOpen: 'Айырбастау',
    buy: 'сатып алу', sell: 'сату',
    promo1Title: 'Бөліп төлеу 0·0·12', promo1Sub: 'Ноутбуктер мен курстар артық төлемсіз',
    promo2Title: 'Жылдық 16%-ға дейін салымдар', promo2Sub: 'Ай сайын капитализация',
    promo3Title: 'ORDA Invest биржасы', promo3Sub: 'Apple, NVIDIA және Kaspi бір терезеде',
    bonusRate: '1 бонус = 1 ₸', analyticsLine: 'Айдағы шығындарыңыз', openCard: 'Жаңа карта ашу',
    currentAccounts: 'Ағымдағы шоттар', openAccount: 'Шот ашу', openDeposit: 'Депозит ашу',
    openDepositSub: 'Жылдық 16%-ға дейін салымдар', openCredit: 'Несие рәсімдеу', openCreditSub: 'Онлайн білім беру несиесі',
    debt: 'Қарыз қалдығы', perMonth: 'айына', rate: 'жылдық',
    markAllRead: 'Барлығын оқылды деп белгілеу', clearAll: 'Тазалау', emptyNotif: 'Әзірге хабарлама жоқ',
    writeAi: 'Ассистентке жазу', supportChat: 'Қолдауға жүгіну', frozen: 'Бұғатталған',
  },
  en: {
    home: 'Home', myBank: 'My bank', transfer: 'Transfer', qr: 'QR code', payments: 'Payments', more: 'More',
    allSections: 'All sections', close: 'Close',
    cards: 'Cards', deposits: 'Deposits', credits: 'Loans', invest: 'Invest', education: 'Education',
    bonuses: 'Bonuses', history: 'History', support: 'Support', analytics: 'Analytics', limits: 'Limits',
    security: 'Security', settings: 'Settings', transfers: 'Transfers', notifications: 'Notifications',
    services: 'Services', allServices: 'All services', fx: 'Currency exchange', fxOpen: 'Exchange',
    buy: 'buy', sell: 'sell',
    promo1Title: 'Study in installments 0·0·12', promo1Sub: 'Laptops and courses with no overpay',
    promo2Title: 'Deposits up to 16% a year', promo2Sub: 'Monthly capitalization',
    promo3Title: 'ORDA Invest exchange', promo3Sub: 'Apple, NVIDIA and Kaspi in one place',
    bonusRate: '1 bonus = 1 ₸', analyticsLine: 'Your spending this month', openCard: 'Open a new card',
    currentAccounts: 'Current accounts', openAccount: 'Open an account', openDeposit: 'Open a deposit',
    openDepositSub: 'Deposits up to 16% a year', openCredit: 'Apply for a loan', openCreditSub: 'Online education loan',
    debt: 'Remaining debt', perMonth: 'per month', rate: 'a year',
    markAllRead: 'Mark all as read', clearAll: 'Clear', emptyNotif: 'No notifications yet',
    writeAi: 'Ask the assistant', supportChat: 'Contact support', frozen: 'Frozen',
  },
};

export function mt(key) {
  const dict = TEXT[getLang()] || TEXT.ru;
  return dict[key] ?? TEXT.ru[key] ?? key;
}

// Иконки в одном стиле (контур 1.8px)
const ICON = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/>',
  transfer: '<path d="M7 7h12l-3-3"/><path d="M17 17H5l3 3"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/>',
  piggy: '<path d="M5 11a7 6 0 0 1 13-2h2v4l-2 1v3h-3v-2H9v2H6v-3a6 6 0 0 1-1-3z"/><circle cx="15" cy="10.5" r=".6"/>',
  credit: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  invest: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  education: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/><path d="M12 8c-2-4-6-3-5 0M12 8c2-4 6-3 5 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  support: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>',
  chart: '<path d="M21.2 15.9A9 9 0 1 1 8.1 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
};

export function icon(name, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] || ''}</svg>`;
}

// Какая вкладка нижней панели подсвечена на каждой странице
const TAB_OF_PAGE = {
  home: 'home',
  mybank: 'mybank', cards: 'mybank', savings: 'mybank', credits: 'mybank',
  qr: 'qr',
  payments: 'payments',
};

const ALL_SECTIONS = [
  { key: 'cards', href: '/cards.html', icon: 'card' },
  { key: 'deposits', href: '/savings.html', icon: 'piggy' },
  { key: 'credits', href: '/credits.html', icon: 'credit' },
  { key: 'invest', href: '/invest.html', icon: 'invest' },
  { key: 'transfers', href: '/transfers.html', icon: 'transfer' },
  { key: 'payments', href: '/payments.html', icon: 'receipt' },
  { key: 'history', href: '/history.html', icon: 'clock' },
  { key: 'analytics', href: '/analytics.html', icon: 'chart' },
  { key: 'limits', href: '/limits.html', icon: 'target' },
  { key: 'education', href: '/education.html', icon: 'education' },
  { key: 'bonuses', href: '/bonuses.html', icon: 'gift' },
  { key: 'notifications', href: '/notifications.html', icon: 'bell' },
  { key: 'support', href: '/support.html', icon: 'support' },
  { key: 'security', href: '/security.html', icon: 'shield' },
  { key: 'settings', href: '/settings.html', icon: 'gear' },
];

function renderTabBar(activeTab) {
  const tab = (id, href, iconName, label) => `
    <a href="${href}" class="orda-m-tab ${activeTab === id ? 'is-active' : ''}">
      ${icon(iconName, 23)}
      <span>${escapeHtml(label)}</span>
    </a>`;
  return `
    ${tab('home', '/index.html', 'home', mt('home'))}
    ${tab('mybank', '/mybank.html', 'wallet', mt('myBank'))}
    <a href="/qr.html" class="orda-m-tab orda-m-tab--center ${activeTab === 'qr' ? 'is-active' : ''}" aria-label="${escapeHtml(mt('qr'))}">
      <span class="orda-m-tab-fab">${icon('qr', 26)}</span>
    </a>
    ${tab('payments', '/payments.html', 'receipt', mt('payments'))}
    <button type="button" class="orda-m-tab ${activeTab === 'more' ? 'is-active' : ''}" id="orda-m-more-btn">
      ${icon('grid', 23)}
      <span>${escapeHtml(mt('more'))}</span>
    </button>
  `;
}

function renderMoreSheet() {
  return `
    <div class="orda-m-sheet-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(mt('allSections'))}">
      <div class="orda-m-sheet-grip"></div>
      <div class="orda-m-sheet-head">
        <strong>${escapeHtml(mt('allSections'))}</strong>
        <button type="button" class="orda-m-sheet-close" id="orda-m-sheet-close">${escapeHtml(mt('close'))}</button>
      </div>
      <div class="orda-m-services orda-m-services--sheet">
        ${ALL_SECTIONS.map((s) => `
          <a href="${s.href}" class="orda-m-service">
            <span class="orda-m-service-icon">${icon(s.icon, 24)}</span>
            <span class="orda-m-service-label">${escapeHtml(mt(s.key))}</span>
          </a>`).join('')}
      </div>
    </div>
  `;
}

function openSheet(open) {
  const sheet = document.getElementById('orda-m-sheet');
  if (!sheet) return;
  sheet.classList.toggle('is-open', open);
  document.body.classList.toggle('orda-m-sheet-open', open);
}

/**
 * Вызывается из renderShell на каждой странице. Повторный вызов только обновляет подписи и активную вкладку.
 */
export function mountMobileApp({ activeNavId, mode = 'bank' }) {
  if (mode === 'admin') return;
  document.body.classList.add('orda-m-ready');
  // Вкладку выбираем по адресу страницы: «История», «Аналитика» и «Безопасность» передают activeNavId 'home',
  // но на телефоне они открываются из «Ещё», поэтому подсвечивать «Главную» для них неправильно.
  const pageName = (window.location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  const activeTab = TAB_OF_PAGE[pageName === 'index' ? 'home' : pageName] || 'more';

  let bar = document.getElementById('orda-m-tabbar');
  if (!bar) {
    bar = document.createElement('nav');
    bar.id = 'orda-m-tabbar';
    bar.className = 'orda-m-tabbar';
    bar.setAttribute('aria-label', 'Mobile navigation');
    document.body.appendChild(bar);
  }
  bar.innerHTML = renderTabBar(activeTab);

  let sheet = document.getElementById('orda-m-sheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = 'orda-m-sheet';
    sheet.className = 'orda-m-sheet';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet || e.target.closest('#orda-m-sheet-close')) openSheet(false);
    });
  }
  sheet.innerHTML = renderMoreSheet();

  document.getElementById('orda-m-more-btn')?.addEventListener('click', () => openSheet(true));

  if (!window.__ordaMobileBellHooked) {
    window.__ordaMobileBellHooked = true;
    // На телефоне колокольчик открывает отдельный экран уведомлений вместо выпадающего окна.
    document.addEventListener(
      'click',
      (e) => {
        if (!isMobileView()) return;
        const bell = e.target.closest('#orda-notif-btn');
        if (!bell) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = '/notifications.html';
      },
      true
    );
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') openSheet(false);
    });

    // На телефоне таблицы показываются карточками: каждой ячейке подписываем название её столбца,
    // CSS выводит его слева («Дата», «Сумма»…). Таблицы перерисовываются, поэтому следим за страницей.
    let queued = false;
    const relabel = () => {
      queued = false;
      labelTableCells(document);
    };
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(relabel);
    }).observe(document.body, { childList: true, subtree: true });
    labelTableCells(document);
  }
}

function labelTableCells(root) {
  root.querySelectorAll('table.orda-table').forEach((table) => {
    const heads = [...(table.tHead?.rows[0]?.cells || [])].map((c) => c.textContent.trim());
    if (!heads.length) return;
    table.querySelectorAll('tbody tr').forEach((tr) => {
      [...tr.cells].forEach((td, i) => {
        const label = td.colSpan > 1 ? '' : heads[i] || '';
        if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
      });
    });
  });
}

const HOME_SERVICES = [
  { key: 'cards', href: '/cards.html', icon: 'card' },
  { key: 'deposits', href: '/savings.html', icon: 'piggy' },
  { key: 'credits', href: '/credits.html', icon: 'credit' },
  { key: 'invest', href: '/invest.html', icon: 'invest' },
  { key: 'education', href: '/education.html', icon: 'education' },
  { key: 'bonuses', href: '/bonuses.html', icon: 'gift' },
  { key: 'history', href: '/history.html', icon: 'clock' },
  { key: 'transfers', href: '/transfers.html', icon: 'transfer' },
];

function fmtRate(n) {
  return Number(n || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Блоки главной для телефона: баннеры, сетка сервисов, обмен валют. rates — из getPublicMarketState(). */
export function renderMobileHomeExtras(rates) {
  const fxRow = (code, flag, mid) => {
    if (!mid) return '';
    const buy = mid * 0.994;
    const sell = mid * 1.006;
    return `
      <a href="/invest.html" class="orda-m-fx-item">
        <span class="orda-m-fx-flag">${flag}</span>
        <span>
          <strong class="tabular">${fmtRate(buy)} – ${fmtRate(sell)}</strong>
          <small>${code} · ${escapeHtml(mt('buy'))} / ${escapeHtml(mt('sell'))}</small>
        </span>
      </a>`;
  };
  return `
    <div class="orda-m-home">
      <div class="orda-m-promos">
        <a href="/bonuses.html" class="orda-m-promo orda-m-promo--gold">
          <strong>${escapeHtml(mt('promo1Title'))}</strong><span>${escapeHtml(mt('promo1Sub'))}</span>
        </a>
        <a href="/savings.html" class="orda-m-promo orda-m-promo--navy">
          <strong>${escapeHtml(mt('promo2Title'))}</strong><span>${escapeHtml(mt('promo2Sub'))}</span>
        </a>
        <a href="/invest.html" class="orda-m-promo orda-m-promo--blue">
          <strong>${escapeHtml(mt('promo3Title'))}</strong><span>${escapeHtml(mt('promo3Sub'))}</span>
        </a>
      </div>

      <section class="orda-m-block">
        <div class="orda-m-services">
          ${HOME_SERVICES.map((s) => `
            <a href="${s.href}" class="orda-m-service">
              <span class="orda-m-service-icon">${icon(s.icon, 26)}</span>
              <span class="orda-m-service-label">${escapeHtml(mt(s.key))}</span>
            </a>`).join('')}
        </div>
      </section>

      ${
        rates && (rates.USD_KZT || rates.EUR_KZT)
          ? `
      <section class="orda-m-block">
        <div class="orda-m-block-head">
          <strong>${escapeHtml(mt('fx'))}</strong>
          <a href="/invest.html">${escapeHtml(mt('fxOpen'))} ${icon('chevron', 14)}</a>
        </div>
        <div class="orda-m-fx">
          ${fxRow('USD', '🇺🇸', rates.USD_KZT)}
          ${fxRow('EUR', '🇪🇺', rates.EUR_KZT)}
        </div>
      </section>`
          : ''
      }
    </div>
  `;
}
