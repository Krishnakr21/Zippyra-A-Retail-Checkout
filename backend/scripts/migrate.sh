#!/usr/bin/env bash
# Applies backend/migrations/*.up.sql to DATABASE_URL. Each file runs once, in its
# own transaction, and is recorded in the schema_migrations table.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL=$(sed -nE 's/^DATABASE_URL=([^[:space:]]+).*/\1/p' .env | tr -d "\"'")
fi
: "${DATABASE_URL:=postgres://zippyra_user:zippyra_password@localhost:5436/zippyra?sslmode=disable}"

db() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

export PGOPTIONS="-c client_min_messages=warning"
db -c 'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())'

applied=0
for file in migrations/*.up.sql; do
  name=$(basename "$file" .up.sql)
  [ -z "$(db -Atc "SELECT 1 FROM schema_migrations WHERE name = '$name'")" ] || continue
  db --single-transaction -f "$file" -c "INSERT INTO schema_migrations (name) VALUES ('$name')" >/dev/null
  echo "applied $name"
  applied=$((applied + 1))
done
echo "Database is up to date ($applied applied)."
