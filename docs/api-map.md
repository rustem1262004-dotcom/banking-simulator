# Карта API: страница → эндпоинт → таблица БД

Таблица взята из README (17 страниц + ИИ-помощник), в строку `cards.html` добавлен эндпоинт полного номера карты. БД: 23 таблицы.

| Страница | Эндпоинты | Таблицы |
| --- | --- | --- |
| `login.html` | `POST /api/auth/login` · `/register`, `GET /api/live-market` | `users`, `user_sessions`, `security_events` |
| `index.html` / `home.html` | `GET /api/accounts` · `/transactions` · `/cards` · `/reports/monthly` · `/credits/summary` · `/notifications` · `/live-market` | `accounts`, `transactions`, `cards`, `categories`, `credits`, `notifications` |
| `cards.html` | `/api/cards`, `GET /{id}/number` (только владелец), `PUT /{id}/status` · `/limit` | `cards`, `accounts` |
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
