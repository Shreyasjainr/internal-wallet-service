const walletService = require('../services/walletService');

function validateRequest(body, res) {
  const { accountId, assetType, amount } = body;
  if (!accountId || !assetType || !amount) {
    res.status(400).json({ error: 'accountId, assetType, and amount are required' });
    return false;
  }
  if (typeof amount !== 'number' || amount <= 0) {
    res.status(400).json({ error: 'amount must be a positive number' });
    return false;
  }
  return true;
}

async function topUp(req, res) {
  if (!validateRequest(req.body, res)) return;

  try {
    const result = await walletService.topUp({
      accountId: req.body.accountId,
      assetType: req.body.assetType,
      amount: req.body.amount,
      description: req.body.description,
      idempotencyKey: req.headers['idempotency-key'],
    });

    const status = result.duplicate ? 200 : 201;
    res.status(status).json({
      success: true,
      duplicate: result.duplicate,
      transaction: result.transaction,
    });
  } catch (err) {
    handleError(err, res);
  }
}

async function issueBonus(req, res) {
  if (!validateRequest(req.body, res)) return;

  try {
    const result = await walletService.issueBonus({
      accountId: req.body.accountId,
      assetType: req.body.assetType,
      amount: req.body.amount,
      description: req.body.description,
      idempotencyKey: req.headers['idempotency-key'],
    });

    const status = result.duplicate ? 200 : 201;
    res.status(status).json({
      success: true,
      duplicate: result.duplicate,
      transaction: result.transaction,
    });
  } catch (err) {
    handleError(err, res);
  }
}

async function spend(req, res) {
  if (!validateRequest(req.body, res)) return;

  try {
    const result = await walletService.spend({
      accountId: req.body.accountId,
      assetType: req.body.assetType,
      amount: req.body.amount,
      description: req.body.description,
      idempotencyKey: req.headers['idempotency-key'],
    });

    const status = result.duplicate ? 200 : 201;
    res.status(status).json({
      success: true,
      duplicate: result.duplicate,
      transaction: result.transaction,
    });
  } catch (err) {
    handleError(err, res);
  }
}

async function getBalance(req, res) {
  try {
    const accountId = parseInt(req.params.accountId, 10);
    if (isNaN(accountId)) {
      return res.status(400).json({ error: 'Invalid accountId' });
    }

    const balances = await walletService.getBalances(accountId);
    if (balances.length === 0) {
      return res.status(404).json({ error: 'No wallets found for this account' });
    }

    res.json({ accountId, balances });
  } catch (err) {
    handleError(err, res);
  }
}

async function getTransactions(req, res) {
  try {
    const accountId = parseInt(req.params.accountId, 10);
    if (isNaN(accountId)) {
      return res.status(400).json({ error: 'Invalid accountId' });
    }

    const transactions = await walletService.getTransactions(accountId);
    res.json({ accountId, transactions });
  } catch (err) {
    handleError(err, res);
  }
}

function handleError(err, res) {
  if (err.message.includes('Insufficient balance')) {
    return res.status(400).json({ error: err.message });
  }
  if (err.message.includes('Could not find') || err.message.includes('Could not resolve')) {
    return res.status(404).json({ error: err.message });
  }
  console.error('Wallet error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
}

module.exports = { topUp, issueBonus, spend, getBalance, getTransactions };
