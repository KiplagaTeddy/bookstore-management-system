# Bookstore Management System (BMS)

A web-based system for running the daily operations of a single physical bookstore. The backend is a REST API written in TypeScript with Express and SQLite. A React frontend is planned but not yet built.

## Objectives and key features

The full requirements are in [`docs/srs.md`](docs/srs.md) (currently a draft). The system aims to:

- Manage books, stationery, school and office supplies, and their stock.
- Record sales, payments and receipts.
- Manage suppliers, purchase orders and deliveries.
- Control what each user can do, based on their role.
- Keep a record of important actions.

Working today: login, user management, categories, products, stock adjustments with Manager approval, suppliers, purchase orders, goods receipts, cash sales and receipt data. See [Current status](#current-implementation-status) for what is still missing.

## Technology stack

| Part | Technology |
|---|---|
| Runtime | Node.js |
| Web framework | Express 5 |
| Language | TypeScript |
| Database | SQLite, through `better-sqlite3` |
| Authentication | Cookie sessions, `scrypt` password hashing |
| Tests | Node's test runner, run with `tsx` |
| Frontend (planned) | React, TypeScript, Tailwind CSS |

## Prerequisites

- **Node.js 22.9 or newer** (`node -v`).
- **npm** (`npm -v`).
- **The `sqlite3` command-line tool** (`sqlite3 --version`).
- **Git**.

If `npm ci` fails while building `better-sqlite3`, you may also need Python and a C++ compiler.

The commands below are written for Linux or macOS terminals.

## Project structure

```text
bookstore-management-system/
├── backend/
│   ├── src/
│   │   ├── app.ts          Starts the server and mounts the routes
│   │   ├── config/         Database connection
│   │   ├── middleware/     Authentication, permissions, errors
│   │   ├── routes/         API endpoints
│   │   ├── services/       Business logic
│   │   ├── scripts/        create-admin.ts
│   │   └── utils/          Password hashing
│   ├── tests/              Automated tests
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema.sql          Current database structure
│   ├── seed.sql            Permissions and sample data
│   ├── migrations/         Upgrades for older databases
│   └── tests.sql           Manual SQL checks (not part of npm test)
└── docs/                   srs.md holds the requirements
```

## Installation

```bash
git clone https://github.com/KiplagaTeddy/bookstore-management-system.git
cd bookstore-management-system/backend
npm ci
```

Then follow **one** of the next two sections.

- No `database/bookstore.db` file yet: **Fresh database setup**.
- You already have one: **Existing database upgrade**. Do not run the fresh setup on it.

## Fresh database setup

Run these from the **project root** (not `backend/`), once:

```bash
ls database/bookstore.db
```

Continue only if it says the file does not exist.

```bash
sqlite3 -bail database/bookstore.db ".read database/schema.sql"
sqlite3 -bail database/bookstore.db ".read database/seed.sql"
```

- `schema.sql` creates all tables and indexes, and the four roles.
- `seed.sql` adds permissions, role permissions, categories, four sample products and a sample supplier. Run it after `schema.sql`.

**Do not run the migrations on a fresh database.** `schema.sql` already includes their changes. Migration `001` would fail with `duplicate column name`.

Next, [create the first Administrator](#first-administrator).

## Existing database upgrade

`schema.sql` does **not** upgrade an existing database. Use the migrations. Never delete and recreate a database that holds data you want.

Stop the server, then work from the project root.

### 1. Back up

Use a name that does not exist yet, so no earlier backup is overwritten.

```bash
sqlite3 database/bookstore.db ".backup database/bookstore-backup-YYYYMMDD.db"
sqlite3 database/bookstore-backup-YYYYMMDD.db "PRAGMA integrity_check;"
```

The second command should print `ok`.

### 2. Check what is already applied

The project does not record applied migrations, so check the database itself.

Migration 001:

```bash
sqlite3 -readonly database/bookstore.db "SELECT name FROM pragma_table_info('payments') WHERE name='cash_received_minor'; SELECT name FROM pragma_table_info('sale_items') WHERE name='product_name_snapshot';"
```

| Output | Meaning |
|---|---|
| Both names | Applied. **Do not run it again.** |
| Nothing | Not applied. |
| One name | Partly changed. Stop and investigate. |

Migration 002:

```bash
sqlite3 -readonly database/bookstore.db "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('sessions','stock_adjustments');"
```

If both names appear, there is nothing to do. If one or none appears, apply it.

Migration 003:

```bash
sqlite3 -readonly database/bookstore.db "SELECT r.role_name, p.permission_name FROM role_permissions rp JOIN roles r USING (role_id) JOIN permissions p USING (permission_id) WHERE (r.role_name='Administrator' AND p.permission_name IN ('sales.create','sales.cancel','payments.record','returns.process','discounts.approve','refunds.approve','inventory.adjust')) OR (r.role_name='Manager' AND p.permission_name='inventory.manage');"
```

If the only line is `Manager|inventory.manage`, it is applied. Any `Administrator` line, or no `Manager` line, means it still needs to run.

### 3. Apply what is missing, in this order

```bash
sqlite3 -bail database/bookstore.db ".read database/migrations/001_receipt_snapshots.sql"
sqlite3 -bail database/bookstore.db ".read database/migrations/002_missing_tables.sql"
sqlite3 -bail database/bookstore.db ".read database/migrations/003_role_permissions.sql"
```

Always use `-bail`, which stops at the first error.

- **001** adds `payments.cash_received_minor` and `sale_items.product_name_snapshot`. Old sale items receive the product's *current* name. Old payments keep an empty cash-received value. It can only run once.
- **002** creates `sessions` and `stock_adjustments` if they are missing. It is safe to repeat, but it does not repair a table that exists with the wrong columns.
- **003** removes sales and approval permissions from Administrators and gives Managers `inventory.manage`. It is safe to repeat.

### 4. Verify

Repeat the checks in step 2, then:

```bash
sqlite3 -readonly database/bookstore.db "PRAGMA foreign_key_check;"
```

It should print nothing.

## First Administrator

Only needed when the database has no Administrator. Run from `backend/`, after the database is set up.

```bash
export ADMIN_NAME="Your Name"
export ADMIN_EMAIL="you@example.com"
read -rs ADMIN_PASSWORD     # press Enter, type the password, press Enter
export ADMIN_PASSWORD
npx tsx src/scripts/create-admin.ts
unset ADMIN_NAME ADMIN_EMAIL ADMIN_PASSWORD
```

You should see `Administrator created`. Use a password of at least 8 characters; the script does not check this.

This script does **not** read `.env`. It uses `../database/bookstore.db` unless `DATABASE_PATH` is set in your terminal.

The Administrator cannot make sales. To sell, create a Cashier or Manager account: log in as the Administrator and send `POST /api/users`.

```json
{ "fullName": "Cashier Name", "email": "cashier@example.com", "password": "a-strong-password", "roleName": "Cashier" }
```

## Environment variables

The defaults work without a `.env` file. To change them:

```bash
cp .env.example .env    # from backend/
```

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Server port |
| `DATABASE_PATH` | `../database/bookstore.db` | Database file, relative to `backend/` |
| `NODE_ENV` | not set | `production` sends the session cookie over HTTPS only; `test` stops the server from listening |

`ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` are only for the Administrator script. Do not put them in a committed file.

## Running the server

From `backend/`:

```bash
npm run dev
```

The server restarts when source files change. Check it at `http://localhost:3000/api/health`:

```json
{"status":"ok","database":"connected"}
```

This shows the database file opened. It does **not** show that all tables exist.

To experiment without touching your data, run against a copy (from `backend/`):

```bash
sqlite3 ../database/bookstore.db ".backup ../database/bookstore-test.db"
DATABASE_PATH=../database/bookstore-test.db npm run dev
```

## Checks and tests

From `backend/`:

```bash
npm run typecheck
npm test
```

The automated tests cover password hashing only. A passing typecheck does not check the SQL inside the code.

## API overview

Send JSON bodies. Money is in **cents**: `150000` means KSh 1,500.00.

| Method and path | Permission | Purpose |
|---|---|---|
| `GET /api/health` | none | Health check |
| `POST /api/auth/login` | none | `email`, `password` |
| `GET /api/auth/me` | logged in | Current user |
| `POST /api/auth/logout` | none | End the session |
| `GET /api/users` | `users.manage` | List users |
| `POST /api/users` | `users.manage` | `fullName`, `email`, `password`, `roleName` |
| `PATCH /api/users/:id/active` | `users.manage` | `isActive` |
| `GET /api/categories` | logged in | List categories |
| `POST /api/categories` | `categories.manage` | `name`, `description` |
| `GET /api/products?search=` | logged in | List or search active products |
| `POST /api/products` | `products.manage` | `categoryId`, `sku`, `name`, `type`, `priceMinor` |
| `PATCH /api/products/:id` | `products.manage` | `name`, `priceMinor`, `isActive` |
| `GET /api/products/low-stock` | `inventory.reports.view` | Products at or below reorder level |
| `GET /api/products/:id/movements` | `inventory.reports.view` | Stock history |
| `GET /api/adjustments` | `inventory.manage` | List requests |
| `POST /api/adjustments` | `inventory.manage` | `productId`, `quantityChange`, `reason` |
| `PATCH /api/adjustments/:id` | `inventory.adjust` and Manager role | `decision`: `approved` or `rejected` |
| `GET /api/suppliers` | `suppliers.manage` | List suppliers |
| `POST /api/suppliers` | `suppliers.manage` | `name`, `contactPerson`, `phone`, `email`, `address` |
| `GET /api/purchase-orders` | `purchase_orders.manage` | List orders |
| `POST /api/purchase-orders` | `purchase_orders.manage` | `supplierId`, `items` (`productId`, `quantity`, `unitCostMinor`) |
| `PATCH /api/purchase-orders/:id/submit` | `purchase_orders.manage` | Submit a draft |
| `POST /api/purchase-orders/:id/receipts` | `purchase_orders.manage` and `goods_receipts.record` | `reference`, `items` (`productId`, `quantity`) |
| `POST /api/sales` | `sales.create` and `payments.record` | Cash sale: `items` (`productId`, `quantity`), `receivedMinor`, optional `customerId` and `discountPercent`. A discount also needs `discounts.apply` |
| `GET /api/sales/:id` | `sales.create` | Sale and receipt data |
| `POST /api/discount-requests` | `sales.create` and `discounts.apply` | `items`, `discountPercent`, `reason`, optional `customerId` |
| `GET /api/discount-requests` | `discounts.apply` | Managers see all requests, others their own |
| `PATCH /api/discount-requests/:id` | `discounts.approve` and Manager role | `decision`: `approved` or `rejected` |
| `POST /api/discount-requests/:id/complete` | `sales.create` and `discounts.apply` | `receivedMinor` |
| `GET /api/customers?search=` | `customers.manage` | List or search by name, phone or email |
| `POST /api/customers` | `customers.manage` | `fullName`, optional `phone`, `email` |
| `PATCH /api/customers/:id` | `customers.manage` | `fullName`, `phone`, `email`; omitted fields are unchanged |
| `GET /api/settings/discount-limit` | `system.configure` | Current limit |
| `PUT /api/settings/discount-limit` | `system.configure` | `percent`, a whole number from 0 to 100 |

Product `type` is `book`, `stationery`, `school_supply` or `office_supply`.

Example cash sale:

```json
{ "items": [{ "productId": 1, "quantity": 2 }], "receivedMinor": 300000 }
```
## Discounts above the limit

A cash sale accepts `discountPercent` up to the limit set by an Administrator. A higher discount needs approval:

1. A Cashier or Manager submits a request with a reason.
2. A different Manager approves or rejects it within 24 hours.
3. The original requester completes the approved sale within 24 hours of approval.

The limit starts at 0%, applies to Managers as well as Cashiers, and changes to it are audited. Completed sales keep their stored amounts when it changes.

No stock is reserved and no payment is recorded before completion. Stock, product availability and prices are checked again then; a changed price needs a new request. The approved cart cannot be edited. Times are in UTC.

These endpoints need migration `005`. A fresh database from `schema.sql` already includes it. They have not yet been tested against a running server.

## Authentication and roles

Logging in sets an HTTP-only `session` cookie that lasts 8 hours. Postman sends it automatically on later requests. The backend checks permissions on protected routes.

Main permissions from `seed.sql`, for the features built so far:

| Permission | Administrator | Manager | Cashier | Inventory Staff |
|---|---|---|---|---|
| `users.manage` | Yes | | | |
| `products.manage`, `categories.manage` | Yes | | | Yes |
| `inventory.manage` | Yes | Yes | | Yes |
| `inventory.adjust` | | Yes | | |
| `inventory.reports.view` | Yes | Yes | | |
| `suppliers.manage`, `purchase_orders.manage`, `goods_receipts.record` | Yes | Yes | | Yes |
| `sales.create`, `payments.record` | | Yes | Yes | |
| `customers.manage` | Yes | Yes | Yes | |
| `system.configure` | Yes | | | |
| `discounts.apply` | | Yes | Yes | |
| `discounts.approve` | | Yes | | |

Administrators can submit stock adjustment requests but cannot approve them.

Only a user with the **Manager** role can review a stock adjustment, and nobody can review their own request. Testing that flow needs at least two users. Add users with `POST /api/users`.

## Current implementation status

**Built:** the endpoints listed above. Cash sales save the cash received and the product name, so receipts keep the old name after a rename.

**Not built yet:** frontend, M-Pesa, returns, refunds, sale cancellation and reports.

Cash sales were tested by hand on a database copy: a valid sale, insufficient cash, excessive quantity and a product rename.

## Known limitations and upcoming work

- An Administrator can create a Manager account, log in as it and approve stock adjustments or discounts. Account creation is audited, but the system cannot tell who is using an account.
- There is no permission yet for approving returns.
- `docs/srs.md` does not yet reflect the latest role decisions.
- Seeded stock has no matching stock movements.
- No login-attempt limit and no login audit entries.
- Creating a category or requesting an adjustment is not audit logged.
- Delivery note references must be unique across all suppliers.
- Any user who can create sales can view any sale.
- A sale totalling zero is rejected.
- Migrations are tracked by hand.
- Automated test coverage is very small.
- Other than the SRS, the files in `docs/` are empty.

**Decisions still open:** how M-Pesa payments are confirmed, and whether tax is in scope.
