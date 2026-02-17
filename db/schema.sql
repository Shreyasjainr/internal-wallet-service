-- ============================================
-- Internal Wallet Service - Database Schema
-- Double-Entry Ledger Architecture
-- ============================================

-- Asset types (Gold Coins, Diamonds, etc.)
CREATE TABLE IF NOT EXISTS asset_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Accounts (users + system accounts like Treasury/Revenue)
CREATE TABLE IF NOT EXISTS accounts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('user', 'system')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Wallets (one per account per asset type)
CREATE TABLE IF NOT EXISTS wallets (
    id SERIAL PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    asset_type_id INTEGER NOT NULL REFERENCES asset_types(id),
    balance DECIMAL(18, 4) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(account_id, asset_type_id)
);

-- Transactions (each wallet operation)
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(255) UNIQUE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('topup', 'bonus', 'purchase')),
    source_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
    destination_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
    asset_type_id INTEGER NOT NULL REFERENCES asset_types(id),
    amount DECIMAL(18, 4) NOT NULL CHECK (amount > 0),
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Double-entry ledger entries (debit + credit per transaction)
CREATE TABLE IF NOT EXISTS ledger_entries (
    id SERIAL PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transactions(id),
    wallet_id INTEGER NOT NULL REFERENCES wallets(id),
    entry_type VARCHAR(10) NOT NULL CHECK (entry_type IN ('debit', 'credit')),
    amount DECIMAL(18, 4) NOT NULL CHECK (amount > 0),
    balance_after DECIMAL(18, 4) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_wallets_account_id ON wallets(account_id);
CREATE INDEX IF NOT EXISTS idx_wallets_asset_type_id ON wallets(asset_type_id);
CREATE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_transactions_source ON transactions(source_wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_dest ON transactions(destination_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_transaction ON ledger_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_ledger_wallet ON ledger_entries(wallet_id);
