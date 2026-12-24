#!/usr/bin/env bash
# Called only during the first pass, immediately after migration 078.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true && "${PG_CONTAINER:-}" =~ ^[0-9a-f]{64}$ ]] || exit 2
source ops/russian-db-backup-lib.sh
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
sql() {
  docker exec -i -u postgres "$PG_CONTAINER" psql -X -w -qAt -U postgres -d "$1" -v ON_ERROR_STOP=1
}
restore_copy() {
  docker exec -u postgres "$PG_CONTAINER" createdb -w -U postgres -T template0 "$1"
  docker exec -i -u postgres "$PG_CONTAINER" pg_restore -w -U postgres -d "$1" --exit-on-error --single-transaction < "$tmp/078.dump"
}
snapshot() {
  sql "$1" <<'SQL'
SELECT format('SELECT %L, count(*), md5(coalesce(string_agg(md5(row_to_json(t)::text),'''' ORDER BY md5(row_to_json(t)::text)),'''')) FROM %I.%I t',tablename,schemaname,tablename)
FROM pg_tables WHERE schemaname='sb78' ORDER BY tablename
\gexec
SELECT format('SELECT %L,last_value,is_called FROM %I.%I',sequencename,schemaname,sequencename)
FROM pg_sequences WHERE schemaname='sb78' ORDER BY sequencename
\gexec
SQL
}
sql postgres < "$RUNNER_TEMP/sb78-catalog.sql" | LC_ALL=C sort > "$tmp/before.catalog"
snapshot postgres > "$tmp/before"
sb78_dump_schema "$PG_CONTAINER" "$tmp/078.dump"
sb78_validate_dump "$PG_CONTAINER" "$tmp/078.dump"
restore_copy sb78_atomic_ci
node ops/sb78-083-transaction.mjs --ci-rollback
node ops/sb78-083-transaction.mjs --ci-commit
restore_copy sb78_upgrade_ci
snapshot sb78_upgrade_ci > "$tmp/restored"
diff -u "$tmp/before" "$tmp/restored"
# Reproduce the three grants from older full replays on the disposable copy only.
sql sb78_upgrade_ci <<'SQL'
GRANT DELETE ON sb78.notifications TO sb78_runtime;
GRANT SELECT ON SEQUENCE sb78.chat_messages_message_seq_seq,sb78.city_meeting_messages_message_seq_seq TO sb78_runtime;
SQL
node --input-type=module <<'NODE' > "$RUNNER_TEMP/sb78-078.json"
import {readSnapshot} from './ops/sb78-vps-check.mjs';
import assert from 'node:assert/strict';
const source078=readSnapshot(process.env.PG_CONTAINER);
const replayed078=readSnapshot(process.env.PG_CONTAINER,'sb78_upgrade_ci');
assert.notDeepEqual(source078.relationPrivileges,replayed078.relationPrivileges);
console.log(JSON.stringify({source078,replayed078}));
NODE
for migration in database/postgres/[0-9][0-9][0-9]_*.sql; do
  name="${migration##*/}"
  if ((10#${name:0:3} > 78)); then
    sql sb78_upgrade_ci < "$migration"
  fi
done
snapshot sb78_upgrade_ci > "$tmp/after"
# Every pre-existing fixture row and sequence must survive this upgrade.
LC_ALL=C sort "$tmp/before" > "$tmp/old"
LC_ALL=C sort "$tmp/after" > "$tmp/new"
comm -23 "$tmp/old" "$tmp/new" > "$tmp/missing"
test ! -s "$tmp/missing"
sql sb78_upgrade_ci <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM sb78.box_policy WHERE revision=1 AND trial_days=30 AND first_goal=7 AND second_goal=14 AND third_goal=28 AND monthly_kopecks=0)
 OR EXISTS (SELECT 1 FROM sb78.presentation) OR NOT EXISTS (SELECT 1 FROM sb78.ascent_settings WHERE id=1 AND NOT enabled) OR EXISTS (SELECT 1 FROM sb78.ascent_rewards) THEN RAISE EXCEPTION 'UNEXPECTED_RELEASE_DEFAULTS'; END IF;
END $$;
SQL
sql sb78_upgrade_ci < "$RUNNER_TEMP/sb78-catalog.sql" > "$tmp/after.catalog"
node --input-type=module - "$tmp/after.catalog" <<'NODE' > "$RUNNER_TEMP/sb78-upgraded.json"
import {readFileSync} from 'node:fs';
import {fingerprint} from './ops/russian-schema-preflight.mjs';
console.log(JSON.stringify(fingerprint(readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line)))));
NODE
# Restore to a new database, never downgrade or overwrite the upgraded database.
restore_copy sb78_rollback_ci
snapshot sb78_rollback_ci > "$tmp/rollback"
diff -u "$tmp/before" "$tmp/rollback"
sql sb78_rollback_ci < "$RUNNER_TEMP/sb78-catalog.sql" | LC_ALL=C sort > "$tmp/rollback.catalog"
for catalog in before rollback; do
  node --input-type=module - "$tmp/$catalog.catalog" <<'NODE' > "$tmp/$catalog.normalized"
import {readFileSync} from 'node:fs';
import {canonicalCatalogItem} from './ops/russian-schema-preflight.mjs';
const records=readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
for(const line of records.map(r=>JSON.stringify([r.section,canonicalCatalogItem(r)])).sort())console.log(line);
NODE
done
if ! cmp -s "$tmp/before.normalized" "$tmp/rollback.normalized"; then
  # Only synthetic catalog metadata from this job, never application rows.
  diff -U0 "$tmp/before.normalized" "$tmp/rollback.normalized" | cut -c1-350 | head -40 || true
  exit 1
fi
echo '078 backup, incremental upgrade and independent rollback restore passed'
