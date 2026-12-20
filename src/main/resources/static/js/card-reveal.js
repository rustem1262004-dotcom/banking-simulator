// Показ полного номера карты: клик по номеру или значку глаза. Номер запрашивается у сервера только в момент показа,
// на странице заранее не хранится, через 10 секунд (или повторным кликом) снова скрывается. Рядом — «Копировать номер».
import { getCardFullNumber } from './api.js';
import { t } from './i18n.js';
import { escapeHtml } from './utils.js';

const REVEAL_MS = 10000;
const EYE = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
const EYE_OFF = '<path d="M17.94 17.94A10.9 10.9 0 0 1 12 20C5 20 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>';
const COPY = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>';

const icon = (paths) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** Разметка строки с номером карты (внутри .orda-virtual-card). */
export function cardNumberRowHtml(prefix, maskedText) {
  return `
    <div class="orda-vcard-number-row orda-vcard-reveal">
      <button type="button" id="${prefix}-num" class="orda-vcard-number tabular" title="${escapeHtml(t('ui.cardNum.show'))}" aria-live="polite">${escapeHtml(maskedText)}</button>
      <span class="orda-vcard-tools">
        <button type="button" id="${prefix}-eye" class="orda-vcard-tool" aria-pressed="false" aria-label="${escapeHtml(t('ui.cardNum.show'))}" title="${escapeHtml(t('ui.cardNum.show'))}">${icon(EYE)}</button>
        <button type="button" id="${prefix}-copy" class="orda-vcard-tool" hidden aria-label="${escapeHtml(t('ui.cardNum.copy'))}" title="${escapeHtml(t('ui.cardNum.copy'))}">${icon(COPY)}</button>
        <span id="${prefix}-hint" class="orda-vcard-hint" role="status" aria-live="polite"></span>
      </span>
    </div>`;
}

const formatNumber = (n) => String(n).replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim();

/** Подключает поведение к строке, созданной cardNumberRowHtml(). */
export function wireCardReveal(prefix, cardId, maskedText) {
  const numEl = document.getElementById(`${prefix}-num`);
  const eyeEl = document.getElementById(`${prefix}-eye`);
  const copyEl = document.getElementById(`${prefix}-copy`);
  const hintEl = document.getElementById(`${prefix}-hint`);
  if (!numEl || !eyeEl || !copyEl || !cardId) return;

  let revealed = null; // полный номер живёт только здесь и только пока показан
  let timer = null;
  let busy = false;

  const setHint = (text) => {
    hintEl.textContent = text;
    if (text) setTimeout(() => { if (hintEl.textContent === text) hintEl.textContent = ''; }, 1800);
  };

  const hide = () => {
    clearTimeout(timer);
    revealed = null;
    numEl.textContent = maskedText;
    eyeEl.innerHTML = icon(EYE);
    eyeEl.setAttribute('aria-pressed', 'false');
    const label = t('ui.cardNum.show');
    eyeEl.setAttribute('aria-label', label);
    eyeEl.title = label;
    numEl.title = label;
    copyEl.hidden = true;
  };

  const show = async () => {
    if (busy) return;
    busy = true;
    try {
      const res = await getCardFullNumber(cardId);
      revealed = String(res?.number || '');
      numEl.textContent = formatNumber(revealed);
      eyeEl.innerHTML = icon(EYE_OFF);
      eyeEl.setAttribute('aria-pressed', 'true');
      const label = t('ui.cardNum.hide');
      eyeEl.setAttribute('aria-label', label);
      eyeEl.title = label;
      numEl.title = label;
      copyEl.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(hide, REVEAL_MS);
    } catch (err) {
      setHint(err?.message || t('ui.cardNum.error'));
    } finally {
      busy = false;
    }
  };

  const toggle = () => (revealed ? hide() : show());
  numEl.addEventListener('click', toggle);
  eyeEl.addEventListener('click', toggle);

  copyEl.addEventListener('click', async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = revealed;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setHint(t('ui.cardNum.copied'));
    clearTimeout(timer);
    timer = setTimeout(hide, REVEAL_MS); // после копирования даём ещё 10 секунд, затем снова скрываем
  });
}
