#!/bin/bash
# ============================================
# Wallet Service - Manual Setup Script
# Use this if NOT using Docker
# ============================================

set -e

DB_USER="${DB_USER:-wallet_user}"
DB_PASS="${DB_PASS:-wallet_pass}"
DB_NAME="${DB_NAME:-walletdb}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"

echo "=== Wallet Service Database Setup ==="

# Create database (ignore error if exists)
echo "Creating database '$DB_NAME'..."
PGPASSWORD=$DB_PASS createdb -U $DB_USER -h $DB_HOST -p $DB_PORT $DB_NAME 2>/dev/null || echo "Database already exists, continuing..."

# Run schema
echo "Running schema.sql..."
PGPASSWORD=$DB_PASS psql -U $DB_USER -h $DB_HOST -p $DB_PORT -d $DB_NAME -f db/schema.sql

# Run seed
echo "Running seed.sql..."
PGPASSWORD=$DB_PASS psql -U $DB_USER -h $DB_HOST -p $DB_PORT -d $DB_NAME -f db/seed.sql

echo "=== Setup complete! ==="
echo ""
echo "Start the server with:"
echo "  export DATABASE_URL=postgresql://$DB_USER:$DB_PASS@$DB_HOST:$DB_PORT/$DB_NAME"
echo "  npm install && npm start"
