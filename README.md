# Banking Simulator

Educational banking and personal finance simulator built as a Java Programming exam project.
No real financial systems or real payment data are used.

## Features
- Registration and login (roles: Customer, Admin)
- Virtual accounts for each client
- Deposits, withdrawals and transfers between accounts
- Atomic transfers (@Transactional, BigDecimal)
- Transaction history with search by type, date and amount
- Expense categories and budget limits
- Monthly income and expense reports

## Tech stack
Java 21, Maven, Spring Boot, Spring Security, Spring Data JPA, MySQL,
HTML/CSS/JavaScript, JUnit 5

## How to run
1. Install Java 21 and MySQL (Maven is not required — use the wrapper)
2. Create a database: `banking_simulator`
3. Put the MySQL password in `src/main/resources/application-local.properties`
   (`spring.datasource.password=...`, the file is gitignored) or in the `DB_PASSWORD` environment variable
4. Run: `.\mvnw.cmd spring-boot:run` (Windows) or `./mvnw spring-boot:run`
5. Open: http://localhost:8080

## API endpoints
All `/api/**` endpoints except login and registration require an authenticated session.
Admin endpoints additionally require the `ADMIN` role.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Register a new customer |
| POST | `/api/auth/login` | Log in and create a session |
| POST | `/api/auth/logout` | Invalidate the session |
| GET | `/api/auth/me` | Current user |
| GET/POST | `/api/accounts` | List own accounts / create an account |
| GET | `/api/transactions?accountId={id}` | Account transaction history |
| POST | `/api/transactions/deposit` | Deposit to own account |
| POST | `/api/transactions/withdraw` | Withdraw from own account |
| POST | `/api/transactions/transfer` | Atomic transfer between own accounts |
| GET/POST | `/api/categories` | List / add categories |
| DELETE | `/api/categories/{id}` | Delete a category |
| GET/PUT | `/api/budget?month=YYYY-MM` | Get / save monthly budget limits |
| GET | `/api/reports/monthly?accountId={id}&month=YYYY-MM` | Monthly income and expenses |
| GET | `/api/statements?accountId={id}&from=YYYY-MM-DD&to=YYYY-MM-DD` | Account statement |
| GET | `/api/admin/summary` | Counts of users, accounts and transactions |
| GET | `/api/admin/users` | Users list |
| GET | `/api/admin/accounts` | All accounts |
| GET | `/api/admin/transactions` | Latest transactions |
| POST | `/api/admin/accounts/{id}/block` | Block an account |
| POST | `/api/admin/accounts/{id}/unblock` | Unblock an account |

## Database
![ER diagram](er-diagram.png)

## Tests
Run: `.\mvnw.cmd test` (Windows) or `./mvnw test`

## UI mockups
![Login](1%20Login.png)
![Register](1a%20Register.png)
![Accounts](2%20Accounts.png)
![New Account Dialog](2a%20New%20Account%20Dialog.png)
![Deposit Withdraw Dialog](2b%20Deposit%20Withdraw%20Dialog.png)
![Transfer and History](3%20Transfer%20and%20History.png)
![Monthly Report](4%20Monthly%20Report.png)
![Budget and Categories](5%20Budget%20and%20Categories.png)
![Admin Panel](6%20Admin%20Panel.png)
![Statement](7%20Statement.png)
![Statement PDF Preview](7a%20Statement%20PDF%20Preview.png)

## Roles
- Customer: own accounts, transfers, history, budget limits, reports
- Admin: view all users and accounts

## Authors
Rustem Aitbay, Urgesh Sarbinaz, Zharasbai Nunbek
