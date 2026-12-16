package com.bank.bankingsimulator.controller;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class BankCatalogController {
    public record Message(String en, String ru, String kk) {}
    public record Loan(String ru, String kk, String en, String amount,
                       String rate, String effectiveRate, Integer years,
                       String purposeRu, String purposeKk, String purposeEn) {}
    public record Catalog(List<Message> messages, List<Loan> loans) {}

    private static final List<Message> MESSAGES = List.of(
            new Message(
                    "Home",
                    "Главная",
                    "Басты бет"),
            new Message(
                    "Services",
                    "Сервисы",
                    "Сервистер"),
            new Message(
                    "History",
                    "История",
                    "Тарих"),
            new Message(
                    "Profile",
                    "Профиль",
                    "Профиль"),
            new Message(
                    "Search services, payments and transfers",
                    "Поиск услуг, платежей и переводов",
                    "Қызметтерді, төлемдер мен аударымдарды іздеу"),
            new Message(
                    "What would you like to do today?",
                    "Что вы хотите сделать сегодня?",
                    "Бүгін не істегіңіз келеді?"),
            new Message(
                    "My bank",
                    "Мой банк",
                    "Менің банкім"),
            new Message(
                    "Combined balance ◉",
                    "Общий баланс ◉",
                    "Жалпы қалдық ◉"),
            new Message(
                    "Combined balance ○",
                    "Общий баланс ○",
                    "Жалпы қалдық ○"),
            new Message(
                    "Details →",
                    "Подробнее →",
                    "Толығырақ →"),
            new Message(
                    "Check the date and amount ranges",
                    "Проверьте диапазон дат и сумм",
                    "Күндер мен сомалар ауқымын тексеріңіз"),
            new Message(
                    "available balance",
                    "доступный баланс",
                    "қолжетімді баланс"),
            new Message(
                    "All services",
                    "Все сервисы",
                    "Барлық сервистер"),
            new Message(
                    "Send money",
                    "Отправить деньги",
                    "Ақша жіберу"),
            new Message(
                    "Payments",
                    "Платежи",
                    "Төлемдер"),
            new Message(
                    "Pay from account",
                    "Оплатить со счёта",
                    "Шоттан төлеу"),
            new Message(
                    "Accounts and cards",
                    "Счета и карты",
                    "Шоттар мен карталар"),
            new Message(
                    "Expenses and income",
                    "Расходы и доходы",
                    "Шығыстар мен кірістер"),
            new Message(
                    "Limits by category",
                    "Лимиты по категориям",
                    "Санаттар бойынша лимиттер"),
            new Message(
                    "Statements",
                    "Выписки",
                    "Үзінділер"),
            new Message(
                    "Export operations",
                    "Выгрузить операции",
                    "Операцияларды жүктеу"),
            new Message(
                    "Recent activity",
                    "Последние операции",
                    "Соңғы операциялар"),
            new Message(
                    "Expenses this period",
                    "Расходы за период",
                    "Кезеңдегі шығыстар"),
            new Message(
                    "Only connected and working functions are shown here.",
                    "Здесь показаны только подключённые и работающие функции.",
                    "Мұнда тек қосылған және жұмыс істейтін функциялар көрсетілген."),
            new Message(
                    "Money",
                    "Деньги",
                    "Ақша"),
            new Message(
                    "Top up",
                    "Пополнить",
                    "Толықтыру"),
            new Message(
                    "Add money to an account",
                    "Пополнить счёт",
                    "Шотты толықтыру"),
            new Message(
                    "Record a cash withdrawal",
                    "Снять деньги со счёта",
                    "Шоттан ақша алу"),
            new Message(
                    "Control and documents",
                    "Контроль и документы",
                    "Бақылау және құжаттар"),
            new Message(
                    "New account",
                    "Новый счёт",
                    "Жаңа шот"),
            new Message(
                    "Choose a method and complete the operation securely.",
                    "Выберите способ и безопасно выполните операцию.",
                    "Әдісті таңдап, операцияны қауіпсіз орындаңыз."),
            new Message(
                    "Between my accounts",
                    "Между своими счетами",
                    "Өз шоттарым арасында"),
            new Message(
                    "Instantly, no fee",
                    "Мгновенно, без комиссии",
                    "Лезде, комиссиясыз"),
            new Message(
                    "ORDA client",
                    "Клиенту ORDA",
                    "ORDA клиентіне"),
            new Message(
                    "By account number",
                    "По номеру счёта",
                    "Шот нөмірі бойынша"),
            new Message(
                    "Transfer history",
                    "История переводов",
                    "Аударымдар тарихы"),
            new Message(
                    "Recipient details",
                    "Данные получателя",
                    "Алушы деректері"),
            new Message(
                    "Recipient account number",
                    "Номер счёта получателя",
                    "Алушының шот нөмірі"),
            new Message(
                    "Message (optional)",
                    "Сообщение (необязательно)",
                    "Хабарлама (міндетті емес)"),
            new Message(
                    "Move your money",
                    "Перевод между счетами",
                    "Шоттар арасында аудару"),
            new Message(
                    "Between your accounts",
                    "Между вашими счетами",
                    "Сіздің шоттарыңыз арасында"),
            new Message(
                    "Mobile, utilities and more",
                    "Мобильная связь, коммунальные и другое",
                    "Ұялы байланыс, коммуналдық және басқа"),
            new Message(
                    "Add money to account",
                    "Пополнить счёт",
                    "Шотты толықтыру"),
            new Message(
                    "Cash withdrawal",
                    "Снятие наличных",
                    "Қолма-қол ақша алу"),
            new Message(
                    "Choose a service — every item opens its own working page.",
                    "Выберите услугу — каждый пункт открывает отдельную рабочую страницу.",
                    "Қызметті таңдаңыз — әр тармақ жеке жұмыс бетін ашады."),
            new Message(
                    "Everyday banking",
                    "Ежедневные операции",
                    "Күнделікті операциялар"),
            new Message(
                    "Mobile, utilities, transport, education",
                    "Связь, коммунальные услуги, транспорт, образование",
                    "Байланыс, коммуналдық қызметтер, көлік, білім"),
            new Message(
                    "Accounts, balances and everyday operations",
                    "Счета, балансы и ежедневные операции",
                    "Шоттар, қалдықтар және күнделікті операциялар"),
            new Message(
                    "My accounts",
                    "Мои счета",
                    "Менің шоттарым"),
            new Message(
                    "Open account",
                    "Открыть счёт",
                    "Шот ашу"),
            new Message(
                    "Top up account",
                    "Пополнение счёта",
                    "Шотты толықтыру"),
            new Message(
                    "Choose an account and enter the amount",
                    "Выберите счёт и укажите сумму",
                    "Шотты таңдап, соманы көрсетіңіз"),
            new Message(
                    "Account to top up",
                    "Счёт пополнения",
                    "Толықтырылатын шот"),
            new Message(
                    "Personal funds",
                    "Личные средства",
                    "Жеке қаражат"),
            new Message(
                    "Record an educational cash withdrawal from your account",
                    "Оформите учебное снятие наличных со счёта",
                    "Шоттан оқу мақсатындағы қолма-қол ақша алуды рәсімдеңіз"),
            new Message(
                    "Debit account",
                    "Счёт списания",
                    "Есептен шығару шоты"),
            new Message(
                    "Select a service, enter details and confirm the payment",
                    "Выберите услугу, введите реквизиты и подтвердите платёж",
                    "Қызметті таңдап, деректерді енгізіп, төлемді растаңыз"),
            new Message(
                    "Popular services",
                    "Популярные услуги",
                    "Танымал қызметтер"),
            new Message(
                    "Mobile phone",
                    "Мобильная связь",
                    "Ұялы байланыс"),
            new Message(
                    "Internet",
                    "Интернет",
                    "Интернет"),
            new Message(
                    "Government fee",
                    "Госпошлины",
                    "Мемлекеттік баж"),
            new Message(
                    "PAYMENT DETAILS",
                    "ДАННЫЕ ПЛАТЕЖА",
                    "ТӨЛЕМ ДЕРЕКТЕРІ"),
            new Message(
                    "Phone or personal account number",
                    "Телефон или лицевой счёт",
                    "Телефон немесе дербес шот"),
            new Message(
                    "Enter payment details",
                    "Введите реквизиты платежа",
                    "Төлем деректерін енгізіңіз"),
            new Message(
                    "Expense category",
                    "Категория расходов",
                    "Шығыс санаты"),
            new Message(
                    "Payment completed",
                    "Платёж выполнен",
                    "Төлем орындалды"),
            new Message(
                    "Dashboard",
                    "Главная",
                    "Басты бет"),
            new Message(
                    "Transfers",
                    "Переводы",
                    "Аударымдар"),
            new Message(
                    "Analytics",
                    "Аналитика",
                    "Талдау"),
            new Message(
                    "Secure session",
                    "Защищённая сессия",
                    "Қорғалған сессия"),
            new Message(
                    "Educational environment",
                    "Учебная среда",
                    "Оқу ортасы"),
            new Message(
                    "Welcome back,",
                    "С возвращением,",
                    "Қош келдіңіз,"),
            new Message(
                    "Here is your financial overview",
                    "Ваш финансовый обзор",
                    "Қаржылық шолу"),
            new Message(
                    "Your finances.",
                    "Ваши финансы.",
                    "Сіздің қаржыңыз."),
            new Message(
                    "Your possibilities.",
                    "Ваши возможности.",
                    "Сіздің мүмкіндіктеріңіз."),
            new Message(
                    "Accounts, transfers, analytics and financial planning in one secure educational platform.",
                    "Счета, переводы, аналитика и финансовое планирование в одной защищённой учебной платформе.",
                    "Шоттар, аударымдар, талдау және қаржылық жоспарлау бір қорғалған оқу платформасында."),
            new Message(
                    "Secure transactions",
                    "Защищённые операции",
                    "Қауіпсіз операциялар"),
            new Message(
                    "Financial analytics",
                    "Финансовая аналитика",
                    "Қаржылық талдау"),
            new Message(
                    "Three languages",
                    "Три языка",
                    "Үш тіл"),
            new Message(
                    "Educational banking system · All data is fictional",
                    "Учебная банковская система · Все данные вымышлены",
                    "Оқу банк жүйесі · Барлық деректер ойдан шығарылған"),
            new Message(
                    "WELCOME TO ORDA",
                    "ДОБРО ПОЖАЛОВАТЬ В ORDA",
                    "ORDA-ҒА ҚОШ КЕЛДІҢІЗ"),
            new Message(
                    "Sign in to your account",
                    "Войдите в свой аккаунт",
                    "Аккаунтыңызға кіріңіз"),
            new Message(
                    "Create your profile",
                    "Создайте свой профиль",
                    "Профиліңізді жасаңыз"),
            new Message(
                    "Manage your finances in one place",
                    "Управляйте финансами в одном месте",
                    "Қаржыңызды бір жерден басқарыңыз"),
            new Message(
                    "Start working with the educational bank",
                    "Начните работу с учебным банком",
                    "Оқу банкімен жұмысты бастаңыз"),
            new Message(
                    "Protected educational environment · ORDA Digital",
                    "Защищённая учебная среда · ORDA Digital",
                    "Қорғалған оқу ортасы · ORDA Digital"),
            new Message(
                    "YOUR PRODUCTS",
                    "ВАШИ ПРОДУКТЫ",
                    "СІЗДІҢ ӨНІМДЕРІҢІЗ"),
            new Message(
                    "ACTIVITY",
                    "АКТИВНОСТЬ",
                    "БЕЛСЕНДІЛІК"),
            new Message(
                    "Recent transactions",
                    "Последние операции",
                    "Соңғы операциялар"),
            new Message(
                    "View all",
                    "Показать все",
                    "Барлығын көрсету"),
            new Message(
                    "QUICK ACTIONS",
                    "БЫСТРЫЕ ДЕЙСТВИЯ",
                    "ЖЫЛДАМ ӘРЕКЕТТЕР"),
            new Message(
                    "What would you like to do?",
                    "Что вы хотите сделать?",
                    "Не істегіңіз келеді?"),
            new Message(
                    "Add funds",
                    "Пополнить баланс",
                    "Қаражат қосу"),
            new Message(
                    "Cash operation",
                    "Операция с наличными",
                    "Қолма-қол операция"),
            new Message(
                    "Between accounts",
                    "Между счетами",
                    "Шоттар арасында"),
            new Message(
                    "Export operations",
                    "Выгрузить операции",
                    "Операцияларды жүктеу"),
            new Message(
                    "Financial insight",
                    "Финансовая подсказка",
                    "Қаржылық кеңес"),
            new Message(
                    "Open analytics",
                    "Открыть аналитику",
                    "Талдауды ашу"),
            new Message(
                    "No accounts yet",
                    "Счетов пока нет",
                    "Әзірге шоттар жоқ"),
            new Message(
                    "Open your first educational bank account.",
                    "Откройте первый счёт в учебном банке.",
                    "Оқу банкіндегі алғашқы шотыңызды ашыңыз."),
            new Message(
                    "Expenses by month",
                    "Расходы по месяцам",
                    "Айлар бойынша шығыстар"),
            new Message(
                    "Expenses by category",
                    "Расходы по категориям",
                    "Санаттар бойынша шығыстар"),
            new Message(
                    "Choose different accounts",
                    "Выберите разные счета",
                    "Әртүрлі шоттарды таңдаңыз"),
            new Message(
                    "Admin panel",
                    "Панель администратора",
                    "Әкімші панелі"),
            new Message(
                    "Users",
                    "Пользователи",
                    "Пайдаланушылар"),
            new Message(
                    "Accounts",
                    "Счета",
                    "Шоттар"),
            new Message(
                    "Transactions",
                    "Операции",
                    "Операциялар"),
            new Message(
                    "Transfer",
                    "Перевод",
                    "Аудару"),
            new Message(
                    "Statement",
                    "Выписка",
                    "Үзінді"),
            new Message(
                    "Reports",
                    "Отчёты",
                    "Есептер"),
            new Message(
                    "Budget",
                    "Бюджет",
                    "Бюджет"),
            new Message(
                    "Logout",
                    "Выйти",
                    "Шығу"),
            new Message(
                    "Admin",
                    "Администратор",
                    "Әкімші"),
            new Message(
                    "Customer",
                    "Клиент",
                    "Клиент"),
            new Message(
                    "Educational project. No real financial data.",
                    "Учебный проект. Реальные финансовые данные не используются.",
                    "Оқу жобасы. Нақты банк деректері қолданылмайды."),
            new Message(
                    "Educational banking simulator",
                    "Учебный банковский симулятор",
                    "Оқу банк симуляторы"),
            new Message(
                    "Login",
                    "Вход",
                    "Кіру"),
            new Message(
                    "Register",
                    "Регистрация",
                    "Тіркелу"),
            new Message(
                    "Full name",
                    "ФИО",
                    "Толық аты-жөні"),
            new Message(
                    "Full name is required",
                    "Введите ФИО",
                    "Толық аты-жөніңізді енгізіңіз"),
            new Message(
                    "Email",
                    "Электронная почта",
                    "Электрондық пошта"),
            new Message(
                    "Email is required",
                    "Введите электронную почту",
                    "Электрондық поштаны енгізіңіз"),
            new Message(
                    "This email is already registered",
                    "Эта почта уже зарегистрирована",
                    "Бұл электрондық пошта тіркелген"),
            new Message(
                    "Password",
                    "Пароль",
                    "Құпиясөз"),
            new Message(
                    "Enter your password",
                    "Введите пароль",
                    "Құпиясөзді енгізіңіз"),
            new Message(
                    "Show password",
                    "Показать пароль",
                    "Құпиясөзді көрсету"),
            new Message(
                    "Confirm password",
                    "Повторите пароль",
                    "Құпиясөзді растаңыз"),
            new Message(
                    "At least 8 characters",
                    "Не менее 8 символов",
                    "Кемінде 8 таңба"),
            new Message(
                    "Create account",
                    "Создать аккаунт",
                    "Аккаунт ашу"),
            new Message(
                    "Sign in",
                    "Войти",
                    "Кіру"),
            new Message(
                    "Already have an account?",
                    "Уже есть аккаунт?",
                    "Аккаунтыңыз бар ма?"),
            new Message(
                    "Don't have an account?",
                    "Нет аккаунта?",
                    "Аккаунтыңыз жоқ па?"),
            new Message(
                    "Invalid email or password",
                    "Неверная почта или пароль",
                    "Электрондық пошта немесе құпиясөз қате"),
            new Message(
                    "User account is blocked",
                    "Учётная запись пользователя заблокирована",
                    "Пайдаланушы аккаунты бұғатталған"),
            new Message(
                    "Account is blocked",
                    "Счёт заблокирован",
                    "Шот бұғатталған"),
            new Message(
                    "Accounts must have the same currency",
                    "Счета должны быть в одной валюте",
                    "Шоттардың валютасы бірдей болуы керек"),
            new Message(
                    "Cannot transfer to the same account",
                    "Нельзя перевести на тот же счёт",
                    "Бір шоттың өзіне аудару мүмкін емес"),
            new Message(
                    "Password must be at least 8 characters",
                    "Пароль должен содержать не менее 8 символов",
                    "Құпиясөз кемінде 8 таңбадан тұруы керек"),
            new Message(
                    "Passwords do not match",
                    "Пароли не совпадают",
                    "Құпиясөздер сәйкес келмейді"),
            new Message(
                    "My accounts",
                    "Мои счета",
                    "Менің шоттарым"),
            new Message(
                    "New account",
                    "Новый счёт",
                    "Жаңа шот"),
            new Message(
                    "+ New account",
                    "+ Новый счёт",
                    "+ Жаңа шот"),
            new Message(
                    "Total balance",
                    "Общий баланс",
                    "Жалпы баланс"),
            new Message(
                    "Balance",
                    "Баланс",
                    "Қалдық"),
            new Message(
                    "Account",
                    "Счёт",
                    "Шот"),
            new Message(
                    "Account name",
                    "Название счёта",
                    "Шот атауы"),
            new Message(
                    "Currency",
                    "Валюта",
                    "Валюта"),
            new Message(
                    "Initial deposit",
                    "Первоначальный взнос",
                    "Бастапқы салым"),
            new Message(
                    "Optional. Must be 0 or more",
                    "Необязательно. Значение должно быть 0 или больше",
                    "Міндетті емес. Мәні 0 немесе одан көп болуы керек"),
            new Message(
                    "Cancel",
                    "Отмена",
                    "Болдырмау"),
            new Message(
                    "Save",
                    "Сохранить",
                    "Сақтау"),
            new Message(
                    "Confirm",
                    "Подтвердить",
                    "Растау"),
            new Message(
                    "Deposit",
                    "Пополнение",
                    "Салым"),
            new Message(
                    "Withdraw",
                    "Снятие",
                    "Ақша шешу"),
            new Message(
                    "Withdrawal",
                    "Снятие",
                    "Ақша шешу"),
            new Message(
                    "Deposit / Withdraw",
                    "Пополнение / снятие",
                    "Салым / ақша шешу"),
            new Message(
                    "Amount",
                    "Сумма",
                    "Сома"),
            new Message(
                    "Category",
                    "Категория",
                    "Санат"),
            new Message(
                    "Category name",
                    "Название категории",
                    "Санат атауы"),
            new Message(
                    "Select a category",
                    "Выберите категорию",
                    "Санатты таңдаңыз"),
            new Message(
                    "Please select a category",
                    "Выберите категорию",
                    "Санатты таңдаңыз"),
            new Message(
                    "Required for withdrawals only",
                    "Обязательно только при снятии средств",
                    "Ақша шешкенде ғана міндетті"),
            new Message(
                    "Description",
                    "Описание",
                    "Сипаттама"),
            new Message(
                    "Add a description (optional)",
                    "Добавьте описание (необязательно)",
                    "Сипаттама қосыңыз (міндетті емес)"),
            new Message(
                    "Create new account",
                    "Создать новый счёт",
                    "Жаңа шот ашу"),
            new Message(
                    "Insufficient funds: the amount exceeds the available balance",
                    "Недостаточно средств: сумма превышает доступный баланс",
                    "Қаражат жеткіліксіз: сома қолжетімді қалдықтан көп"),
            new Message(
                    "Insufficient funds: withdrawal exceeds the available balance",
                    "Недостаточно средств: сумма снятия превышает доступный баланс",
                    "Қаражат жеткіліксіз: шешілетін сома қолжетімді қалдықтан көп"),
            new Message(
                    "Account created",
                    "Счёт создан",
                    "Шот ашылды"),
            new Message(
                    "Transfer and history",
                    "Перевод и история операций",
                    "Аударым және операциялар тарихы"),
            new Message(
                    "Make a transfer",
                    "Сделать перевод",
                    "Аударым жасау"),
            new Message(
                    "From account",
                    "Со счёта",
                    "Қай шоттан"),
            new Message(
                    "To account",
                    "На счёт",
                    "Қай шотқа"),
            new Message(
                    "Category (optional)",
                    "Категория (необязательно)",
                    "Санат (міндетті емес)"),
            new Message(
                    "Transaction history",
                    "История операций",
                    "Операциялар тарихы"),
            new Message(
                    "Transaction ID",
                    "ID операции",
                    "Операция ID"),
            new Message(
                    "Date",
                    "Дата",
                    "Күні"),
            new Message(
                    "Type",
                    "Тип",
                    "Түрі"),
            new Message(
                    "Status",
                    "Статус",
                    "Күйі"),
            new Message(
                    "All",
                    "Все",
                    "Барлығы"),
            new Message(
                    "Date from",
                    "Дата с",
                    "Басталу күні"),
            new Message(
                    "Date to",
                    "Дата по",
                    "Аяқталу күні"),
            new Message(
                    "Amount min",
                    "Сумма от",
                    "Ең аз сома"),
            new Message(
                    "Amount max",
                    "Сумма до",
                    "Ең көп сома"),
            new Message(
                    "Any",
                    "Любая",
                    "Кез келген"),
            new Message(
                    "Search",
                    "Найти",
                    "Іздеу"),
            new Message(
                    "Reset",
                    "Сбросить",
                    "Қалпына келтіру"),
            new Message(
                    "Previous",
                    "Назад",
                    "Алдыңғы"),
            new Message(
                    "Next",
                    "Далее",
                    "Келесі"),
            new Message(
                    "No transactions found",
                    "Операции не найдены",
                    "Операциялар табылмады"),
            new Message(
                    "No users found",
                    "Пользователи не найдены",
                    "Пайдаланушылар табылмады"),
            new Message(
                    "No accounts found",
                    "Счета не найдены",
                    "Шоттар табылмады"),
            new Message(
                    "No operations for this period",
                    "За выбранный период операций нет",
                    "Таңдалған кезеңде операциялар жоқ"),
            new Message(
                    "No expenses for this month",
                    "За этот месяц расходов нет",
                    "Осы айда шығыстар жоқ"),
            new Message(
                    "Monthly report",
                    "Отчёт за месяц",
                    "Айлық есеп"),
            new Message(
                    "Income",
                    "Доход",
                    "Кіріс"),
            new Message(
                    "Expenses",
                    "Расходы",
                    "Шығыстар"),
            new Message(
                    "Net balance",
                    "Итоговый баланс",
                    "Таза баланс"),
            new Message(
                    "Transactions of the month",
                    "Операции за месяц",
                    "Ай ішіндегі операциялар"),
            new Message(
                    "Expense",
                    "Расход",
                    "Шығыс"),
            new Message(
                    "Budget and categories",
                    "Бюджет и категории",
                    "Бюджет және санаттар"),
            new Message(
                    "Expense categories",
                    "Категории расходов",
                    "Шығыс санаттары"),
            new Message(
                    "New category name",
                    "Название новой категории",
                    "Жаңа санат атауы"),
            new Message(
                    "Enter a category name",
                    "Введите название категории",
                    "Санат атауын енгізіңіз"),
            new Message(
                    "Add category",
                    "Добавить категорию",
                    "Санат қосу"),
            new Message(
                    "Category added",
                    "Категория добавлена",
                    "Санат қосылды"),
            new Message(
                    "Category updated",
                    "Категория переименована",
                    "Санат атауы өзгертілді"),
            new Message(
                    "Limit (KZT)",
                    "Лимит (KZT)",
                    "Лимит (KZT)"),
            new Message(
                    "Limit exceeded",
                    "Лимит превышен",
                    "Лимиттен асты"),
            new Message(
                    "Limit cannot be negative",
                    "Лимит не может быть отрицательным",
                    "Лимит теріс болмауы керек"),
            new Message(
                    "Save limits",
                    "Сохранить лимиты",
                    "Лимиттерді сақтау"),
            new Message(
                    "Budget limits saved",
                    "Лимиты бюджета сохранены",
                    "Бюджет лимиттері сақталды"),
            new Message(
                    "Account statement",
                    "Выписка по счёту",
                    "Шот үзіндісі"),
            new Message(
                    "Select an account and a period to view your operations",
                    "Выберите счёт и период, чтобы посмотреть операции",
                    "Операцияларды көру үшін шот пен кезеңді таңдаңыз"),
            new Message(
                    "From",
                    "С",
                    "Бастап"),
            new Message(
                    "To",
                    "По",
                    "Дейін"),
            new Message(
                    "This month",
                    "Этот месяц",
                    "Осы ай"),
            new Message(
                    "Last month",
                    "Прошлый месяц",
                    "Өткен ай"),
            new Message(
                    "Last 3 months",
                    "Последние 3 месяца",
                    "Соңғы 3 ай"),
            new Message(
                    "Custom",
                    "Другой период",
                    "Басқа кезең"),
            new Message(
                    "Show statement",
                    "Показать выписку",
                    "Үзіндіні көрсету"),
            new Message(
                    "Opening balance",
                    "Начальный остаток",
                    "Бастапқы қалдық"),
            new Message(
                    "Total income",
                    "Общий доход",
                    "Жалпы кіріс"),
            new Message(
                    "Total expenses",
                    "Общие расходы",
                    "Жалпы шығыс"),
            new Message(
                    "Closing balance",
                    "Итоговый остаток",
                    "Соңғы қалдық"),
            new Message(
                    "Operations",
                    "Операции",
                    "Операциялар"),
            new Message(
                    "Download PDF",
                    "Скачать PDF",
                    "PDF жүктеу"),
            new Message(
                    "Download CSV",
                    "Скачать CSV",
                    "CSV жүктеу"),
            new Message(
                    "Print",
                    "Печать",
                    "Басып шығару"),
            new Message(
                    "Statement preview",
                    "Предварительный просмотр выписки",
                    "Үзіндіні алдын ала қарау"),
            new Message(
                    "Back",
                    "Назад",
                    "Артқа"),
            new Message(
                    "Client:",
                    "Клиент:",
                    "Клиент:"),
            new Message(
                    "Currency:",
                    "Валюта:",
                    "Валюта:"),
            new Message(
                    "Account:",
                    "Счёт:",
                    "Шот:"),
            new Message(
                    "Period:",
                    "Период:",
                    "Кезең:"),
            new Message(
                    "Educational project. All data is fictional.",
                    "Все данные вымышлены. Учебный проект.",
                    "Оқу жобасы. Барлық деректер ойдан шығарылған."),
            new Message(
                    "Page 1 of 1",
                    "Страница 1 из 1",
                    "1-бет, барлығы 1 бет"),
            new Message(
                    "Search users",
                    "Поиск пользователей",
                    "Пайдаланушыларды іздеу"),
            new Message(
                    "Search by name or email",
                    "Поиск по имени или электронной почте",
                    "Аты немесе электрондық пошта бойынша іздеу"),
            new Message(
                    "Name",
                    "Имя",
                    "Аты"),
            new Message(
                    "Role",
                    "Роль",
                    "Рөлі"),
            new Message(
                    "Action",
                    "Действие",
                    "Әрекет"),
            new Message(
                    "Block",
                    "Заблокировать",
                    "Бұғаттау"),
            new Message(
                    "Unblock",
                    "Разблокировать",
                    "Бұғаттан шығару"),
            new Message(
                    "User blocked",
                    "Пользователь заблокирован",
                    "Пайдаланушы бұғатталды"),
            new Message(
                    "User unblocked",
                    "Пользователь разблокирован",
                    "Пайдаланушы бұғаттан шығарылды"),
            new Message(
                    "Account blocked",
                    "Счёт заблокирован",
                    "Шот бұғатталды"),
            new Message(
                    "Account unblocked",
                    "Счёт разблокирован",
                    "Шот бұғаттан шығарылды"),
            new Message(
                    "Account number",
                    "Номер счёта",
                    "Шот нөмірі"),
            new Message(
                    "Owner",
                    "Владелец",
                    "Иесі"),
            new Message(
                    "Latest transactions",
                    "Последние операции",
                    "Соңғы операциялар"),
            new Message(
                    "Read-only: transactions cannot be edited or deleted",
                    "Только чтение: операции нельзя изменить или удалить",
                    "Тек оқу үшін: операцияларды өзгертуге немесе жоюға болмайды"),
            new Message(
                    "Active",
                    "Активен",
                    "Белсенді"),
            new Message(
                    "Blocked",
                    "Заблокирован",
                    "Бұғатталған"),
            new Message(
                    "Completed",
                    "Выполнено",
                    "Орындалды"),
            new Message(
                    "Failed",
                    "Не выполнено",
                    "Сәтсіз"),
            new Message(
                    "Food",
                    "Еда",
                    "Азық-түлік"),
            new Message(
                    "Transport",
                    "Транспорт",
                    "Көлік"),
            new Message(
                    "Entertainment",
                    "Развлечения",
                    "Ойын-сауық"),
            new Message(
                    "Utilities",
                    "Коммунальные услуги",
                    "Коммуналдық қызметтер"),
            new Message(
                    "Salary",
                    "Зарплата",
                    "Жалақы"),
            new Message(
                    "Freelance",
                    "Фриланс",
                    "Фриланс"),
            new Message(
                    "Other",
                    "Другое",
                    "Басқа"),
            new Message(
                    "Transfer completed",
                    "Перевод выполнен",
                    "Аударым орындалды"),
            new Message(
                    "Deposit completed",
                    "Пополнение выполнено",
                    "Салым жасалды"),
            new Message(
                    "Withdraw completed",
                    "Снятие выполнено",
                    "Ақша шешілді"),
            new Message(
                    "Rename category",
                    "Переименовать категорию",
                    "Санат атауын өзгерту"),
            // Поставщик «Оплатить обучение» и типовые описания операций на главной.
            new Message(
                    "Education",
                    "Образование",
                    "Білім беру"),
            new Message(
                    "Transfer between own accounts",
                    "Перевод между своими счетами",
                    "Өз шоттарым арасындағы аударым"),
            new Message(
                    "Account top up",
                    "Пополнение счёта",
                    "Шотты толықтыру")
    );

    private static final List<Loan> LOANS = List.of(
            new Loan(
                    "Акция на рефинансирование",
                    "Қайта қаржыландыру акциясы",
                    "Refinancing promotion",
                    "9 500 000 ₸",
                    "15–23%",
                    "25,6–35,6%",
                    5,
                    "Для замены действующего кредита по сниженной ставке.",
                    "Қолданыстағы несиені төмен мөлшерлемемен ауыстыру.",
                    "Replace an existing loan at a reduced rate."),
            new Loan(
                    "Кредит без залога",
                    "Кепілсіз несие",
                    "Unsecured loan",
                    "9 500 000 ₸",
                    "17,5–33%",
                    "28,70–45,89%",
                    5,
                    "На личные расходы без залога имущества.",
                    "Мүлікті кепілге қоймай жеке шығындарға.",
                    "For personal expenses without collateral."),
            new Loan(
                    "Потребительский кредит",
                    "Тұтынушылық несие",
                    "Consumer loan",
                    "",
                    "",
                    "",
                    10,
                    "Сумма зависит от дохода. Рассмотрение до пяти дней.",
                    "Сома табысқа байланысты. Қарау мерзімі бес күнге дейін.",
                    "Amount depends on income. Review within five days."),
            new Loan(
                    "Рефинансирование",
                    "Қайта қаржыландыру",
                    "Refinancing",
                    "9 500 000 ₸",
                    "17,5–33%",
                    "28,70–45,89%",
                    5,
                    "Для объединения действующих обязательств в один платёж.",
                    "Бірнеше қарызды бір төлемге біріктіру.",
                    "Combine existing debts into one payment."),
            new Loan(
                    "Ипотека",
                    "Ипотека",
                    "Mortgage",
                    "",
                    "",
                    "",
                    null,
                    "На покупку жилья. Страхование на весь срок.",
                    "Тұрғын үй сатып алуға. Сақтандыру бүкіл мерзімге беріледі.",
                    "For a home purchase, with insurance throughout the term."),
            new Loan(
                    "Рефинансирование ипотеки",
                    "Ипотеканы қайта қаржыландыру",
                    "Mortgage refinancing",
                    "",
                    "",
                    "",
                    20,
                    "Пересмотр срока и ежемесячного платежа по ипотеке.",
                    "Ипотека мерзімі мен ай сайынғы төлемді қайта қарау.",
                    "Adjust the term and monthly mortgage payment."),
            new Loan(
                    "Ипотека 7-20-25",
                    "7-20-25 ипотекасы",
                    "7-20-25 mortgage",
                    "",
                    "7%",
                    "7,24–7,80%",
                    25,
                    "Первоначальный взнос от 20% стоимости жилья.",
                    "Бастапқы жарна тұрғын үй бағасының 20%-ынан бастап.",
                    "Down payment from 20% of the property price."),
            new Loan(
                    "Ипотека на строящееся жильё",
                    "Салынып жатқан тұрғын үй",
                    "New-build mortgage",
                    "",
                    "1,5–18%",
                    "1,51–19,55%",
                    20,
                    "На квартиру в строящемся доме. Взнос от 20%.",
                    "Салынып жатқан үйдегі пәтерге. Жарна 20%-дан бастап.",
                    "For a home under construction. Down payment from 20%."),
            new Loan(
                    "Orda Sale",
                    "Orda Sale",
                    "Orda Sale",
                    "",
                    "",
                    "",
                    null,
                    "Учебная программа покупки жилья из каталога партнёра. Условия зависят от объекта.",
                    "Серіктес каталогынан үй сатып алу бағдарламасы. Шарттар нысанға байланысты.",
                    "Partner-property purchase programme. Terms depend on the property."),
            new Loan(
                    "Цифровой автокредит",
                    "Цифрлық автонесие",
                    "Digital car loan",
                    "30 000 000 ₸",
                    "",
                    "",
                    null,
                    "На покупку автомобиля у дилера.",
                    "Дилерден автомобиль сатып алуға.",
                    "For buying a vehicle from a dealer."),
            new Loan(
                    "Льготный автокредит БРК",
                    "ҚДБ жеңілдетілген автонесиесі",
                    "Development Bank car loan",
                    "10 000 000 ₸",
                    "4%",
                    "4,10–7,50%",
                    7,
                    "На автомобиль отечественного производства.",
                    "Отандық өндірістегі автомобильге.",
                    "For a domestically manufactured car."),
            new Loan(
                    "Льготный автокредит 12,6%",
                    "12,6% жеңілдетілген автонесие",
                    "Preferential car loan 12.6%",
                    "10 000 000 ₸",
                    "12,6%",
                    "13,75–14,50%",
                    7,
                    "Отечественный автомобиль до 15 млн ₸. Взнос от 20%, залог — автомобиль. Комиссий нет. Документы: удостоверение личности и счёт дилера.",
                    "Бағасы 15 млн ₸ дейінгі отандық көлік. Жарна 20%-дан бастап, кепіл — көлік. Комиссия жоқ. Жеке куәлік пен дилер шоты қажет.",
                    "Domestic vehicle up to ₸15 million. Minimum 20% down, secured by the vehicle. No fees. ID and dealer invoice required.")
    );

    @GetMapping("/catalog/bank")
    public Catalog catalog() {
        return new Catalog(MESSAGES, LOANS);
    }
}
