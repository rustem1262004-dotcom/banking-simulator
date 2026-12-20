// Светлая и тёмная тема: выбор хранится в localStorage (orda_theme), по умолчанию — prefers-color-scheme.
const KEY = 'orda_theme';

export function getTheme() {
  const saved = localStorage.getItem(KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
}

export function setTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  localStorage.setItem(KEY, next);
  apply(next);
  document.querySelectorAll('[data-theme-pick], [data-set-theme]').forEach((btn) => {
    btn.classList.toggle('is-active', (btn.getAttribute('data-theme-pick') || btn.getAttribute('data-set-theme')) === next);
  });
  document.dispatchEvent(new CustomEvent('orda-theme-change', { detail: { theme: next } }));
}

export const toggleTheme = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');

apply(getTheme());

/** Значение CSS-переменной (цвета графиков и т. п.). */
export function cssVar(name, fallback = '') {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** Палитра графиков текущей темы: --chart-1 … --chart-6. */
export function chartPalette() {
  return [1, 2, 3, 4, 5, 6].map((i) => cssVar(`--chart-${i}`));
}
export const chartGrid = () => cssVar('--chart-grid', 'rgba(0,0,0,0.1)');
export const chartText = () => cssVar('--chart-text', '#555');

// Графики Chart.js красятся при создании, поэтому при смене темы страницу с графиками перезагружаем.
document.addEventListener('orda-theme-change', () => {
  if (document.querySelector('canvas')) location.reload();
});

// Общие цвета текста и сетки для всех графиков Chart.js (CDN-скрипт грузится до модулей)
if (window.Chart) {
  window.Chart.defaults.color = chartText();
  window.Chart.defaults.borderColor = chartGrid();
}
