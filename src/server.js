require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Wallet Service running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});
