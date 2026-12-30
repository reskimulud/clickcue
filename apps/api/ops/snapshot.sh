#!/bin/sh
# Private PostgreSQL 17 runner only. libpq service files hold connection settings.
set -eu
umask 077
export PGCONNECT_TIMEOUT=10
unset PGDATABASE
: "${PGSERVICE:?Set the source service}"
: "${BACKUP_DIR:?Mount private encrypted storage}"
case "$BACKUP_DIR" in /*) ;; *) exit 1 ;; esac
cd "$BACKUP_DIR"
[ -f .clickcue-backups ] || exit 1
work=$(mktemp -d .work.XXXXXXXX)
trap 'exit 1' INT TERM HUP
# Suppress sensitive PostgreSQL diagnostics. The scheduler sees only the phase.
phase=setup
trap 'status=$?; rm -rf "$work"; if [ "$status" -ne 0 ]; then echo "Snapshot failed during $phase" >&2; fi' EXIT

case "${1:-}" in
  backup)
    phase=retention
    # Leave a full day of margin before the independent storage TTL.
    find . -maxdepth 1 -type f -name 'clickcue-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].dump' -mtime +5 -delete
    phase=source
    psql -X -w -qAt -v ON_ERROR_STOP=1 -c 'SELECT 1 FROM public."user", public.project, public.revision, public.clip LIMIT 0' >/dev/null 2>&1
    phase=dump
    name=clickcue-$(date -u +%Y%m%d).dump
    # Never restore sessions, links, signing keys, grants or pending drafts.
    pg_dump -w -Fc --no-owner --no-privileges --schema=public \
      --exclude-table-data='public.oauth*' --exclude-table-data='public.assistant*' \
      --exclude-table-data='public.draft_*' --exclude-table-data=public.session \
      --exclude-table-data=public.verification --exclude-table-data=public.jwks \
      --exclude-table-data=public.account_limit --exclude-table-data=public.share \
      --file="$work/$name" 2>/dev/null
    phase=validation
    pg_restore --file=/dev/null "$work/$name" 2>/dev/null
    mv -f "$work/$name" "$name"
    ;;
  restore)
    phase=preflight
    : "${RECOVERY_SERVICE:?Set a separate empty recovery service}"
    case "$RECOVERY_SERVICE" in *[!a-zA-Z0-9_-]*) exit 1 ;; esac
    [ "$RECOVERY_SERVICE" != "$PGSERVICE" ]
    [ "${WRITERS_FROZEN:-}" = yes ]
    case "${2:-}" in clickcue-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].dump) ;; *) exit 1 ;; esac
    [ -f "$2" ] && [ ! -L "$2" ] || exit 1
    [ -n "$(find "$2" -mtime -7 -print)" ]
    target() {
      PGSERVICE="$RECOVERY_SERVICE" psql -X -w -qAt -v ON_ERROR_STOP=1 "$@" 2>/dev/null
    }
    [ "$(target -c "SELECT current_database() ~ '^clickcue_restore_[a-z0-9_]+$'
      AND NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public')")" = t ]
    phase=reconciliation
    # Use a current, independently verified source after freezing writers.
    # One consistent snapshot covers both kinds of explicit deletion.
    psql -X -w -qAt -v ON_ERROR_STOP=1 >"$work/live.csv" 2>/dev/null <<'SQL'
COPY (
  SELECT 'owner', encode(sha256(convert_to(id,'UTF8')),'hex') FROM public."user"
  UNION ALL
  SELECT 'project', encode(sha256(convert_to(id,'UTF8')),'hex') FROM public.project
) TO STDOUT WITH CSV;
SQL
    phase=restore
    # A fresh database already has the public schema. Keep its ownership.
    pg_restore --list "$2" >"$work/toc" 2>/dev/null
    sed '/ SCHEMA - public /d' "$work/toc" >"$work/objects"
    pg_restore --no-owner --no-privileges --no-comments --use-list="$work/objects" \
      --file="$work/restore.sql" "$2" 2>/dev/null
    # Never commit a restored database before reconciliation succeeds.
    phase=replay
    (
      cd "$work"
      target --single-transaction -f restore.sql -f - <<'SQL'
CREATE TEMP TABLE live (kind text, fingerprint text, PRIMARY KEY(kind,fingerprint)) ON COMMIT DROP;
\copy live FROM 'live.csv' CSV
DELETE FROM public."user" u WHERE NOT EXISTS (
  SELECT FROM live WHERE kind='owner' AND fingerprint=encode(sha256(convert_to(u.id,'UTF8')),'hex')
);
DELETE FROM public.project p WHERE NOT EXISTS (
  SELECT FROM live WHERE kind='project' AND fingerprint=encode(sha256(convert_to(p.id,'UTF8')),'hex')
);
UPDATE public.revision SET "sharedUntil"=NULL WHERE "sharedUntil" IS NOT NULL;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.session) OR EXISTS (SELECT FROM public.share)
     OR EXISTS (SELECT FROM public.assistant) OR EXISTS (SELECT FROM public."oauthAccessToken")
     OR EXISTS (SELECT FROM public.assistant_draft) OR EXISTS (SELECT FROM public.draft_speech)
  THEN RAISE EXCEPTION 'unexpected access state'; END IF;
END $$;
SQL
    )
    ;;
  *) exit 1 ;;
esac
