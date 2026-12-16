(() => {
  "use strict";

  const messages = window.bankCatalog.messages.map(message => [
    message.en,
    message.ru,
    message.kk
  ]);

  const dictionaries = {
    RU: new Map(messages.map(([en, ru]) => [en, ru])),
    KZ: new Map(messages.map(([en, , kz]) => [en, kz])),
  };

  const monthNames = {
    RU: {
      jan: "янв.", feb: "февр.", mar: "мар.", apr: "апр.", may: "мая", jun: "июн.",
      jul: "июл.", aug: "авг.", sep: "сент.", oct: "окт.", nov: "нояб.", dec: "дек.",
      january: "Январь", february: "Февраль", march: "Март", april: "Апрель",
      june: "Июнь", july: "Июль", august: "Август", september: "Сентябрь",
      october: "Октябрь", november: "Ноябрь", december: "Декабрь",
    },
    KZ: {
      jan: "қаң.", feb: "ақп.", mar: "наур.", apr: "сәу.", may: "мам.", jun: "маус.",
      jul: "шіл.", aug: "там.", sep: "қыр.", oct: "қаз.", nov: "қар.", dec: "жел.",
      january: "Қаңтар", february: "Ақпан", march: "Наурыз", april: "Сәуір",
      june: "Маусым", july: "Шілде", august: "Тамыз", september: "Қыркүйек",
      october: "Қазан", november: "Қараша", december: "Желтоқсан",
    },
  };

  function currentLanguage() {
    const lang = document.documentElement.dataset.uiLang;
    return dictionaries[lang] ? lang : "EN";
  }

  function translateMonthYear(text, language) {
    const map = monthNames[language];
    return text.replace(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/gi,
      (_, m, y) => {
        const key = m.toLowerCase();
        const name = key === "may" ? (language === "RU" ? "Май" : "Мамыр") : (map[key] || m);
        return language === "RU" ? `${name} ${y}` : `${y} жылғы ${name.toLowerCase()}`;
      }
    );
  }

  function translateValue(value, language) {
    const dictionary = dictionaries[language];
    if (!dictionary) return value;
    const text = value.trim();
    if (!text) return value;

    let translated = dictionary.get(text);
    let match;
    if (!translated && (match = text.match(/^Showing (\d+) of (\d+) accounts$/))) {
      translated = language === "RU" ? `Показано ${match[1]} из ${match[2]} счетов` : `${match[2]} шоттың ${match[1]}-і көрсетілді`;
    } else if (!translated && (match = text.match(/^Showing (\d+) of (\d+) transactions$/))) {
      translated = language === "RU" ? `Показано ${match[1]} из ${match[2]} операций` : `${match[2]} операцияның ${match[1]}-і көрсетілді`;
    } else if (!translated && (match = text.match(/^Showing (\d+)-(\d+) of (\d+)$/))) {
      translated = language === "RU" ? `Показано ${match[1]}–${match[2]} из ${match[3]}` : `${match[3]} операцияның ${match[1]}–${match[2]}-і көрсетілді`;
    } else if (!translated && (match = text.match(/^Showing (\d+) operations$/))) {
      translated = language === "RU" ? `Показано операций: ${match[1]}` : `Көрсетілген операциялар: ${match[1]}`;
    } else if (!translated && (match = text.match(/^Available: (.+) (KZT|USD|EUR)$/))) {
      translated = language === "RU" ? `Доступно: ${match[1]} ${match[2]}` : `Қолжетімді: ${match[1]} ${match[2]}`;
    } else if (!translated && (match = text.match(/^Fee: (.+) (KZT|USD|EUR)$/))) {
      translated = language === "RU" ? `Комиссия: ${match[1]} ${match[2]}` : `Комиссия: ${match[1]} ${match[2]}`;
    } else if (!translated && (match = text.match(/^Account ([A-Za-z0-9]+) - (.+) \((.+) (KZT|USD|EUR)\)$/))) {
      translated = language === "RU" ? `Счёт ${match[1]} — ${match[2]} (${match[3]} ${match[4]})` : `${match[1]}-шот — ${match[2]} (${match[3]} ${match[4]})`;
    } else if (!translated && (match = text.match(/^Account ([A-Za-z0-9]+) - (.+)$/))) {
      translated = language === "RU" ? `Счёт ${match[1]} — ${match[2]}` : `${match[1]}-шот — ${match[2]}`;
    } else if (!translated && (match = text.match(/^Account ([A-Za-z0-9]+)$/))) {
      translated = language === "RU" ? `Счёт ${match[1]}` : `${match[1]}-шот`;
    } else if (!translated && (match = text.match(/^Transfer (to|from) Account ([A-Za-z0-9]+)$/))) {
      translated = language === "RU"
        ? `${match[1] === "to" ? "Перевод на счёт" : "Перевод со счёта"} ${match[2]}`
        : `${match[1] === "to" ? "Шотқа аудару" : "Шоттан аудару"} ${match[2]}`;
    } else if (!translated && (match = text.match(/^Generated: (.+)$/))) {
      const dt = translateValue(match[1], language);
      translated = language === "RU" ? `Создано: ${dt}` : `Жасалған күні: ${dt}`;
    } else if (!translated && (match = text.match(/^Monthly budget limits - (.+)$/))) {
      const m = translateMonthYear(match[1], language);
      translated = language === "RU" ? `Лимиты бюджета — ${m}` : `Айлық бюджет лимиттері — ${m}`;
    } else if (!translated && (match = text.match(/^(.+) budget exceeded by (.+) KZT$/))) {
      const cat = dictionary.get(match[1]) || match[1];
      translated = language === "RU"
        ? `Превышен бюджет категории «${cat}» на ${match[2]} KZT`
        : `"${cat}" санатының бюджеті ${match[2]} KZT-ге асып кетті`;
    } else if (!translated && (match = text.match(/^(.+) - (.+)$/))) {
      const type = dictionary.get(match[1]);
      const category = dictionary.get(match[2]);
      if (type && category) translated = `${type} — ${category}`;
    }

    if (!translated) {
      let next = translateMonthYear(text, language);
      const map = monthNames[language];
      next = next.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/gi, m => map[m.toLowerCase()] || m);
      if (next === text) return value;
      translated = next;
    }
    return value.replace(text, translated);
  }

  function translateElement(element, language) {
    const targets = [element, ...element.querySelectorAll("[placeholder], [aria-label], [title]")];
    for (const target of targets) {
      for (const attr of ["placeholder", "aria-label", "title"]) {
        if (target.hasAttribute(attr)) {
          const v = target.getAttribute(attr);
          const t = translateValue(v, language);
          if (t !== v) target.setAttribute(attr, t);
        }
      }
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const t = translateValue(node.nodeValue, language);
      if (t !== node.nodeValue) node.nodeValue = t;
    }
  }

  const roots = ["#app", "#modal", "#toasts"]
    .map(sel => document.querySelector(sel))
    .filter(Boolean);

  function syncHtmlLang() {
    const lang = currentLanguage();
    document.documentElement.lang = lang === "KZ" ? "kk" : lang.toLowerCase();
    return lang;
  }

  const domObserver = new MutationObserver(records => {
    const lang = syncHtmlLang();
    if (!dictionaries[lang]) return;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) translateElement(node, lang);
        else if (node.nodeType === Node.TEXT_NODE) node.nodeValue = translateValue(node.nodeValue, lang);
      }
    }
  });

  for (const root of roots) {
    domObserver.observe(root, { childList: true, subtree: true });
  }

  const langObserver = new MutationObserver(() => {
    const lang = syncHtmlLang();
    if (dictionaries[lang]) {
      roots.forEach(root => translateElement(root, lang));
    }
  });
  langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui-lang"] });

  syncHtmlLang();
})();
