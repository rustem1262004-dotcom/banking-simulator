// Сканер QR-кода (центральная кнопка нижнего меню).
// Открывается сразу с камерой на весь экран, по центру — квадрат-рамка, как в банковских приложениях.
// Кадры из камеры каждые ~150 мс проверяются библиотекой jsQR. Читается любой QR-код:
// ссылка, счёт/IBAN, карта, телефон, Wi-Fi или просто текст — снизу появляется карточка с действием.
// Камера в браузере работает только по https (см. config/HttpPortConfig.java и application-local.properties).
import { getCurrentUser } from './api.js';
import { getLang } from './i18n.js';
import { escapeHtml } from './utils.js';
import { renderShell } from './layout.js';

const TEXT = {
  ru: {
    title: 'Сканирование QR', hint: 'Наведите камеру на QR-код', close: 'Закрыть',
    found: 'QR-код найден', again: 'Сканировать ещё', copy: 'Скопировать', copied: 'Скопировано',
    kLink: 'Ссылка', kAccount: 'Счёт / IBAN', kCard: 'Номер карты', kPhone: 'Номер телефона', kWifi: 'Сеть Wi-Fi', kText: 'Текст',
    openLink: 'Открыть ссылку', transfer: 'Перевести', wifiPass: 'Пароль', copyPass: 'Скопировать пароль', open: 'Открыть',
    starting: 'Включаем камеру…',
    denied: 'Нет доступа к камере. Разрешите доступ: Настройки → Safari → Камера → «Разрешить».',
    noCamera: 'Камера на этом устройстве недоступна.',
    insecure: 'Камера работает только по защищённому адресу. Откройте приложение по адресу:',
    retry: 'Включить камеру',
  },
  kk: {
    title: 'QR сканерлеу', hint: 'Камераны QR-кодқа бағыттаңыз', close: 'Жабу',
    found: 'QR-код табылды', again: 'Қайта сканерлеу', copy: 'Көшіру', copied: 'Көшірілді',
    kLink: 'Сілтеме', kAccount: 'Шот / IBAN', kCard: 'Карта нөмірі', kPhone: 'Телефон нөмірі', kWifi: 'Wi-Fi желісі', kText: 'Мәтін',
    openLink: 'Сілтемені ашу', transfer: 'Аудару', wifiPass: 'Құпиясөз', copyPass: 'Құпиясөзді көшіру', open: 'Ашу',
    starting: 'Камера қосылуда…',
    denied: 'Камераға рұқсат жоқ. Баптаулар → Safari → Камера → «Рұқсат ету».',
    noCamera: 'Бұл құрылғыда камера қолжетімсіз.',
    insecure: 'Камера тек қорғалған мекенжай арқылы жұмыс істейді. Қосымшаны мына мекенжаймен ашыңыз:',
    retry: 'Камераны қосу',
  },
  en: {
    title: 'Scan QR', hint: 'Point the camera at a QR code', close: 'Close',
    found: 'QR code found', again: 'Scan again', copy: 'Copy', copied: 'Copied',
    kLink: 'Link', kAccount: 'Account / IBAN', kCard: 'Card number', kPhone: 'Phone number', kWifi: 'Wi-Fi network', kText: 'Text',
    openLink: 'Open link', transfer: 'Transfer', wifiPass: 'Password', copyPass: 'Copy password', open: 'Open',
    starting: 'Starting the camera…',
    denied: 'No camera access. Allow it: Settings → Safari → Camera → “Allow”.',
    noCamera: 'The camera is not available on this device.',
    insecure: 'The camera works only on a secure address. Open the app at:',
    retry: 'Turn on camera',
  },
};
const tx = (key) => (TEXT[getLang()] || TEXT.ru)[key] ?? TEXT.ru[key];

const SECURE_PORT = 8443;
let stream = null;
let timer = null;
let done = false;

// Что лежит в QR-коде и какое действие предложить
function parseQr(text) {
  const raw = String(text || '').trim();
  const transfer = (method, to) => ({ label: tx('transfer'), href: `/transfers.html?method=${method}&to=${encodeURIComponent(to)}` });

  // Wi-Fi: WIFI:T:WPA;S:Имя сети;P:пароль;;
  if (/^WIFI:/i.test(raw)) {
    const field = (k) => (raw.match(new RegExp('[:;]' + k + ':((?:\\\\.|[^;])*)', 'i')) || [])[1]?.replace(/\\(.)/g, '$1') || '';
    return { kind: 'kWifi', value: field('S'), extra: field('P'), copy: field('P'), copyLabel: tx('copyPass') };
  }
  // tel:+7701… → перевод по телефону
  const telRaw = raw.replace(/^tel:/i, '');
  const phoneDigits = telRaw.replace(/[\s()-]/g, '');
  if (/^(\+7|8|7)7\d{9}$/.test(phoneDigits)) {
    const phone = '+7' + phoneDigits.slice(-10);
    return { kind: 'kPhone', value: phone, copy: phone, action: transfer('phone', phone) };
  }
  // Ссылка
  let url = null;
  try {
    url = new URL(raw);
  } catch {
    /* не ссылка */
  }
  if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
    if (url.origin === window.location.origin) {
      return { kind: 'kLink', value: raw, copy: raw, action: { label: tx('open'), href: url.pathname + url.search } };
    }
    return { kind: 'kLink', value: raw, copy: raw, action: { label: tx('openLink'), href: url.href, external: true } };
  }
  const compact = raw.toUpperCase().replace(/\s/g, '');
  if (/^ACC\d{6,}$/.test(compact)) return { kind: 'kAccount', value: compact, copy: compact, action: transfer('account', compact) };
  if (/^KZ\d{2}[A-Z0-9]{16}$/.test(compact)) return { kind: 'kAccount', value: compact, copy: compact, action: transfer('iban', compact) };
  const digits = raw.replace(/[\s-]/g, '');
  if (/^\d{16}$/.test(digits)) {
    return { kind: 'kCard', value: digits.replace(/(\d{4})(?=\d)/g, '$1 '), copy: digits, action: transfer('card', digits) };
  }
  return { kind: 'kText', value: raw, copy: raw };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

// Карточка результата внизу экрана
function showResult(info) {
  const action = info.action
    ? info.action.external
      ? `<a class="orda-btn-primary" href="${escapeHtml(info.action.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(info.action.label)}</a>`
      : `<a class="orda-btn-primary" href="${escapeHtml(info.action.href)}">${escapeHtml(info.action.label)}</a>`
    : '';
  showMessage(`
    <span class="orda-scan-kind">${escapeHtml(tx(info.kind))}</span>
    <strong class="orda-scan-value">${escapeHtml(info.value || '—')}</strong>
    ${info.extra ? `<span class="orda-scan-extra">${escapeHtml(tx('wifiPass'))}: ${escapeHtml(info.extra)}</span>` : ''}
    ${action}
    <div class="orda-scan-row">
      ${info.copy ? `<button type="button" class="orda-btn-secondary" id="scan-copy">${escapeHtml(info.copyLabel || tx('copy'))}</button>` : ''}
      <button type="button" class="orda-btn-secondary" id="scan-again">${escapeHtml(tx('again'))}</button>
    </div>`);
  document.getElementById('scan-copy')?.addEventListener('click', async (e) => {
    await copyText(info.copy);
    e.currentTarget.textContent = tx('copied');
  });
  document.getElementById('scan-again')?.addEventListener('click', () => {
    document.getElementById('scan-frame')?.classList.remove('is-found');
    startCamera();
  });
}

function mountScanner() {
  let el = document.getElementById('orda-scan');
  if (!el) {
    el = document.createElement('div');
    el.id = 'orda-scan';
    el.className = 'orda-scan';
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <video class="orda-scan-video" id="scan-video" playsinline muted autoplay></video>
    <div class="orda-scan-top">
      <button type="button" class="orda-scan-close" id="scan-close" aria-label="${escapeHtml(tx('close'))}">✕</button>
      <strong>${escapeHtml(tx('title'))}</strong>
      <span></span>
    </div>
    <div class="orda-scan-frame" id="scan-frame">
      <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>
      <span class="orda-scan-line"></span>
    </div>
    <p class="orda-scan-hint" id="scan-hint">${escapeHtml(tx('starting'))}</p>
    <div class="orda-scan-msg" id="scan-msg" hidden></div>`;
  document.body.classList.add('orda-scan-open');
  document.getElementById('scan-close').addEventListener('click', closeScanner);
}

function setHint(text) {
  const h = document.getElementById('scan-hint');
  if (h) h.textContent = text;
}

function showMessage(html) {
  const m = document.getElementById('scan-msg');
  if (!m) return;
  m.innerHTML = html;
  m.hidden = false;
}

function stopCamera() {
  clearInterval(timer);
  timer = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
}

function closeScanner() {
  stopCamera();
  if (document.referrer && new URL(document.referrer).origin === window.location.origin && history.length > 1) {
    history.back();
  } else {
    window.location.href = '/index.html';
  }
}

async function startCamera() {
  done = false;
  const scanEl = document.getElementById("orda-scan");
  if (scanEl) scanEl.style.background = "";
  const videoEl = document.getElementById("scan-video");
  if (videoEl) videoEl.style.visibility = "";
  document.getElementById('scan-msg')?.setAttribute('hidden', '');

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    const secureUrl = `https://${window.location.hostname}:${SECURE_PORT}${window.location.pathname}`;
    setHint('');
    showMessage(
      window.isSecureContext
        ? escapeHtml(tx('noCamera'))
        : `${escapeHtml(tx('insecure'))}<a href="${escapeHtml(secureUrl)}">${escapeHtml(secureUrl)}</a>`
    );
    return;
  }

  setHint(tx('starting'));
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (err) {
    setHint('');
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    showMessage(
      `${escapeHtml(tx(denied ? 'denied' : 'noCamera'))}<button type="button" class="orda-btn-primary" id="scan-retry">${escapeHtml(tx('retry'))}</button>`
    );
    document.getElementById('scan-retry')?.addEventListener('click', startCamera);
    return;
  }

  const video = document.getElementById('scan-video');
  video.srcObject = stream;
  await video.play().catch(() => {});
  setHint(tx('hint'));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  timer = setInterval(() => scanFrame(video, canvas, ctx), 150);
}

// Берём из кадра центральный квадрат (там, где рамка) и ищем в нём QR-код
function scanFrame(video, canvas, ctx) {
  if (done || !video.videoWidth || video.readyState < 2) return;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const side = Math.round(Math.min(vw, vh) * 0.8);
  const sx = Math.round((vw - side) / 2);
  const sy = Math.round((vh - side) / 2);
  const size = Math.min(side, 560);
  canvas.width = size;
  canvas.height = size;
  ctx.drawImage(video, sx, sy, side, side, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const code = window.jsQR(img.data, size, size, { inversionAttempts: 'attemptBoth' });
  if (!code || !code.data) return;

  done = true;
  navigator.vibrate?.(60);
  // Оставляем на экране последний кадр (после выключения камеры видео становится чёрным)
  try {
    const shot = document.createElement("canvas");
    shot.width = vw;
    shot.height = vh;
    shot.getContext("2d").drawImage(video, 0, 0, vw, vh);
    document.getElementById("orda-scan").style.background = `#050a1c url(${shot.toDataURL("image/jpeg", 0.75)}) center / cover no-repeat`;
    video.style.visibility = "hidden";
  } catch {
    /* не получилось — останется тёмный фон */
  }
  document.getElementById('scan-frame')?.classList.add('is-found');
  setHint(tx('found'));
  stopCamera();
  showResult(parseQr(code.data));
}

async function init() {
  renderShell({ activeNavId: 'qr', user: { fullName: '...', initials: '' }, onLanguageChange: () => {} });
  mountScanner();
  // Проверяем вход: без входа api.js перенаправит на страницу входа
  getCurrentUser()
    .then((user) => renderShell({ activeNavId: 'qr', user, onLanguageChange: () => {} }))
    .catch(() => {});
  startCamera();
}

// iPhone выключает камеру, когда приложение уходит в фон: включаем снова при возвращении
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCamera();
  else if (!done && !stream) startCamera();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted && !stream) {
    mountScanner();
    startCamera();
  }
});
window.addEventListener('pagehide', stopCamera);

init();
