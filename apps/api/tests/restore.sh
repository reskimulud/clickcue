#!/bin/sh
# Only in an isolated CI PostgreSQL service, beside snapshot.sh and daily.sh.
set -eu
cd "$(dirname "$0")"
export PGUSER=postgres PGDATABASE=postgres
dir=$(mktemp -d)
export BACKUP_DIR="$dir" PGSERVICEFILE="$dir/services" RECOVERY_SERVICE=restore
touch "$dir/.clickcue-backups"
cat >"$PGSERVICEFILE" <<'CONFIG'
[source]
dbname=clickcue_synthetic
[restore]
dbname=clickcue_restore_test
CONFIG
createdb clickcue_synthetic
createdb clickcue_restore_test
pg_dump --schema-only -Fc -f "$dir/schema" postgres
pg_restore --exit-on-error -d clickcue_synthetic "$dir/schema"
unset PGDATABASE
export PGSERVICE=source
sql() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
sql <<'SQL'
INSERT INTO "user" (id,name,email,"emailVerified","updatedAt")
SELECT id,'',id||'@example.test',true,now() FROM unnest(ARRAY['removed','kept']) AS id;
INSERT INTO project (id,"userId","localId",head,schema)
VALUES ('cascade','removed','local','head',1),('deleted','kept','local','head',1),('keep','kept','other','head',1);
INSERT INTO revision ("projectId",id,parent,schema,content,conflict,resolved,"sharedUntil")
SELECT id,'head','',1,'{"song":{"title":"Synthetic"},"clips":{"cue":"voice"}}',false,false,now()+interval '1 day' FROM project;
INSERT INTO clip ("projectId",hash,audio,size,milliseconds)
SELECT id,'voice',decode('fffb9400'||repeat('00',380),'hex'),384,24 FROM project;
INSERT INTO share (id,"projectId","revisionId","expiresAt")
SELECT id,id,'head',now()+interval '1 day' FROM project;
INSERT INTO session (id,token,"userId","expiresAt","updatedAt")
VALUES ('old','fixture','kept',now()+interval '1 day',now());
SQL
expired="$dir/clickcue-20000101.dump"
touch -t 200001010000 "$expired"
sh snapshot.sh backup
[ ! -e "$expired" ]
sh snapshot.sh backup
set -- "$dir"/clickcue-*.dump
[ "$#" = 1 ]
name=$(basename "$1")
sql <<'SQL'
DELETE FROM "user" WHERE id='removed';
DELETE FROM project WHERE id='deleted';
DELETE FROM share;
SQL
refused() {
  if "$@" 2>/dev/null; then echo 'Expected a failed job' >&2; exit 1; fi
}
refused sh snapshot.sh restore "$name"
export WRITERS_FROZEN=yes
cp "$dir/$name" "$expired"
touch -t 200001010000 "$expired"
refused sh snapshot.sh restore "$(basename "$expired")"
refused env RECOVERY_SERVICE=source sh snapshot.sh restore "$name"
refused env PGSERVICE=missing sh snapshot.sh restore "$name"
sh snapshot.sh restore "$name"
refused sh snapshot.sh restore "$name"
export PGSERVICE=restore
[ "$(sql -c 'SELECT id FROM "user"')" = kept ]
[ "$(sql -c 'SELECT id FROM project')" = keep ]
[ "$(sql -c 'SELECT "projectId" FROM revision WHERE "sharedUntil" IS NULL')" = keep ]
[ "$(sql -c 'SELECT "projectId" FROM clip')" = keep ]
[ "$(sql -c 'SELECT octet_length(audio) FROM clip')" = 384 ]
[ "$(sql -c 'SELECT count(*) FROM share')" = 0 ]
[ "$(sql -c 'SELECT count(*) FROM session')" = 0 ]
# Exercise heartbeat handling without contacting any service.
cat >"$dir/curl" <<'MOCK'
#!/bin/sh
case "$*" in
  *-ok.curl*) echo ping >>"$BACKUP_DIR/pings"; echo "${MONITOR:-200}" ;;
  *) echo "${CLEANUP:-204}" ;;
esac
MOCK
chmod +x "$dir/curl"
export PATH="$dir:$PATH" PGSERVICE=source
refused env CLEANUP=500 sh daily.sh cleanup
refused env PGSERVICE=missing sh daily.sh backup
[ ! -e "$dir/pings" ]
sh daily.sh cleanup
sh daily.sh backup
[ "$(wc -l <"$dir/pings")" -eq 2 ]
refused env MONITOR=503 sh daily.sh cleanup
echo 'Backup, retention, restore, deletion replay and heartbeat checks passed'
