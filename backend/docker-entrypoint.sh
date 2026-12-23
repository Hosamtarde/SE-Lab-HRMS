#!/bin/sh
# Entrypoint of the production image:
#   1. wait until the database accepts connections,
#   2. run the pending migrations (compiled code),
#   3. run the seed only when RUN_SEED=true,
#   4. start the API (exec, so signals reach node).
set -e

DB_WAIT_RETRIES="${DB_WAIT_RETRIES:-30}"
DB_WAIT_INTERVAL="${DB_WAIT_INTERVAL:-2}"

echo "Waiting for the database at ${DB_HOST}:${DB_PORT:-3306} ..."
attempt=1
until node -e "
  require('mysql2/promise')
    .createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectTimeout: 5000,
    })
    .then((c) => c.end())
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
"; do
  if [ "$attempt" -ge "$DB_WAIT_RETRIES" ]; then
    echo "The database is not reachable after ${attempt} attempts, giving up." >&2
    exit 1
  fi
  echo "Database not ready (attempt ${attempt}/${DB_WAIT_RETRIES}), retrying in ${DB_WAIT_INTERVAL}s ..."
  attempt=$((attempt + 1))
  sleep "$DB_WAIT_INTERVAL"
done
echo "Database is reachable."

echo "Running database migrations ..."
npm run --silent migration:run:prod

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "RUN_SEED=true, running the seed ..."
  node dist/database/seed.js
fi

echo "Starting the API on port ${PORT:-3000} ..."
exec "$@"
