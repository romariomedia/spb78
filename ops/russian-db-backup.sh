#!/usr/bin/env bash
set -euo pipefail
umask 077
# Explicit operator action. No production service, SQL migration or restore is run.
if [[ "$#" != 1 || "${1:-}" != --apply || "${SB_RUSSIAN_DB_BACKUP_ENABLED:-}" != yes ]]; then
  printf '%s\n' 'Usage: SB_RUSSIAN_DB_BACKUP_ENABLED=yes bash ops/russian-db-backup.sh --apply' 'Backup covers sb78 schema only. No Auth or Storage backup.' >&2
  exit 2
fi
[[ "$EUID" == 0 ]] || { echo 'BACKUP_ROOT_REQUIRED' >&2; exit 1; }
source "$(dirname "${BASH_SOURCE[0]}")/russian-db-backup-lib.sh"
container=supabase-db
[[ "$(docker inspect --format '{{.State.Running}} {{index .Config.Labels "com.docker.compose.project"}}' "$container")" == 'true supabase' ]] || { echo 'BACKUP_WRONG_CONTAINER' >&2; exit 1; }
base=/var/backups/sportbuddy78
[[ ! -L "$base" ]] || { echo 'BACKUP_UNSAFE_DIRECTORY' >&2; exit 1; }
install -d -m 0700 -o root -g root "$base"
[[ "$(stat -c '%u:%a' "$base")" == '0:700' ]] || { echo 'BACKUP_UNSAFE_DIRECTORY' >&2; exit 1; }
exec 9>"$base/.backup.lock"
flock -n 9 || { echo 'BACKUP_ALREADY_RUNNING' >&2; exit 1; }
stage="$(mktemp -d "$base/.incomplete.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
# An interrupted job can leave only an unpublished .incomplete directory.
sb78_dump_schema "$container" "$stage/sb78.dump"
sb78_validate_dump "$container" "$stage/sb78.dump"
(cd "$stage" && sha256sum sb78.dump > SHA256SUMS && sha256sum -c SHA256SUMS >/dev/null)
printf 'schema=sb78\ncreated_utc=%s\nincludes_auth=no\nincludes_storage_objects=no\n' "$(date -u +%FT%TZ)" > "$stage/metadata.txt"
target="$base/$(date -u +%Y%m%dT%H%M%SZ)-${stage##*.}"
[[ ! -e "$target" ]] || { echo 'BACKUP_DESTINATION_EXISTS' >&2; exit 1; }
mv -T -- "$stage" "$target"
trap - EXIT
# A successful archive remains successful even if the separate receipt fails.
node "$(dirname "${BASH_SOURCE[0]}")/russian-backup-status.mjs" database "$(stat -c %s "$target/sb78.dump")" || echo 'BACKUP_STATUS_WRITE_FAILED' >&2
printf 'Backup saved: %s (%s bytes)\n' "$target" "$(stat -c %s "$target/sb78.dump")"
