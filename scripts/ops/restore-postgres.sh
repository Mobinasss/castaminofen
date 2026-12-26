#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_FILE="${1:?Usage: restore-postgres.sh <backup.dump|backup.dump.age>}"
test -f "$BACKUP_FILE"
test -f "$BACKUP_FILE.sha256"
sha256sum --check "$BACKUP_FILE.sha256"

RESTORE_TMP="$(mktemp "${TMPDIR:-/tmp}/castaminofen-restore.XXXXXX.dump")"
trap 'rm -f "$RESTORE_TMP"' EXIT
if [[ "$BACKUP_FILE" == *.age ]]; then
  : "${AGE_IDENTITY:?AGE_IDENTITY must point to the private age identity file}"
  command -v age >/dev/null 2>&1 || { echo 'age is required to decrypt this backup.' >&2; exit 2; }
  age --decrypt --identity "$AGE_IDENTITY" --output "$RESTORE_TMP" "$BACKUP_FILE"
else
  cp "$BACKUP_FILE" "$RESTORE_TMP"
fi
pg_restore --list "$RESTORE_TMP" >/dev/null

if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo 'Restore is destructive. Set CONFIRM_RESTORE=YES only after verifying the target and taking a fresh backup.' >&2
  exit 2
fi
pg_restore --clean --if-exists --no-owner --no-acl --dbname "$DATABASE_URL" "$RESTORE_TMP"
printf 'Restore completed from %s\n' "$BACKUP_FILE"
