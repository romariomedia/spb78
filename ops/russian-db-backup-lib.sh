#!/usr/bin/env bash
# Shared commands used by the operator backup and disposable CI restore rehearsal.
# Source only; no side effects on import.
sb78_dump_schema() {
  local container="$1" destination="$2"
  docker exec -u postgres "$container" pg_dump -w -U postgres -d postgres --schema=sb78 --strict-names --format=custom --compress=6 --lock-wait-timeout=5000 > "$destination"
}
sb78_validate_dump() {
  local container="$1" archive="$2"
  test -s "$archive"
  docker exec -i -u postgres "$container" pg_restore --list < "$archive" > /dev/null
}
