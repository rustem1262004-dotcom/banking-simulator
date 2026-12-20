// Блокирующий скрипт в <head>: ставит тему до первой отрисовки, чтобы не было мерцания.
// Сохранённый выбор (localStorage orda_theme) важнее системной настройки prefers-color-scheme.
(function () {
  var theme = 'light';
  try {
    var saved = localStorage.getItem('orda_theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
  } catch (e) { /* localStorage недоступен — остаётся светлая */ }
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
})();
