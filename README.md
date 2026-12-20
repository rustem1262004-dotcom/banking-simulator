# ORDA Digital — Banking Simulator

Учебный цифровой банк (экзаменационный проект по Java). Реальные финансовые системы и платёжные данные
не используются, все деньги, карты и номера вымышленные.

## Возможности
- Регистрация и вход по email, роли `CUSTOMER` и `ADMIN`
- Счета в KZT/USD/EUR, у каждого счёта виртуальная карта
- Пополнение, снятие, переводы пятью способами (между своими счетами, по телефону, по карте, по номеру счёта, в другой банк с комиссией)
- Карты: заморозка и дневной лимит, проверка **на сервере** при снятии, переводах и платежах
- Платежи услуг, категории расходов, месячные лимиты бюджета, аналитика расходов (переводы между своими счетами и накопления расходом не считаются)
- Накопления: вклады (гибкий и срочные) и копилки с целью; деньги между счётом и накоплением двигаются в одной транзакции БД
- Все суммы — `BigDecimal` / `DECIMAL(19,2)`, переводы и операции с накоплениями — `@Transactional`

Разделы на мок-данных (хранятся в браузере, в БД не пишутся): кредиты, оплата обучения, бонусы.
Скрыты из меню (моки): инвестиции, безопасность, ИИ-помощник, поддержка, админ-панель и аналитика-аудит.

## Технологии
Java 21, Maven Wrapper, Spring Boot, Spring Security (сессии), Spring Data JPA, MySQL (H2 в тестах),
HTML/CSS/JavaScript (ES-модули, без сборки), JUnit 5

## Запуск
1. Установите Java 21 и MySQL (Maven ставить не нужно — есть wrapper).
2. Создайте базу `banking_simulator`.
3. Пароль MySQL — в `src/main/resources/application-local.properties`
   (`spring.datasource.password=...`, файл в `.gitignore`) или в переменной окружения `DB_PASSWORD`.
4. Запуск: `.\mvnw.cmd spring-boot:run` (Windows) или `./mvnw spring-boot:run`.
5. Откройте http://localhost:8080 — таблицы создаст Hibernate (`ddl-auto=update`).

Тесты (не трогают рабочую MySQL, используют H2 в памяти): `.\mvnw.cmd test`

## Демо-вход
| Email | Пароль | Что внутри |
| --- | --- | --- |
| `demo@orda.kz` | `Orda2026!demo` | несколько счетов, карты, категории, лимиты бюджета, история операций, вклад и копилка |

Данные демо-клиента вымышленные. Новых клиентов можно зарегистрировать на странице входа (пароль от 8 символов).

## API
Все `/api/**` требуют авторизованной сессии, кроме регистрации и входа. `/api/admin/**` — только роль `ADMIN`.
Ошибки приходят как `{"error": "..."}` (400 — неверные данные или бизнес-правило, 401 — нет сессии, 403 — чужой объект).

| Метод | Endpoint | Описание |
| --- | --- | --- |
| POST | `/api/auth/register` | Регистрация `{email, password, fullName, language}` |
| POST | `/api/auth/login` | Вход `{email, password}` |
| POST | `/api/auth/logout` | Выход |
| GET | `/api/auth/me` | Текущий пользователь |
| PUT | `/api/auth/language` · `/api/auth/profile` | Язык интерфейса · имя профиля `{fullName}` |
| GET / POST | `/api/accounts` | Свои счета / открыть счёт (вместе с картой) |
| GET | `/api/accounts/summary` | Общий баланс в ₸: счета в USD/EUR пересчитывает сервер по живому курсу, при недоступности источника — по справочному (`fx.usd-kzt`, `fx.eur-kzt`) |
| GET | `/api/transactions?accountId=` | История операций счёта |
| POST | `/api/transactions/deposit` · `/withdraw` | Пополнение · снятие (с категорией) |
| POST | `/api/transactions/transfer` · `/transfer/recipient` | Перевод между счетами · по номеру счёта |
| POST | `/api/transfers` | Перевод любым из 5 способов (комиссия считается на сервере) |
| GET | `/api/transfers/fee` · `/tariffs` · `/recent` | Расчёт комиссии · тарифы · недавние получатели |
| GET | `/api/transfers/international/countries` · `/quote` | Страны и тарифы · курс, комиссия и сумма получателя (считает сервер) |
| POST | `/api/transfers/international` | Международный перевод (SWIFT / Visa Direct), списание в одной транзакции; статус PENDING → COMPLETED |
| GET | `/api/cards` | Карты клиента (последние 4 цифры, статус, лимит, потрачено сегодня) |
| PUT | `/api/cards/{id}/status` | Заморозка / разморозка `{"status":"FROZEN"\|"ACTIVE"}` |
| PUT | `/api/cards/{id}/limit` | Дневной лимит `{"dailyLimit":"50000.00"}` |
| GET / POST | `/api/categories` · PUT / DELETE `/api/categories/{id}` | Категории |
| GET / PUT | `/api/budget?month=YYYY-MM` | Лимиты бюджета и траты за месяц |
| GET | `/api/reports/monthly?accountId=&month=YYYY-MM` | Доходы и расходы за месяц |
| GET | `/api/statements?accountId=&from=&to=` | Выписка по счёту |
| GET | `/api/deposits/products` | Каталог вкладов |
| GET / POST | `/api/deposits` | Мои вклады / открыть вклад `{productId, sourceAccountId, amount, termMonths}` |
| POST | `/api/deposits/{id}/top-up` · `/withdraw` | Пополнить со счёта / вывести на счёт `{accountId, amount}` |
| GET / POST | `/api/savings/goals` | Копилки / создать `{title, category, targetAmount}` |
| POST | `/api/savings/goals/{id}/top-up` · `/withdraw` | Пополнить / вывести `{accountId, amount}` |
| GET | `/api/security` | Страница «Защита»: настройки ORDA Shield, журнал событий, активные сессии |
| PUT | `/api/security/settings` | PIN (4 цифры, хранится хэшем), 2FA, порог подтверждения, автоблокировка, запрет международных и интернет-платежей |
| POST | `/api/security/pin/verify` · `/password` · `/otp` | Проверка PIN (блокировка после 5 ошибок) · смена пароля · выдача одноразового кода 2FA |
| POST | `/api/security/events` · `/sessions/terminate-others` | Запись события · завершить остальные сессии |
| GET / POST | `/api/support/tickets` | Мои обращения (с перепиской `messages`) / создать `{topic, message}` |
| POST | `/api/support/tickets/{id}/messages` | Клиент дописывает сообщение в своё незакрытое обращение |
| GET | `/api/admin/support/tickets` · POST `/{id}/reply` · `/{id}/close` | Админ: все обращения, ответ, закрытие |
| GET | `/api/admin/dashboard` · `/security-events` | Админ: показатели (ликвидность в ₸ по серверному курсу), операции, клиенты, карты, поток денег по 6 месяцам (`flow`: пополнения и списания, график на странице admin) · журнал событий всех клиентов |
| POST / PUT | `/api/admin/cards/{id}/block` · `/unblock` · PUT `/limit` | Админ: блокировка карты (клиент сам не снимет), дневной лимит |
| POST | `/api/admin/users/unlock-logins` · `/users/{id}/block` · `/unblock` | Админ: снять блокировку входа · заблокировать / разблокировать клиента |
| GET | `/api/ai-models` | Какая модель отвечает: OpenRouter (если задан ключ) или локальный движок ORDA AI |
| POST | `/api/payments` | Платёж за услугу `{accountId, providerId, requisite, amount, expenseCategoryId}`: комиссию (0,5 %, мин. 100 ₸ у ж/д и штрафов) считает сервер, платёж и комиссия — одна транзакция |
| GET / POST | `/api/payment-templates` | Шаблоны платежей (до 8, без дублей) |
| GET | `/api/credits/programs` · `/summary` · `/credits` | Каталог программ (ставки и лимиты на сервере) · сводка долга · мои кредиты |
| POST | `/api/credits/apply` · `/api/credits/{id}/pay` | Заявка `{programId, amount, months, accountId}` с аннуитетом и зачислением на счёт · платёж или полное погашение `{accountId, full}` |
| GET / POST | `/api/education/contracts` · `/{id}/pay` | Договоры обучения (два демо-договора создаются при первом открытии) · оплата со счёта |
| GET / PUT / POST | `/api/bonuses` · `/categories/{id}/toggle` · `/redeem` | Бонусный счёт, выбор категорий кэшбэка, обмен 1:1 на деньги |
| GET / PUT / DELETE | `/api/notifications` · `/read-all` | Уведомления клиента (создаёт сервер) |
| POST | `/api/ai-assistant` | Вопрос ИИ-помощнику: ответ строится на сервере по данным клиента из БД (счета, расходы месяца, бюджет, накопления, портфель, карты, настройки Shield); контекст из браузера игнорируется, внешних сервисов нет |
| — | настройка ИИ | Ключ OpenRouter — переменная окружения `OPENROUTER_API_KEY` (либо `ai.openrouter.api-key=...` в `application-local.properties`, файл в gitignore); модель — `ai.openrouter.model` (по умолчанию `openai/gpt-4o-mini`). Ключ хранится только на сервере; модели уходят суммы и категории без ФИО, email и номеров счетов. Без ключа или при ошибке отвечает локальный движок |
| GET | `/api/live-market` (без входа) | Курсы валют: Нацбанк РК (официальный, RSS) → запасной ExchangeRate (open.er-api.com) → учебные курсы, если оба недоступны; кэш `market.live.cache-seconds` (10 с); ключи не нужны, браузер внешние сайты не вызывает. Поля `ratesLive`/`ratesSource` говорят, откуда курс. Акции всегда учебные (`stocksNote`). Курсы из этого источника используются при обмене валют, пополнении инвестсчёта, расчёте международных переводов и пересчёте общего баланса (при недоступности — справочные) |
| GET | `/api/market` (без входа) | То же табло в форме состояния инвестсчёта (для совместимости) |
| GET | `/api/invest` · `/quotes` | Инвестиционный счёт: остатки KZT/USD/EUR, курсы, котировки, портфель, история |
| POST | `/api/invest/deposit` · `/exchange` · `/trade` | Пополнение со счёта банка · обмен валют · покупка/продажа акций (всё в @Transactional, цены и курсы — сервер) |
| GET | `/api/admin/summary` · `/users` · `/accounts` · `/transactions` | Админ: сводка и списки |
| POST | `/api/admin/accounts/{id}/block` · `/unblock`, `/users/{id}/block` · `/unblock` | Админ: блокировка |

## Схема БД
23 таблицы. Подробная диаграмма — в [docs/er-diagram.md](docs/er-diagram.md).

```mermaid
erDiagram
    users ||--o{ accounts : владеет
    accounts ||--o| cards : "имеет карту (status, daily_limit)"
    users ||--o{ deposits : "вклады"
    users ||--o{ savings_goals : "копилки"
    users ||--o{ budget_limits : "лимиты"
    categories ||--o{ budget_limits : ""
    accounts |o--o{ transactions : "from / to"
    categories |o--o{ transactions : ""
```

| Таблица | Назначение | Ключевые поля |
| --- | --- | --- |
| `users` | клиенты и админы | `email` (уникален), `password_hash` (BCrypt), `role`, `phone`, `active`, `failed_login_attempts`, `locked_until` (блокировка входа после 5 неверных паролей на 15 мин) |
| `accounts` | счета | `user_id` → users, `number`, `currency`, `balance DECIMAL(19,2)`, `active` |
| `cards` | виртуальные карты | `account_id` → accounts (1:1), `number`, `expiry`, **`status`** (ACTIVE/FROZEN/BLOCKED), **`daily_limit DECIMAL(19,2)`** |
| `categories` | категории доходов/расходов | `name`, `type` |
| `budget_limits` | лимиты на месяц | `user_id`, `category_id`, `month`, `limit_amount DECIMAL(19,2)` |
| `transactions` | все операции | `from_account_id`, `to_account_id`, `type`, `amount DECIMAL(19,2)`, `status` (COMPLETED/PENDING/FAILED), `fee`, `country`, `foreign_currency`, `foreign_amount`, `fx_rate`, `rail`, `created_at` |
| `security_settings` | ORDA Shield клиента | `user_id` → users (ON DELETE CASCADE), `pin_hash`, `two_factor_enabled`, `two_factor_threshold DECIMAL(19,2)`, `block_international`, `block_online_payments`, `otp_hash`, `otp_expires_at` |
| `security_events` | журнал входов и событий | `user_id` → users (CASCADE), `type`, `title`, `details`, `level` (INFO/OK/WARN), `ip`, `created_at` |
| `user_sessions` | активные веб-сессии | `id` (id HTTP-сессии), `user_id` → users (CASCADE), `device`, `ip`, `last_seen_at`, `revoked` |
| `support_tickets` | обращения в поддержку | `user_id` → users (CASCADE), `code` (SUP-000123), `topic`, `message`, `status` (OPEN/ANSWERED/CLOSED), `answer` (последний ответ, для совместимости), `created_at` |
| `ticket_messages` | переписка по обращению | `ticket_id` → support_tickets (CASCADE), `author_role` (CLIENT/ADMIN), `text`, `created_at`. Старые `message`/`answer` переносятся сюда автоматически при запуске (`TicketMessageMigration`) |
| `stock_quotes` | учебные котировки | `symbol`, `price DECIMAL(19,2)`, `prev_close`, `history` |
| `invest_balances` | остатки инвестсчёта | `user_id` → users (CASCADE), `currency`, `balance DECIMAL(19,2)`, уникально (user, currency) |
| `stock_holdings` | портфель | `user_id` → users (CASCADE), `symbol`, `quantity`, `avg_price DECIMAL(19,2)` |
| `invest_operations` | история инвестсчёта | `user_id` → users (CASCADE), `type` (DEPOSIT/BUY/SELL/EXCHANGE), `amount DECIMAL(19,2)`, `currency` |
| `notifications` | уведомления | `user_id` → users (CASCADE), `type`, `title`, `message`, `amount DECIMAL(19,2)`, `smart_key` (защита от дублей), `is_read` |
| `credits` | кредиты | `user_id` → users (CASCADE), `program_name`, `rate`, `principal`, `remaining_debt`, `monthly_payment` (DECIMAL(19,2)), `months_total`, `months_paid`, `status`, `next_payment_date` |
| `education_contracts` | договоры обучения | `user_id` → users (CASCADE), `contract_number` (уникален), `total_fee`, `paid_amount` (DECIMAL(19,2)), `due_date` |
| `bonus_entries` | бонусный счёт (баланс = сумма записей) | `user_id` → users (CASCADE), `amount DECIMAL(19,2)` (+начисление / −обмен), `reason` |
| `bonus_choices` | выбранные категории кэшбэка | `user_id` → users (CASCADE), `category_code`, уникально (user, category) |
| `payment_templates` | шаблоны платежей | `user_id` → users (CASCADE), `provider_id`, `requisite`, `amount DECIMAL(19,2)` |
| `deposits` | вклады | `user_id` → users (ON DELETE CASCADE), `product_id`, `balance DECIMAL(19,2)`, `annual_rate`, `term_months` |
| `savings_goals` | копилки | `user_id` → users (ON DELETE CASCADE), `title`, `target_amount`, `saved_amount` (DECIMAL(19,2)) |

## Страница → эндпоинт → таблица БД

| Страница | Эндпоинты | Таблицы |
| --- | --- | --- |
| `login.html` | `POST /api/auth/login` · `/register`, `GET /api/live-market` | `users`, `user_sessions`, `security_events` |
| `index.html` / `home.html` | `GET /api/accounts` · `/transactions` · `/cards` · `/reports/monthly` · `/credits/summary` · `/notifications` · `/live-market` | `accounts`, `transactions`, `cards`, `categories`, `credits`, `notifications` |
| `cards.html` | `/api/cards`, `PUT /{id}/status` · `/limit` | `cards`, `accounts` |
| `history.html` | `GET /api/transactions`, `/statements` | `transactions`, `accounts` |
| `transfers.html` | `/api/transfers` (+`/international`, `/quote`, `/tariffs`), `/api/security/otp` | `transactions`, `accounts`, `security_settings` |
| `payments.html` | `POST /api/payments`, `/api/payment-templates`, `/api/categories` | `transactions`, `payment_templates`, `bonus_entries`, `notifications` |
| `savings.html` | `/api/deposits`, `/api/savings/goals` | `deposits`, `savings_goals`, `accounts`, `transactions` |
| `limits.html` | `/api/budget`, `/api/categories`, `/api/cards` | `budget_limits`, `categories`, `transactions`, `cards` |
| `credits.html` | `/api/credits/*`, `/api/accounts` | `credits`, `accounts`, `transactions`, `notifications` |
| `education.html` | `/api/education/contracts`, `/{id}/pay` | `education_contracts`, `transactions`, `bonus_entries` |
| `bonuses.html` | `/api/bonuses`, `/categories/{id}/toggle`, `/redeem` | `bonus_entries`, `bonus_choices`, `accounts`, `transactions` |
| `invest.html` | `/api/invest/*`, `/api/live-market` | `invest_balances`, `stock_holdings`, `invest_operations`, `stock_quotes`, `accounts`, `transactions` |
| `analytics.html` | `/api/accounts`, `/transactions`, `/categories`, `/deposits`, `/savings/goals`, `/credits`, `/invest`, `/ai-assistant` | `transactions`, `categories`, `deposits`, `savings_goals`, `credits`, `stock_holdings`, `invest_balances` |
| `security.html` | `/api/security/*` | `security_settings`, `security_events`, `user_sessions` |
| `support.html` | `/api/support/tickets`, `/{id}/messages` | `support_tickets`, `ticket_messages` |
| `settings.html` | `/api/auth/profile` · `/language`, `/api/categories`, `/api/budget` | `users`, `categories`, `budget_limits` |
| `admin.html` (только ADMIN) | `/api/admin/dashboard` · `/security-events` · `/support/tickets` · `/cards/*` · `/users/*` | `users`, `accounts`, `cards`, `transactions`, `security_events`, `support_tickets`, `ticket_messages` |
| ИИ-помощник (все страницы) | `POST /api/ai-assistant` | читает `accounts`, `transactions`, `budget_limits`, `deposits`, `savings_goals`, `stock_holdings`, `cards`, `security_settings` |

В браузере не хранятся деньги, остатки и операции: после входа всё читается с сервера. В `localStorage` остались только тема, язык и выбор модели ИИ.

## Структура проекта
- `src/main/java/.../controller` — REST-контроллеры, `service` — бизнес-логика и транзакции, `entity` / `repository` — JPA
- `src/main/resources/static` — фронтенд (страницы `*.html`, `js/api.js` — единый клиент API, `js/layout.js` — оболочка)
- `src/test` — JUnit 5 на H2 (переводы, откат, пополнение/снятие, лимиты бюджета, заморозка карты, накопления, отчёты)

## Авторы
Rustem Aitbay, Urgesh Sarbinaz, Zharasbai Nunbek
