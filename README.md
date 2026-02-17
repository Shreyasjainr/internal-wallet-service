# Internal Wallet Service

A closed-loop virtual currency wallet service for a gaming/loyalty platform. Handles wallet top-ups, bonuses, and in-app purchases with strict data integrity guarantees.

## Tech Stack

| Component | Choice | Rationale |
|-----------|--------|-----------|
| **Runtime** | Node.js + Express | Lightweight, async I/O ideal for high-throughput API services |
| **Database** | PostgreSQL 16 | Gold standard for ACID transactions, row-level locking (`SELECT FOR UPDATE`), and `CHECK` constraints — essential for financial data integrity |
| **Architecture** | Double-entry ledger | Every transaction creates paired debit/credit entries for full auditability |
| **Containerization** | Docker + docker-compose | One command spins up everything — app, database, schema, and seed data |

## Quick Start (Docker — Recommended)

```bash
docker-compose up --build
```

That's it. This single command:
1. Starts a PostgreSQL 16 container
2. Automatically runs `schema.sql` (creates all tables)
3. Automatically runs `seed.sql` (inserts asset types, accounts, wallets)
4. Starts the Node.js API server on **port 3000**

The API is ready at `http://localhost:3000`

### Verify it works:
```bash
curl http://localhost:3000/api/health
# {"status":"ok","service":"wallet-service"}

curl http://localhost:3000/api/wallet/3/balance
# Returns Alice's balances
```

## Manual Setup (Without Docker)

Prerequisites: Node.js 18+ and PostgreSQL installed locally.

```bash
# 1. Create a PostgreSQL user and database
createdb walletdb

# 2. Run schema + seed
psql -d walletdb -f db/schema.sql
psql -d walletdb -f db/seed.sql

# 3. Configure environment
cp .env.example .env
# Edit .env with your PostgreSQL connection string

# 4. Install and start
npm install
npm start
```

Or use the setup script:
```bash
chmod +x setup.sh
./setup.sh
npm install && npm start
```

## API Endpoints

### Transaction Endpoints

All POST endpoints accept an optional `Idempotency-Key` header to prevent duplicate processing.

#### POST `/api/wallet/topup` — Purchase Credits
User buys credits with real money (Treasury → User).

```bash
curl -X POST http://localhost:3000/api/wallet/topup \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: txn-001" \
  -d '{"accountId": 3, "assetType": "Gold Coins", "amount": 100, "description": "Purchased 100 Gold Coins"}'
```

#### POST `/api/wallet/bonus` — Issue Bonus Credits
System gives free credits to a user (Treasury → User).

```bash
curl -X POST http://localhost:3000/api/wallet/bonus \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: bonus-001" \
  -d '{"accountId": 4, "assetType": "Diamonds", "amount": 50, "description": "Referral bonus"}'
```

#### POST `/api/wallet/spend` — Spend Credits
User spends credits on in-app item (User → Revenue).

```bash
curl -X POST http://localhost:3000/api/wallet/spend \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: spend-001" \
  -d '{"accountId": 3, "assetType": "Gold Coins", "amount": 30, "description": "Bought Sword of Flames"}'
```

### Query Endpoints

#### GET `/api/wallet/:accountId/balance` — Get Balances
```bash
curl http://localhost:3000/api/wallet/3/balance
```

#### GET `/api/wallet/:accountId/transactions` — Transaction History
```bash
curl http://localhost:3000/api/wallet/3/transactions
```

## Seed Data

| Account | Type | Gold Coins | Diamonds | Loyalty Points |
|---------|------|-----------|----------|---------------|
| Treasury | System | 1,000,000 | 1,000,000 | 1,000,000 |
| Revenue | System | 0 | 0 | 0 |
| Alice | User | 1,000 | 500 | 200 |
| Bob | User | 500 | 200 | 100 |

## Concurrency Strategy

### Problem
In a high-traffic system, concurrent requests could cause race conditions — e.g., two simultaneous spend requests might both read a balance of 100, both approve a spend of 80, and the balance goes to -60.

### Solution: Pessimistic Locking with Deadlock Avoidance

1. **`SELECT ... FOR UPDATE`**: Every transaction locks the involved wallets at the start of the database transaction. No other transaction can modify these wallets until the lock is released.

2. **Consistent Lock Ordering**: Wallets are always locked in **ascending ID order**. This prevents deadlocks — if Transaction A needs wallets [5, 3] and Transaction B needs wallets [3, 5], both will lock wallet 3 first, then wallet 5. No circular wait is possible.

   ```sql
   SELECT * FROM wallets WHERE id = ANY($1) ORDER BY id FOR UPDATE;
   ```

3. **Database CHECK Constraint**: Even if application logic somehow fails, the database will reject any update that makes `balance < 0`:
   ```sql
   balance DECIMAL(18,4) CHECK (balance >= 0)
   ```

4. **Optimistic Locking (Belt & Suspenders)**: A `version` column is incremented on each update, providing a secondary integrity check.

## Idempotency Strategy

### Problem
Network retries, client bugs, or load balancers can cause the same request to be sent twice. Without idempotency, a user could be charged or credited twice.

### Solution
- Every POST request includes an `Idempotency-Key` header (a unique UUID).
- Inside the database transaction, the service checks if this key already exists.
- If it does: the original result is returned (HTTP 200), and no new transaction is created.
- If it doesn't: the transaction proceeds normally and the key is stored (HTTP 201).
- This check happens **inside** the same `BEGIN/COMMIT` block — there's no window for duplicates.

## Database Architecture: Double-Entry Ledger

Instead of simply incrementing/decrementing a `balance` column, every transaction creates **two ledger entries**:

| Entry | Wallet | Type | Amount | Balance After |
|-------|--------|------|--------|---------------|
| 1 | Treasury (Gold Coins) | debit | 100.00 | 999,900.00 |
| 2 | Alice (Gold Coins) | credit | 100.00 | 1,100.00 |

This provides:
- **Full audit trail**: Every balance change is traceable
- **Reconciliation**: Sum of all credits minus debits for any wallet must equal its current balance
- **Debugging**: If a balance ever seems wrong, the ledger shows exactly what happened

## Stopping the Service

```bash
# Docker
docker-compose down

# Remove data volumes too
docker-compose down -v
```
