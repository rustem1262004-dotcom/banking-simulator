// Блокирующий скрипт в <head>: ставит тему до первой отрисовки, чтобы не было мерцания.
// Сохранённый выбор хранится в localStorage (orda_theme); при первом открытии — светлая тема, как и раньше.
(function () {
  var theme = 'light';
  try {
    var saved = localStorage.getItem('orda_theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch (e) { /* localStorage недоступен — остаётся светлая */ }
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
})();
