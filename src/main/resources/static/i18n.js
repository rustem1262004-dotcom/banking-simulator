(() => {
  "use strict";

  // Строки интерфейса и сообщения сервера, которых нет в каталоге /api/catalog/bank.
  // Ключ — английский текст (en), как он стоит в шаблоне или приходит с сервера.
  const LOCAL_MESSAGES = [
    // формы «Пополнить» и «Снятие наличных»
    { en: "Description (optional)", ru: "Описание (необязательно)", kk: "Сипаттама (міндетті емес)" },
    { en: "For example: Personal funds", ru: "Например: личные средства", kk: "Мысалы: жеке қаражат" },
    { en: "Fee", ru: "Комиссия", kk: "Комиссия" },
    { en: "Available", ru: "Доступно", kk: "Қолжетімді" },
    { en: "Continue", ru: "Продолжить", kk: "Жалғастыру" },
    { en: "+ Open account", ru: "+ Открыть счёт", kk: "+ Шот ашу" },
    // «Сервисы»
    { en: "Banking", ru: "Банковские услуги", kk: "Банк қызметтері" },
    { en: "Information", ru: "Информация", kk: "Ақпарат" },
    { en: "Own accounts and ORDA clients", ru: "Свои счета и клиенты ORDA", kk: "Өз шоттарыңыз және ORDA клиенттері" },
    { en: "Mobile, utilities and transport", ru: "Связь, коммунальные услуги и транспорт", kk: "Байланыс, коммуналдық қызметтер және көлік" },
    { en: "Accounts and products", ru: "Счета и продукты", kk: "Шоттар мен өнімдер" },
    { en: "Monthly income and expenses", ru: "Доходы и расходы за месяц", kk: "Айлық кірістер мен шығыстар" },
    { en: "Operations and statements", ru: "Операции и выписки", kk: "Операциялар мен үзінділер" },
    // данные, которые создаёт сам банк
    { en: "Uncategorized", ru: "Без категории", kk: "Санатсыз" },
    { en: "ORDA Savings", ru: "ORDA Накопительный", kk: "ORDA Жинақ" },
    // сообщения сервера об ошибках (валидация и сервисы)
    { en: "Invalid request body", ru: "Некорректный запрос", kk: "Сұрау дұрыс емес" },
    { en: "Account name is required", ru: "Укажите название счёта", kk: "Шот атауын көрсетіңіз" },
    { en: "Currency is required", ru: "Выберите валюту", kk: "Валютаны таңдаңыз" },
    { en: "Initial deposit must be 0 or more", ru: "Начальный взнос должен быть не меньше 0", kk: "Бастапқы жарна 0-ден кем болмауы керек" },
    { en: "Account id is required", ru: "Выберите счёт", kk: "Шотты таңдаңыз" },
    { en: "Amount is required", ru: "Укажите сумму", kk: "Соманы көрсетіңіз" },
    { en: "Amount must be greater than 0", ru: "Сумма должна быть больше 0", kk: "Сома 0-ден үлкен болуы керек" },
    { en: "Amount must have at most 2 decimal places", ru: "В сумме не больше двух знаков после запятой", kk: "Сомада үтірден кейін екі таңбадан артық болмауы керек" },
    { en: "Source account is required", ru: "Выберите счёт списания", kk: "Есептен шығару шотын таңдаңыз" },
    { en: "Destination account is required", ru: "Выберите счёт зачисления", kk: "Есепке алу шотын таңдаңыз" },
    { en: "Recipient account number is required", ru: "Укажите номер счёта получателя", kk: "Алушының шот нөмірін көрсетіңіз" },
    { en: "Recipient account not found", ru: "Счёт получателя не найден", kk: "Алушының шоты табылмады" },
    { en: "Account not found", ru: "Счёт не найден", kk: "Шот табылмады" },
    { en: "This account does not belong to you", ru: "Этот счёт вам не принадлежит", kk: "Бұл шот сізге тиесілі емес" },
    { en: "Category id is required", ru: "Выберите категорию", kk: "Санатты таңдаңыз" },
    { en: "Category name is required", ru: "Укажите название категории", kk: "Санат атауын көрсетіңіз" },
    { en: "Category not found", ru: "Категория не найдена", kk: "Санат табылмады" },
    { en: "Category is used by transactions", ru: "Категория используется в операциях", kk: "Санат операцияларда қолданылады" },
    { en: "Limit is required", ru: "Укажите лимит", kk: "Лимитті көрсетіңіз" },
    { en: "Month is required", ru: "Укажите месяц", kk: "Айды көрсетіңіз" },
    { en: "Month must be in YYYY-MM format", ru: "Месяц должен быть в формате ГГГГ-ММ", kk: "Ай ЖЖЖЖ-АА пішімінде болуы керек" },
    { en: "Budget limits are only allowed for expense categories", ru: "Лимиты бюджета можно задать только для категорий расходов", kk: "Бюджет лимиттерін тек шығыс санаттарына орнатуға болады" },
    { en: "Invalid statement period", ru: "Неверный период выписки", kk: "Үзінді кезеңі қате" },
    { en: "Password is required", ru: "Введите пароль", kk: "Құпиясөзді енгізіңіз" },
    { en: "Invalid email", ru: "Некорректный email", kk: "Email қате" },
    { en: "User not found", ru: "Пользователь не найден", kk: "Пайдаланушы табылмады" },
    { en: "Language is required", ru: "Выберите язык", kk: "Тілді таңдаңыз" },
    { en: "Unsupported language", ru: "Язык не поддерживается", kk: "Тіл қолдау көрсетілмейді" },
  ];

  // Каталог сервера главнее: локальная строка используется, только если её там нет.
  const catalogKeys = new Set(window.bankCatalog.messages.map(message => message.en));
  const messages = [...window.bankCatalog.messages, ...LOCAL_MESSAGES.filter(m => !catalogKeys.has(m.en))].map(message => [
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
    } else if (!translated && (match = text.match(/^([A-Z][A-Za-z ]+): (.+)$/)) && dictionary.get(match[1])) {
      // «Food: 192 560,50 ₸», «Education: оплата обучения» — категория перед двоеточием.
      translated = `${dictionary.get(match[1])}: ${match[2]}`;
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
