#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-./backups/postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || { echo 'BACKUP_RETENTION_DAYS must be a non-negative integer.' >&2; exit 2; }
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="$BACKUP_DIR/castaminofen-$STAMP.dump"
TMP="$BASE.tmp"
ENCRYPTED_TMP="$BASE.age.tmp"
trap 'rm -f "$TMP" "$ENCRYPTED_TMP"' EXIT

pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file "$TMP"
pg_restore --list "$TMP" >/dev/null

if [[ "${NODE_ENV:-development}" == "production" ]]; then
  : "${BACKUP_ENCRYPTION_RECIPIENT:?BACKUP_ENCRYPTION_RECIPIENT is required in Production}"
  command -v age >/dev/null 2>&1 || { echo 'age is required for encrypted Production backups.' >&2; exit 2; }
  age --encrypt --recipient "$BACKUP_ENCRYPTION_RECIPIENT" --output "$ENCRYPTED_TMP" "$TMP"
  mv "$ENCRYPTED_TMP" "$BASE.age"
  rm -f "$TMP"
  FILE="$BASE.age"
else
  mv "$TMP" "$BASE"
  FILE="$BASE"
fi

sha256sum "$FILE" > "$FILE.sha256"
find "$BACKUP_DIR" -type f \( -name 'castaminofen-*.dump' -o -name 'castaminofen-*.dump.age' \) -mtime "+$RETENTION_DAYS" -print -delete
find "$BACKUP_DIR" -type f -name 'castaminofen-*.dump*.sha256' -mtime "+$RETENTION_DAYS" -delete
printf 'Backup created: %s\n' "$FILE"
