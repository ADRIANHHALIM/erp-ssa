#!/usr/bin/env bash
set -euo pipefail

export TZ="Asia/Jakarta"

BACKUP_FILE="${1:-}"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: $0 <path-to-backup.sql.gz|backup.sql.gz.enc>" >&2
  exit 1
fi

POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_USER="${POSTGRES_USER:-ssa_admin}"
SCRATCH_DB="ssa_erp_restore_verify_$(date +%s)"

cleanup() {
  PGPASSWORD="${POSTGRES_PASSWORD:-}" psql \
    -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS \"${SCRATCH_DB}\";" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[restore-test] Creating scratch database ${SCRATCH_DB}..."
PGPASSWORD="${POSTGRES_PASSWORD:-}" psql \
  -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d postgres \
  -c "CREATE DATABASE \"${SCRATCH_DB}\";" >/dev/null

if [[ "$BACKUP_FILE" == *.enc ]]; then
  if [ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
    echo "[restore-test] ERROR: BACKUP_ENCRYPTION_PASSPHRASE is required for .enc archives." >&2
    exit 1
  fi
  openssl enc -aes-256-cbc -pbkdf2 -d \
    -in "$BACKUP_FILE" \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
    | gunzip -c \
    | PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$SCRATCH_DB" >/dev/null
else
  gunzip -c "$BACKUP_FILE" \
    | PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$SCRATCH_DB" >/dev/null
fi

USER_COUNT="$(PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -tAc "SELECT count(*) FROM public.users;" -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$SCRATCH_DB")"
echo "[restore-test] PASS: Verified scratch restore (${SCRATCH_DB}) — public.users count = ${USER_COUNT}"
