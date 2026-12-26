#!/usr/bin/env bash
set -Eeuo pipefail

: "${DATABASE_URL:?DATABASE_URL must point to the source database}"
: "${RESTORE_TEST_DATABASE_URL:?RESTORE_TEST_DATABASE_URL must point to a disposable restore target}"
: "${RESTORE_TEST_CONFIRM:?Set RESTORE_TEST_CONFIRM=RESTORE_TO_DISPOSABLE_DATABASE}"
[[ "$RESTORE_TEST_CONFIRM" == "RESTORE_TO_DISPOSABLE_DATABASE" ]] || { echo 'Restore confirmation value is invalid.' >&2; exit 2; }

source_db="$(node -e 'const u=new URL(process.argv[1]); process.stdout.write(`${u.hostname}:${u.port}/${u.pathname.replace(/^\\//,"")}`)' "$DATABASE_URL")"
target_db="$(node -e 'const u=new URL(process.argv[1]); process.stdout.write(`${u.hostname}:${u.port}/${u.pathname.replace(/^\\//,"")}`)' "$RESTORE_TEST_DATABASE_URL")"
[[ "$source_db" != "$target_db" ]] || { echo 'Source and restore target must be different databases.' >&2; exit 2; }

BACKUP_DIR="${BACKUP_DIR:-./backups/restore-drill}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP="$BACKUP_DIR/restore-drill-$STAMP.dump"
trap 'rm -f "$DUMP"' EXIT
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file "$DUMP"
pg_restore --list "$DUMP" >/dev/null
pg_restore --clean --if-exists --no-owner --no-acl --dbname "$RESTORE_TEST_DATABASE_URL" "$DUMP"
psql "$RESTORE_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --command 'SELECT 1' >/dev/null
printf 'Restore drill passed. Source: %s | Disposable target: %s\n' "$source_db" "$target_db"
