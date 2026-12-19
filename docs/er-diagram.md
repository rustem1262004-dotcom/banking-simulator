# ER-диаграмма базы данных

Построена по JPA-сущностям (`@Entity`) из `src/main/java/com/bank/bankingsimulator/entity`. Всего 6 таблиц.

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
        VARCHAR status "enum TransactionStatus: COMPLETED, FAILED; NOT NULL"
        VARCHAR description
        DATETIME created_at "NOT NULL"
    }

    users ||--o{ accounts : "владеет"
    accounts ||--o| cards : "имеет виртуальную карту"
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
| `TransactionType` | `DEPOSIT`, `WITHDRAWAL`, `TRANSFER`, `EXTERNAL_TRANSFER`, `FEE` |
| `TransferMethod` | `OWN`, `PHONE`, `CARD`, `ACCOUNT`, `EXTERNAL` |
| `TransactionStatus` | `COMPLETED`, `FAILED` |

## Замечания

- `cards.account_id` уникален, поэтому связь со счётом один к одному: у счёта не больше одной карты.
- В `transactions` внешние ключи `from_account_id`, `to_account_id` и `category_id` необязательны. Пополнение не имеет счёта списания, снятие не имеет счёта зачисления, а перевод в другой банк не имеет счёта зачисления внутри системы.
- `budget_limits` хранит лимит на пару «пользователь и категория» за месяц (`month`, строка вида `YYYY-MM`). Уникальности пары в сущности не объявлено.
- Типы колонок указаны по аннотациям JPA. В MySQL реальные типы определяет Hibernate (`ddl-auto=update`).
