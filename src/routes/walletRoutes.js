const express = require('express');
const router = express.Router();
const walletController = require('../controllers/walletController');

// Transaction endpoints
router.post('/topup', walletController.topUp);
router.post('/bonus', walletController.issueBonus);
router.post('/spend', walletController.spend);

// Query endpoints
router.get('/:accountId/balance', walletController.getBalance);
router.get('/:accountId/transactions', walletController.getTransactions);

module.exports = router;
