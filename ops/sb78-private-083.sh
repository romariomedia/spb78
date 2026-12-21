#!/usr/bin/env bash
# Private stage only. No ingress, public service, app store or payment configuration changes.
set -euo pipefail
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
unset NODE_OPTIONS NODE_PATH
export LC_ALL=C
[[ $EUID == 0 && ${1:-} == --apply-private-083 && $# == 1 ]] || exit 2
cd "$(dirname "$0")/.."
exec 9>/var/backups/sportbuddy78/.backup.lock
flock -n 9 || { echo BACKUP_BUSY; exit 1; }
new=/opt/sportbuddy78-candidate-02e90fb
old=/opt/sportbuddy78-candidate-1ef0f7b
units=(sb78-stage-api sb78-stage-admin-api sb78-stage-ui sb78-stage-admin-ui sb78-device-ui-stage)
entries=(russian-auth-stage russian-admin-stage russian-ui-stage russian-admin-ui-stage russian-device-ui-stage)
timers=()
for t in sb78-incident-monitor sb78-stage-database-backup sb78-stage-feed-preview sb78-stage-event-preview; do
 if systemctl is-active --quiet "$t.timer"; then timers+=("$t.timer"); fi
done
conf(){ echo "/etc/systemd/system/$1.service.d/99-zz-sb78-083.conf"; }
[[ $(git -C "$new" rev-parse HEAD) == 02e90fbe773b636075f50769782039595155773d ]]
git -C "$new" diff --quiet HEAD -- ops server shared database/postgres
for dir in dist-russian-stage dist-russian-admin-stage; do
 runuser -u sportbuddy-stage -- test -r "$new/$dir/index.html"
done
for i in "${!units[@]}"; do
 u=${units[i]}
 systemctl is-active --quiet "$u"
 [[ $(systemctl show "$u" -p WorkingDirectory --value) == "$old" ]]
 [[ $(systemctl show "$u" -p User --value) == sportbuddy-stage ]]
 [[ ! -e $(conf "$u") && ! -L $(conf "$u") ]]
 runuser -u sportbuddy-stage -- /usr/bin/node --check "$new/ops/${entries[i]}.mjs"
done
node --input-type=module <<'JS'
import {readSnapshot} from './ops/sb78-vps-check.mjs';
import {createHash} from 'node:crypto';
if(createHash('sha256').update(JSON.stringify(readSnapshot())).digest('hex')!=='c9ef4c950cc11130d56528798ca99ffcea0666a2725faf6d511ae31d6994e916')throw Error('EXPECTED_078');
JS
added=()
stopped=no
finish(){
 local rc=$?
 trap - EXIT
 set +e
 if ((rc!=0)); then
  echo "STAGE_UPDATE_FAILED"
  if [[ $stopped == yes ]]; then
   systemctl stop "${units[@]}"
   for file in "${added[@]}"; do rm -f -- "$file"; done
   systemctl daemon-reload
   systemctl start "${units[@]}" || echo OLD_STAGE_RESTART_FAILED
   echo 'Previous service paths requested. Check schema separately, no database downgrade performed.'
  fi
 fi
 if ((${#timers[@]})); then systemctl start "${timers[@]}" || { echo TIMER_RESTART_FAILED; rc=1; }; fi
 for u in "${units[@]}"; do echo "$u $(systemctl is-active "$u") $(systemctl show "$u" -p WorkingDirectory --value)"; done
 if ((rc==0)); then echo PRIVATE_STAGE_083_OK; fi
 exit "$rc"
}
trap finish EXIT
trap 'exit 1' INT TERM HUP
if ((${#timers[@]})); then systemctl stop "${timers[@]}"; fi
for t in "${timers[@]}"; do
 if systemctl is-active --quiet "${t%.timer}.service"; then echo JOB_ACTIVE; exit 1; fi
done
stopped=yes
systemctl stop "${units[@]}"
for u in "${units[@]}"; do [[ $(systemctl show "$u" -p ActiveState --value) == inactive ]]; done
for i in "${!units[@]}"; do
 u=${units[i]}
 file=$(conf "$u")
 added+=("$file")
 (
  set -C
  {
   printf '[Service]\nWorkingDirectory=%s\nExecStart=\nExecStart=/usr/bin/node %s/ops/%s.mjs\n' "$new" "$new" "${entries[i]}"
   if ((i<2)); then echo 'Environment=SB_RUSSIAN_REFERRAL_STAGE_ENABLED=yes'; fi
  } > "$file"
 )
 chmod 644 "$file"
done
systemctl daemon-reload
for i in "${!units[@]}"; do
 u=${units[i]}
 [[ $(systemctl show "$u" -p WorkingDirectory --value) == "$new" ]]
 [[ $(systemctl show "$u" -p ExecStart --value) == *"$new/ops/${entries[i]}.mjs"* ]]
done
SB78_PRIVATE_STOPPED=02e90fb node ops/sb78-083-transaction.mjs --apply-private-stage
systemctl start "${units[@]}"
for i in {1..30}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:3013/health >/dev/null 2>&1 &&
    curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:3014/health >/dev/null 2>&1; then break; fi
 sleep 1
done
sleep 3
for u in "${units[@]}"; do
 systemctl is-active --quiet "$u"
 pid=$(systemctl show "$u" -p MainPID --value)
 [[ $(readlink "/proc/$pid/cwd") == "$new" ]]
 if [[ $u == *-api ]]; then grep -azqx 'SB_RUSSIAN_REFERRAL_STAGE_ENABLED=yes' "/proc/$pid/environ"; fi
done
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:3013/health >/dev/null
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:3014/health >/dev/null
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {collectStageReadiness} from './ops/russian-stage-readiness.mjs';
function setting(unit,name){
 const pid=execFileSync('systemctl',['show',unit,'-p','MainPID','--value'],{encoding:'utf8'}).trim();
 return readFileSync('/proc/'+pid+'/environ','utf8').split('\0').find(v=>v.startsWith(name+'='))?.slice(name.length+1);
}
const result=await collectStageReadiness({
 userStageKey:setting('sb78-stage-api','SB_STAGE_OPERATOR_KEY'),
 adminStageKey:setting('sb78-stage-admin-api','SB_ADMIN_STAGE_KEY')
});
console.log('ROUTES',result.passed,result.total);
if(!result.routeChecksPassed)console.log(JSON.stringify(result.results.filter(r=>r.outcome!=='pass').slice(0,12)));
const get=(port,path,header)=>fetch('http://127.0.0.1:'+port+path,{headers:{[header]:'1'},redirect:'error',signal:AbortSignal.timeout(6000)});
const guest=await get(3013,'/stage-api/presentation','X-SB78-UI');
const admin=await get(3014,'/admin-stage-api/presentation','X-SB78-Admin-UI');
console.log('PRESENTATION_HTTP',guest.status,admin.status);
if(guest.status!==200||!Array.isArray((await guest.json()).items)||admin.status!==401||!result.routeChecksPassed)process.exitCode=1;
JS
