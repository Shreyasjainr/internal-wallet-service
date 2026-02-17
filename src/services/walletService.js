const { v4: uuidv4 } = require('uuid');
const pool = require('../config/db');

/**
 * Executes a wallet transfer within a single ACID transaction.
 * Uses SELECT FOR UPDATE with consistent ordering to prevent deadlocks.
 * Implements idempotency via unique idempotency_key.
 * Records double-entry ledger entries for auditability.
 */
async function executeTransfer({ type, sourceWalletId, destWalletId, assetTypeId, amount, description, idempotencyKey }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Idempotency check — if this key was already processed, return cached result
    if (idempotencyKey) {
      const existing = await client.query(
        'SELECT id, type, amount, status, created_at FROM transactions WHERE idempotency_key = $1',
        [idempotencyKey]
      );
      if (existing.rows.length > 0) {
        await client.query('COMMIT');
        return { duplicate: true, transaction: existing.rows[0] };
      }
    }

    // 2. Lock wallets in consistent order (ascending ID) to prevent deadlocks
    const walletIds = [sourceWalletId, destWalletId].sort((a, b) => a - b);
    const lockedWallets = await client.query(
      'SELECT id, account_id, asset_type_id, balance, version FROM wallets WHERE id = ANY($1) ORDER BY id FOR UPDATE',
      [walletIds]
    );

    if (lockedWallets.rows.length !== 2) {
      await client.query('ROLLBACK');
      throw new Error('One or both wallets not found');
    }

    const sourceWallet = lockedWallets.rows.find(w => w.id === sourceWalletId);
    const destWallet = lockedWallets.rows.find(w => w.id === destWalletId);

    // 3. Verify sufficient balance in source wallet
    if (parseFloat(sourceWallet.balance) < amount) {
      await client.query('ROLLBACK');
      throw new Error(`Insufficient balance. Available: ${sourceWallet.balance}, Requested: ${amount}`);
    }

    // 4. Calculate new balances
    const newSourceBalance = parseFloat(sourceWallet.balance) - amount;
    const newDestBalance = parseFloat(destWallet.balance) + amount;

    // 5. Update source wallet (debit)
    await client.query(
      'UPDATE wallets SET balance = $1, version = version + 1, updated_at = NOW() WHERE id = $2 AND version = $3',
      [newSourceBalance, sourceWalletId, sourceWallet.version]
    );

    // 6. Update destination wallet (credit)
    await client.query(
      'UPDATE wallets SET balance = $1, version = version + 1, updated_at = NOW() WHERE id = $2 AND version = $3',
      [newDestBalance, destWalletId, destWallet.version]
    );

    // 7. Insert transaction record
    const txnId = uuidv4();
    const txnResult = await client.query(
      `INSERT INTO transactions (id, idempotency_key, type, source_wallet_id, destination_wallet_id, asset_type_id, amount, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'completed')
       RETURNING id, type, amount, status, created_at`,
      [txnId, idempotencyKey || null, type, sourceWalletId, destWalletId, assetTypeId, amount, description]
    );

    // 8. Insert double-entry ledger entries
    // Debit entry (source wallet — money goes out)
    await client.query(
      `INSERT INTO ledger_entries (transaction_id, wallet_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'debit', $3, $4)`,
      [txnId, sourceWalletId, amount, newSourceBalance]
    );

    // Credit entry (destination wallet — money comes in)
    await client.query(
      `INSERT INTO ledger_entries (transaction_id, wallet_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'credit', $3, $4)`,
      [txnId, destWalletId, amount, newDestBalance]
    );

    // 9. Commit transaction
    await client.query('COMMIT');

    return { duplicate: false, transaction: txnResult.rows[0] };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Top-up: Treasury → User wallet
 */
async function topUp({ accountId, assetType, amount, description, idempotencyKey }) {
  const wallets = await resolveWallets('Treasury', accountId, assetType);
  return executeTransfer({
    type: 'topup',
    sourceWalletId: wallets.systemWalletId,
    destWalletId: wallets.userWalletId,
    assetTypeId: wallets.assetTypeId,
    amount,
    description: description || 'Wallet top-up',
    idempotencyKey,
  });
}

/**
 * Bonus: Treasury → User wallet (free credits)
 */
async function issueBonus({ accountId, assetType, amount, description, idempotencyKey }) {
  const wallets = await resolveWallets('Treasury', accountId, assetType);
  return executeTransfer({
    type: 'bonus',
    sourceWalletId: wallets.systemWalletId,
    destWalletId: wallets.userWalletId,
    assetTypeId: wallets.assetTypeId,
    amount,
    description: description || 'Bonus credits',
    idempotencyKey,
  });
}

/**
 * Spend: User wallet → Revenue
 */
async function spend({ accountId, assetType, amount, description, idempotencyKey }) {
  const wallets = await resolveWallets('Revenue', accountId, assetType);
  return executeTransfer({
    type: 'purchase',
    sourceWalletId: wallets.userWalletId,
    destWalletId: wallets.systemWalletId,
    assetTypeId: wallets.assetTypeId,
    amount,
    description: description || 'In-app purchase',
    idempotencyKey,
  });
}

/**
 * Get all wallet balances for an account
 */
async function getBalances(accountId) {
  const result = await pool.query(
    `SELECT w.id AS wallet_id, a.name AS account_name, at.name AS asset_type, w.balance, w.updated_at
     FROM wallets w
     JOIN accounts a ON w.account_id = a.id
     JOIN asset_types at ON w.asset_type_id = at.id
     WHERE w.account_id = $1
     ORDER BY at.name`,
    [accountId]
  );
  return result.rows;
}

/**
 * Get transaction history for an account
 */
async function getTransactions(accountId) {
  const result = await pool.query(
    `SELECT t.id, t.type, t.amount, t.description, t.status, t.created_at,
            at.name AS asset_type,
            src_acc.name AS source_account,
            dst_acc.name AS destination_account
     FROM transactions t
     JOIN wallets sw ON t.source_wallet_id = sw.id
     JOIN wallets dw ON t.destination_wallet_id = dw.id
     JOIN accounts src_acc ON sw.account_id = src_acc.id
     JOIN accounts dst_acc ON dw.account_id = dst_acc.id
     JOIN asset_types at ON t.asset_type_id = at.id
     WHERE sw.account_id = $1 OR dw.account_id = $1
     ORDER BY t.created_at DESC`,
    [accountId]
  );
  return result.rows;
}

/**
 * Resolve wallet IDs for a system account and user account + asset type
 */
async function resolveWallets(systemAccountName, userAccountId, assetTypeName) {
  const result = await pool.query(
    `SELECT
       w.id AS wallet_id,
       a.id AS account_id,
       a.name AS account_name,
       a.account_type,
       at.id AS asset_type_id
     FROM wallets w
     JOIN accounts a ON w.account_id = a.id
     JOIN asset_types at ON w.asset_type_id = at.id
     WHERE at.name = $1
       AND (a.id = $2 OR (a.name = $3 AND a.account_type = 'system'))`,
    [assetTypeName, userAccountId, systemAccountName]
  );

  if (result.rows.length < 2) {
    throw new Error(`Could not find wallets for account ${userAccountId} and system account "${systemAccountName}" with asset "${assetTypeName}"`);
  }

  const systemRow = result.rows.find(r => r.account_type === 'system');
  const userRow = result.rows.find(r => r.account_type === 'user');

  if (!systemRow || !userRow) {
    throw new Error('Could not resolve system and user wallets');
  }

  return {
    systemWalletId: systemRow.wallet_id,
    userWalletId: userRow.wallet_id,
    assetTypeId: systemRow.asset_type_id,
  };
}

module.exports = { topUp, issueBonus, spend, getBalances, getTransactions };
