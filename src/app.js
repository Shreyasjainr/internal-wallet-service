const express = require('express');
const walletRoutes = require('./routes/walletRoutes');

const app = express();

app.use(express.json());

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'wallet-service' });
});

// Wallet routes
app.use('/api/wallet', walletRoutes);

module.exports = app;
