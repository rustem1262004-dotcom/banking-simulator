// Справочник поставщиков услуг на странице платежей (справочные данные: названия и коды, без сумм и остатков).
export const SERVICE_CATEGORIES = [
  {
    id: 'mobile',
    iconClass: 'cat-mobile',
    name: { ru: 'Мобильная связь', kk: 'Ұялы байланыс', en: 'Mobile Top-Up' },
    defaultExpenseCategoryId: 1,
    providers: [
      { id: 'activ', name: 'Activ / Kcell', hint: '+7 (701 / 702 / 775 / 778)', placeholder: '+7 701 234 56 78', feePercent: '0.00', feeMin: '0.00' },
      { id: 'beeline', name: 'Beeline Kazakhstan', hint: '+7 (705 / 771 / 777)', placeholder: '+7 777 123 45 67', feePercent: '0.00', feeMin: '0.00' },
      { id: 'tele2', name: 'Tele2 / Altel', hint: '+7 (700 / 707 / 708)', placeholder: '+7 707 555 11 22', feePercent: '0.00', feeMin: '0.00' },
    ],
  },
  {
    id: 'utilities',
    iconClass: 'cat-utilities',
    name: { ru: 'Коммунальные услуги', kk: 'Коммуналдық қызметтер', en: 'Utilities' },
    defaultExpenseCategoryId: 2,
    providers: [
      { id: 'maek', name: 'МАЭК-Казатомпром (Актау)', hint: 'Лицевой счёт 8 цифр', placeholder: '44019283', feePercent: '0.00', feeMin: '0.00' },
      { id: 'alseco', name: 'Единая квитанция (АЛСЕКО / РЦКУ)', hint: 'Лицевой счёт 9–10 цифр', placeholder: '104920312', feePercent: '0.00', feeMin: '0.00' },
      { id: 'qazaqgaz', name: 'QazaqGaz Aimaq', hint: 'Номер лицевого счёта', placeholder: '32019485', feePercent: '0.00', feeMin: '0.00' },
    ],
  },
  {
    id: 'transport',
    iconClass: 'cat-transport',
    name: { ru: 'Транспорт', kk: 'Көлік', en: 'Transport' },
    defaultExpenseCategoryId: 4,
    providers: [
      { id: 'avtobys', name: 'Avtobys (Актау / регионы)', hint: 'Номер транспортной карты', placeholder: '9901 4421 8810', feePercent: '0.00', feeMin: '0.00' },
      { id: 'onay', name: 'ONAY! (Алматы / Караганда)', hint: 'Номер карты (19 цифр)', placeholder: '9643 1085 0000 1234', feePercent: '0.00', feeMin: '0.00' },
      { id: 'ktzh', name: 'КТЖ · Ж/Д билеты', hint: 'Номер заказа / брони', placeholder: 'KTZ-849201', feePercent: '0.50', feeMin: '100.00' },
    ],
  },
  {
    id: 'education',
    iconClass: 'cat-education',
    name: { ru: 'Образование', kk: 'Білім беру', en: 'Education' },
    defaultExpenseCategoryId: 3,
    providers: [
      { id: 'orda-uni', name: 'ORDA University · Оплата обучения', hint: 'ИИН студента или номер договора', placeholder: '040612550192', feePercent: '0.00', feeMin: '0.00' },
      { id: 'dorm', name: 'Студенческое общежитие', hint: 'Номер договора проживания', placeholder: 'DORM-2026-412', feePercent: '0.00', feeMin: '0.00' },
      { id: 'it-courses', name: 'IT-курсы и сертификация', hint: 'ID слушателя', placeholder: 'EDU-90412', feePercent: '0.00', feeMin: '0.00' },
    ],
  },
  {
    id: 'internet',
    iconClass: 'cat-internet',
    name: { ru: 'Интернет и ТВ', kk: 'Интернет және ТД', en: 'Internet & TV' },
    defaultExpenseCategoryId: 1,
    providers: [
      { id: 'kazakhtelecom', name: 'Қазақтелеком (ID Net)', hint: 'Лицевой счёт абонента', placeholder: '7292004812', feePercent: '0.00', feeMin: '0.00' },
      { id: 'beeline-home', name: 'Beeline Интернет Дома', hint: 'Логин (001...) или телефон', placeholder: '0014829102', feePercent: '0.00', feeMin: '0.00' },
    ],
  },
  {
    id: 'gov',
    iconClass: 'cat-gov',
    name: { ru: 'Госпошлины и налоги', kk: 'Мемлекеттік баж және салықтар', en: 'Gov Fees & Taxes' },
    defaultExpenseCategoryId: 5,
    providers: [
      { id: 'esalyq', name: 'Налоги (e-Salyq Azamat)', hint: 'ИИН налогоплательщика (12 цифр)', placeholder: '040612550192', feePercent: '0.00', feeMin: '0.00' },
      { id: 'pdd', name: 'Штрафы ПДД (ЕРАП)', hint: 'Номер предписания или ИИН', placeholder: '264700192834', feePercent: '0.50', feeMin: '100.00' },
    ],
  },
];
