#!/usr/bin/env bash
set -euo pipefail

export TZ="Asia/Jakarta"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/ptssa-postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_USER="${POSTGRES_USER:-ssa_admin}"
POSTGRES_DB="${POSTGRES_DB:-ssa_erp}"
TIMESTAMP_WIB="$(date +%Y%m%d-%H%M%S-WIB)"

mkdir -p "$BACKUP_DIR"

DUMP_FILE="${BACKUP_DIR}/${POSTGRES_DB}-${TIMESTAMP_WIB}.sql.gz"
FINAL_FILE="$DUMP_FILE"

echo "[backup] Starting WIB PostgreSQL backup (${TIMESTAMP_WIB})..."
PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dump \
  -h "$POSTGRES_HOST" \
  -p "$POSTGRES_PORT" \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --no-owner \
  --no-acl \
  | gzip -9 > "$DUMP_FILE"

if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
  ENC_FILE="${DUMP_FILE}.enc"
  openssl enc -aes-256-cbc -pbkdf2 -salt \
    -in "$DUMP_FILE" \
    -out "$ENC_FILE" \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE
  rm -f "$DUMP_FILE"
  FINAL_FILE="$ENC_FILE"
  echo "[backup] Encrypted archive created: ${FINAL_FILE}"
else
  echo "[backup] Compressed archive created: ${FINAL_FILE}"
fi

# Offsite 3-2-1 copy hook (MinIO / S3)
if [ -n "${S3_BACKUP_TARGET:-}" ]; then
  if command -v mc >/dev/null 2>&1; then
    mc cp "$FINAL_FILE" "${S3_BACKUP_TARGET}/$(basename "$FINAL_FILE")"
    echo "[backup] Synced offsite copy via mc to ${S3_BACKUP_TARGET}"
  elif command -v aws >/dev/null 2>&1; then
    aws s3 cp "$FINAL_FILE" "${S3_BACKUP_TARGET}/$(basename "$FINAL_FILE")"
    echo "[backup] Synced offsite copy via aws-cli to ${S3_BACKUP_TARGET}"
  else
    echo "[backup] WARNING: S3_BACKUP_TARGET set but neither 'mc' nor 'aws' is installed." >&2
  fi
fi

# Retention cleanup
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name "*.sql.gz" -o -name "*.sql.gz.enc" \) -mtime +"$RETENTION_DAYS" -delete
echo "[backup] Retention cleanup complete (> ${RETENTION_DAYS} days). Done."
