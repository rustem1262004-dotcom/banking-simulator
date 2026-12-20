# ER-диаграмма базы данных

Построена по JPA-сущностям (`@Entity`) из `src/main/java/com/bank/bankingsimulator/entity`. Всего 8 таблиц.

```mermaid
erDiagram
    users {
        BIGINT id PK
        VARCHAR email UK "NOT NULL"
        VARCHAR password_hash "NOT NULL"
        VARCHAR full_name
        VARCHAR role "enum Role: CUSTOMER, ADMIN; NOT NULL"
        VARCHAR2 language "default en"
        VARCHAR16 phone UK
        BOOLEAN active "NOT NULL, default true"
        INT failed_login_attempts "default 0"
        DATETIME locked_until "блокировка входа"
    }

    accounts {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL"
        VARCHAR number UK "NOT NULL"
        VARCHAR name
        VARCHAR currency
        DECIMAL19_2 balance "NOT NULL, default 0"
        BOOLEAN active "NOT NULL, default true"
    }

    cards {
        BIGINT id PK
        BIGINT account_id FK, UK "NOT NULL"
        VARCHAR16 number UK "NOT NULL"
        VARCHAR5 expiry "MM/YY"
        VARCHAR16 status "enum CardStatus: ACTIVE, FROZEN, BLOCKED (админ); NOT NULL, default ACTIVE"
        DECIMAL19_2 daily_limit "NOT NULL, default 250000.00"
    }

    deposits {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL, ON DELETE CASCADE"
        VARCHAR32 product_id "NOT NULL"
        VARCHAR name "NOT NULL"
        VARCHAR16 number UK "NOT NULL"
        DECIMAL19_2 balance "NOT NULL"
        DECIMAL5_2 annual_rate "NOT NULL"
        INT term_months "nullable"
        BOOLEAN flexible "NOT NULL"
        DATETIME opened_at "NOT NULL"
    }

    savings_goals {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL, ON DELETE CASCADE"
        VARCHAR120 title "NOT NULL"
        VARCHAR64 category
        VARCHAR16 number UK "NOT NULL"
        DECIMAL19_2 target_amount "NOT NULL"
        DECIMAL19_2 saved_amount "NOT NULL"
        DATETIME created_at "NOT NULL"
    }

    categories {
        BIGINT id PK
        VARCHAR name "NOT NULL"
        VARCHAR type "enum CategoryType: INCOME, EXPENSE; NOT NULL"
    }

    budget_limits {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL"
        BIGINT category_id FK "NOT NULL"
        VARCHAR month "NOT NULL"
        DECIMAL19_2 limit_amount "NOT NULL"
    }

    transactions {
        BIGINT id PK
        VARCHAR uuid UK "NOT NULL"
        BIGINT from_account_id FK "nullable"
        BIGINT to_account_id FK "nullable"
        BIGINT category_id FK "nullable"
        VARCHAR32 type "enum TransactionType; NOT NULL"
        VARCHAR16 channel "enum TransferMethod"
        VARCHAR64 counterparty
        DECIMAL19_2 amount "NOT NULL"
        VARCHAR status "enum TransactionStatus: COMPLETED, PENDING, FAILED; NOT NULL"
        VARCHAR description
        DECIMAL19_2 fee "комиссия (международный перевод)"
        CHAR2 country "страна получателя, ISO"
        CHAR3 foreign_currency "USD / EUR"
        DECIMAL19_2 foreign_amount "сумма получателя"
        DECIMAL19_6 fx_rate "курс на момент перевода"
        VARCHAR16 rail "SWIFT / VISA_DIRECT"
        VARCHAR11 swift_bic
        DATETIME created_at "NOT NULL"
    }

    users ||--o{ accounts : "владеет"
    security_settings {
        BIGINT user_id PK "FK users, ON DELETE CASCADE"
        VARCHAR pin_hash "BCrypt"
        BOOLEAN pin_enabled
        BOOLEAN two_factor_enabled
        DECIMAL19_2 two_factor_threshold "порог 2FA"
        INT auto_lock_minutes
        BOOLEAN block_international
        BOOLEAN block_online_payments
        DATETIME password_changed_at
        VARCHAR otp_hash "одноразовый код"
        DATETIME otp_expires_at
    }

    security_events {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL, ON DELETE CASCADE"
        VARCHAR32 type "LOGIN_SUCCESS, LOGIN_FAILED, ACCOUNT_LOCKED, PWD_CHANGED ..."
        VARCHAR title
        VARCHAR details
        VARCHAR8 level "INFO, OK, WARN"
        VARCHAR64 ip
        DATETIME created_at
    }

    user_sessions {
        VARCHAR64 id PK "id HTTP-сессии"
        BIGINT user_id FK "NOT NULL, ON DELETE CASCADE"
        VARCHAR device
        VARCHAR64 ip
        DATETIME last_seen_at
        BOOLEAN revoked
    }

    support_tickets {
        BIGINT id PK
        BIGINT user_id FK "NOT NULL, ON DELETE CASCADE"
        VARCHAR16 code UK "SUP-000123"
        VARCHAR120 topic
        VARCHAR1000 message
        VARCHAR16 status "OPEN, ANSWERED, CLOSED"
        VARCHAR1000 answer
        DATETIME answered_at
        DATETIME created_at
    }

    stock_quotes {
        VARCHAR12 symbol PK
        VARCHAR name
        DECIMAL19_2 price
        DECIMAL19_2 prev_close
        VARCHAR400 history
    }

    invest_balances {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR3 currency "KZT, USD, EUR; UK (user, currency)"
        DECIMAL19_2 balance
    }

    stock_holdings {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR12 symbol "UK (user, symbol)"
        INT quantity
        DECIMAL19_2 avg_price
    }

    invest_operations {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR12 type "DEPOSIT, BUY, SELL, EXCHANGE"
        DECIMAL19_2 amount "со знаком"
        VARCHAR3 currency
        DATETIME created_at
    }

    users ||--o{ invest_balances : "инвестсчёт"
    users ||--o{ stock_holdings : "портфель"
    users ||--o{ invest_operations : "история"
    ticket_messages {
        BIGINT id PK
        BIGINT ticket_id FK "ON DELETE CASCADE"
        VARCHAR8 author_role "CLIENT, ADMIN"
        VARCHAR1000 text
        DATETIME created_at
    }

    notifications {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR8 type "IN, OUT, INFO, WARN"
        VARCHAR title
        VARCHAR message
        DECIMAL19_2 amount
        BOOLEAN is_read
    }

    credits {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR program_name
        DECIMAL6_2 rate
        DECIMAL19_2 principal
        DECIMAL19_2 remaining_debt
        DECIMAL19_2 monthly_payment
        INT months_total
        INT months_paid
        VARCHAR12 status "ACTIVE, PAID"
    }

    education_contracts {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR40 contract_number UK
        DECIMAL19_2 total_fee
        DECIMAL19_2 paid_amount
        DATE due_date
    }

    bonus_entries {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        DECIMAL19_2 amount "+ начисление, - обмен"
        VARCHAR reason
    }

    bonus_choices {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR32 category_code "UK (user, category)"
    }

    payment_templates {
        BIGINT id PK
        BIGINT user_id FK "ON DELETE CASCADE"
        VARCHAR64 provider_id
        VARCHAR64 requisite
        DECIMAL19_2 amount
    }

    users ||--o{ notifications : "уведомления"
    users ||--o{ credits : "кредиты"
    users ||--o{ education_contracts : "договоры"
    users ||--o{ bonus_entries : "бонусы"
    users ||--o{ bonus_choices : "категории кэшбэка"
    users ||--o{ payment_templates : "шаблоны"
    users ||--o{ support_tickets : "обращения"
    support_tickets ||--o{ ticket_messages : "переписка"
    users ||--o| security_settings : "настройки Shield"
    users ||--o{ security_events : "журнал"
    users ||--o{ user_sessions : "сессии"
    accounts ||--o| cards : "имеет виртуальную карту"
    users ||--o{ deposits : "открывает вклады"
    users ||--o{ savings_goals : "копит на цели"
    users ||--o{ budget_limits : "задаёт лимиты"
    categories ||--o{ budget_limits : "ограничивается"
    accounts |o--o{ transactions : "from_account_id (списание)"
    accounts |o--o{ transactions : "to_account_id (зачисление)"
    categories |o--o{ transactions : "категория операции"
```

## Перечисления

| Enum | Значения |
|---|---|
| `Role` | `CUSTOMER`, `ADMIN` |
| `CategoryType` | `INCOME`, `EXPENSE` |
| `TransactionType` | `DEPOSIT`, `WITHDRAWAL`, `TRANSFER`, `EXTERNAL_TRANSFER`, `INTERNATIONAL_TRANSFER`, `FEE`, `SAVINGS`, `INVEST` |
| `CardStatus` | `ACTIVE`, `FROZEN`, `BLOCKED` (блокировка администратором) |
| `TransferMethod` | `OWN`, `PHONE`, `CARD`, `ACCOUNT`, `EXTERNAL` |
| `TransactionStatus` | `COMPLETED`, `FAILED` |

## Замечания

- `cards.account_id` уникален, поэтому связь со счётом один к одному: у счёта не больше одной карты.
- В `transactions` внешние ключи `from_account_id`, `to_account_id` и `category_id` необязательны. Пополнение не имеет счёта списания, снятие не имеет счёта зачисления, а перевод в другой банк не имеет счёта зачисления внутри системы.
- `budget_limits` хранит лимит на пару «пользователь и категория» за месяц (`month`, строка вида `YYYY-MM`). Уникальности пары в сущности не объявлено.
- `SAVINGS` — движение денег между счётом и вкладом/копилкой: задан ровно один из `from_account_id` / `to_account_id`. В отчёты и бюджет такие операции, как и переводы между своими счетами, не попадают.
- Типы колонок указаны по аннотациям JPA. В MySQL реальные типы определяет Hibernate (`ddl-auto=update`).
