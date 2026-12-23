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
# On failure, print the mysql2 error (code and message) and the connection settings in use.
# The password itself is never printed, only whether it is set.
until ATTEMPT="$attempt" node -e "
  const env = process.env;
  const settings = {
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectTimeout: 5000,
    // Same as the application (src/database/database.config.ts): needed by caching_sha2_password.
    allowPublicKeyRetrieval: true,
  };
  const describe = (e) =>
    [e.code, e.errno, e.address && e.address + ':' + e.port, e.sqlMessage || e.message]
      .filter((part) => part !== undefined && part !== '')
      .join(' ');
  require('mysql2/promise')
    .createConnection(settings)
    .then((c) => c.end())
    .then(() => process.exit(0))
    .catch((err) => {
      // With several addresses (IPv4 and IPv6) Node reports one error per address.
      const reasons = Array.isArray(err.errors) && err.errors.length
        ? err.errors.map(describe).join('; ')
        : describe(err);
      console.error(
        'Attempt ' + env.ATTEMPT + ' failed: ' + (reasons || String(err)) +
        ' [host=' + settings.host + ' port=' + settings.port + ' user=' + settings.user +
        ' database=' + settings.database + ' password=' + (settings.password ? 'set' : 'empty') + ']'
      );
      process.exit(1);
    });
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
