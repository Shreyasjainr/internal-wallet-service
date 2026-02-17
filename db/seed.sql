-- ============================================
-- Internal Wallet Service - Seed Data
-- ============================================

-- 1. Asset Types
INSERT INTO asset_types (name, description) VALUES
    ('Gold Coins', 'Primary in-game currency earned through gameplay'),
    ('Diamonds', 'Premium currency for exclusive items'),
    ('Loyalty Points', 'Reward points earned through engagement')
ON CONFLICT (name) DO NOTHING;

-- 2. System Accounts
INSERT INTO accounts (id, name, account_type) VALUES
    (1, 'Treasury', 'system'),
    (2, 'Revenue', 'system')
ON CONFLICT DO NOTHING;

-- 3. User Accounts
INSERT INTO accounts (id, name, account_type) VALUES
    (3, 'Alice', 'user'),
    (4, 'Bob', 'user')
ON CONFLICT DO NOTHING;

-- Reset sequence to avoid conflicts with future inserts
SELECT setval('accounts_id_seq', (SELECT MAX(id) FROM accounts));

-- 4. Wallets for Treasury (1,000,000 of each asset)
INSERT INTO wallets (account_id, asset_type_id, balance) VALUES
    (1, 1, 1000000.0000),  -- Treasury: Gold Coins
    (1, 2, 1000000.0000),  -- Treasury: Diamonds
    (1, 3, 1000000.0000)   -- Treasury: Loyalty Points
ON CONFLICT (account_id, asset_type_id) DO NOTHING;

-- 5. Wallets for Revenue (starts at 0)
INSERT INTO wallets (account_id, asset_type_id, balance) VALUES
    (2, 1, 0.0000),  -- Revenue: Gold Coins
    (2, 2, 0.0000),  -- Revenue: Diamonds
    (2, 3, 0.0000)   -- Revenue: Loyalty Points
ON CONFLICT (account_id, asset_type_id) DO NOTHING;

-- 6. Wallets for Alice (1000 Gold Coins, 500 Diamonds, 200 Loyalty Points)
INSERT INTO wallets (account_id, asset_type_id, balance) VALUES
    (3, 1, 1000.0000),  -- Alice: Gold Coins
    (3, 2, 500.0000),   -- Alice: Diamonds
    (3, 3, 200.0000)    -- Alice: Loyalty Points
ON CONFLICT (account_id, asset_type_id) DO NOTHING;

-- 7. Wallets for Bob (500 Gold Coins, 200 Diamonds, 100 Loyalty Points)
INSERT INTO wallets (account_id, asset_type_id, balance) VALUES
    (4, 1, 500.0000),  -- Bob: Gold Coins
    (4, 2, 200.0000),  -- Bob: Diamonds
    (4, 3, 100.0000)   -- Bob: Loyalty Points
ON CONFLICT (account_id, asset_type_id) DO NOTHING;
