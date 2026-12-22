#!/usr/bin/env bash
# Run only on the owner's VPS from a verified candidate release directory.
# Creates a new, disposable DB and a loopback-only service. Does not edit Nginx.
set +x
set -euo pipefail
umask 077
[[ $(id -u) == 0 ]] || { echo ROBO_ROOT_REQUIRED; exit 1; }
root=$(pwd -P)
[[ "$root" == /opt/* && -f ops/russian-robokassa-test.mjs && -d node_modules && -f database/postgres/083_presentation.sql ]] || { echo ROBO_VERIFIED_RELEASE_REQUIRED; exit 1; }
nodebin=$(command -v node)
"$nodebin" -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
exec 9>/run/lock/sb78-robokassa-test-setup.lock
flock -n 9 || { echo ROBO_TEST_SETUP_RUNNING; exit 1; }
name=sb78-robokassa-test-db
unit=sb78-robokassa-test
db=sb78_robo_test_rehearsal
if docker inspect "$name" >/dev/null 2>&1 || systemctl cat "$unit.service" >/dev/null 2>&1; then
 echo ROBO_TEST_ALREADY_EXISTS; exit 1
fi
if ss -H -ltn '( sport = :3025 or sport = :55479 )' | grep -q .; then echo ROBO_TEST_PORT_OCCUPIED; exit 1; fi
docker image inspect postgres:17 >/dev/null 2>&1 || { echo ROBO_POSTGRES_IMAGE_REQUIRED; exit 1; }
IFS= read -rp 'Merchant Login: ' merchant </dev/tty
IFS= read -rsp 'ТЕСТОВЫЙ пароль 1: ' pw1 </dev/tty; echo
IFS= read -rsp 'ТЕСТОВЫЙ пароль 2: ' pw2 </dev/tty; echo
[[ "$merchant" =~ ^[-A-Za-z0-9_]{3,100}$ && "$pw1" =~ ^[A-Za-z0-9._!@%+=,-]{8,128}$ && "$pw2" =~ ^[A-Za-z0-9._!@%+=,-]{8,128}$ && "$pw1" != "$pw2" ]] || { echo ROBO_TEST_CREDENTIAL_FORMAT; exit 1; }
adminpw=$(openssl rand -hex 32); runtimepw=$(openssl rand -hex 32); operator=$(openssl rand -hex 32)
mkdir -p /etc/sportbuddy78
private=$(mktemp -d /etc/sportbuddy78/robokassa-test.XXXXXXXX)
created=0; started=0
rollback(){
 if [[ "$started" == 1 ]]; then systemctl stop "$unit.service" >/dev/null 2>&1 || true; fi
 if [[ "$created" == 1 ]] && [[ $(docker inspect -f '{{index .Config.Labels "sb78.purpose"}}' "$name" 2>/dev/null || true) == robokassa-test ]]; then docker rm -f -v "$name" >/dev/null 2>&1 || true; fi
 rm -f -- "$private/postgres.env" "$private/service.env"
 rmdir "$private" 2>/dev/null || true
 echo ROBO_TEST_SETUP_ROLLED_BACK
}
trap rollback EXIT
printf 'POSTGRES_DB=%s\nPOSTGRES_PASSWORD=%s\n' "$db" "$adminpw" >"$private/postgres.env"
printf 'SB_POSTGRES_URL=postgres://sb78_api:%s@127.0.0.1:55479/%s\nSB_ROBOKASSA_TEST_ENABLED=yes\nSB_ROBOKASSA_MERCHANT_LOGIN=%s\nSB_ROBOKASSA_TEST_PASSWORD_1=%s\nSB_ROBOKASSA_TEST_PASSWORD_2=%s\nSB_ROBOKASSA_TEST_OPERATOR_KEY=%s\n' "$runtimepw" "$db" "$merchant" "$pw1" "$pw2" "$operator" >"$private/service.env"
unset pw1 pw2 adminpw
created=1
docker run -d --name "$name" --label sb78.purpose=robokassa-test --publish 127.0.0.1:55479:5432 --env-file "$private/postgres.env" --memory=512m --restart=no postgres:17 >/dev/null
for i in {1..30}; do docker exec "$name" pg_isready -U postgres -d "$db" >/dev/null 2>&1 && break; sleep 1; done
docker exec "$name" pg_isready -U postgres -d "$db" >/dev/null
# The final server process is ready only when it accepts TCP, not just initdb's temporary socket.
for i in {1..30}; do docker exec "$name" pg_isready -h 127.0.0.1 -U postgres -d "$db" >/dev/null 2>&1 && break; sleep 1; done
docker exec "$name" pg_isready -h 127.0.0.1 -U postgres -d "$db" >/dev/null
psql_input(){ docker exec -i "$name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" >/dev/null; }
psql_input < database/postgres/ci-fixture.sql
# This container did not exist before this script. Historical migrations must
# NEVER be replayed against the main SportBuddy database.
for f in database/postgres/[0-9][0-9][0-9]_*.sql; do psql_input < "$f"; done
printf "ALTER ROLE sb78_api LOGIN PASSWORD '%s';\n" "$runtimepw" | psql_input
unset runtimepw
started=1
systemd-run --unit="$unit" --collect -p "WorkingDirectory=$root" -p "EnvironmentFile=$private/service.env" -p DynamicUser=yes -p NoNewPrivileges=yes -p ProtectSystem=strict -p ProtectHome=yes -p PrivateTmp=yes -p MemoryMax=256M "$nodebin" "$root/ops/russian-robokassa-test.mjs" >/dev/null
for i in {1..15}; do
 if printf 'header = "Authorization: Bearer %s"\n' "$operator" | curl -fsS --noproxy '*' --max-time 1 --config - http://127.0.0.1:3025/operator/health 2>/dev/null | grep -q '"test":true'; then
  trap - EXIT
  echo "ROBO_TEST_ENV_FILE=$private/service.env"
  echo ROBO_TEST_LOOPBACK_READY
  exit 0
 fi
 sleep 1
done
echo ROBO_TEST_HEALTH_FAILED
exit 1
