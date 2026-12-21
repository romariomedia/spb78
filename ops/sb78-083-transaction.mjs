// Explicit transition from the reviewed 078 schema only. No raw database output.
import {spawn,execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,statSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {CATALOG_SQL,fingerprint} from './russian-schema-preflight.mjs';
import {readSnapshot} from './sb78-vps-check.mjs';

const files=[
 [
  "database/postgres/079_runtime_least_privilege.sql",
  "6411578987e1c1e2067d9dce50d4604d2b6dce2e5eed54978e7fb72e0e130c76"
 ],
 [
  "database/postgres/080_referral_ambassadors.sql",
  "2f028a55b3afca91ea400d06f313eb3645065458dbea09a2027901603b0cef94"
 ],
 [
  "database/postgres/081_ambassador_review_simulations.sql",
  "402ce61c334f8980dbcdc53aca0ee03c356a90dacd60f8094145ed16c64f8786"
 ],
 [
  "database/postgres/082_box_policy.sql",
  "2b9aa9ecf5867a376b31b6e9db29e8f4625ff1ff83afb3795a768abfc3ebd8e8"
 ],
 [
  "database/postgres/083_presentation.sql",
  "8520b304cabf0499782733f9e452b235cc70075182733a39446892b6d5383e3b"
 ]
];
const from='c9ef4c950cc11130d56528798ca99ffcea0666a2725faf6d511ae31d6994e916';
const target='7fd22b60b59cd7ed460967756f0f349c851c942adfc0b84716d9d7a8ea7b7d9e';
const hash=v=>createHash('sha256').update(v).digest('hex');
const digest=s=>hash(JSON.stringify(s));
function check(value,msg){if(!value)throw Error(msg);}
function migrations(){
 return files.map(([path,id])=>{
  const sql=readFileSync(resolve(import.meta.dirname,'..',path),'utf8').trimEnd()+'\n';
  check(hash(sql)===id,'SQL_HASH_MISMATCH');
  return sql.replace(/^(BEGIN|COMMIT);$/gm,'');
 }).join('\n');
}
function backup(container,database,base,keys){
 for(const path of [base,keys]){
  const st=statSync(path);check(st.isDirectory()&&(st.mode&511)===448&&st.uid===process.getuid(),'PRIVATE_DIRECTORY_REQUIRED');
 }
 const dir=mkdtempSync(base+'/locked083-'),key=keys+'/'+dir.split('/').pop();
 writeFileSync(key,randomBytes(48).toString('base64')+'\n',{flag:'wx',mode:384});
 execFileSync('bash',['-c',`
 set -euo pipefail
 umask 077
 docker exec -u postgres "$1" pg_dump -w -U postgres -d "$2" --schema=sb78 --strict-names -Fc -Z6 --lock-wait-timeout=5000 |
 gpg --batch --pinentry-mode loopback --passphrase-file "$3" --symmetric --cipher-algo AES256 -o sb78.dump.gpg
 gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$3" --decrypt sb78.dump.gpg |
 docker exec -i -u postgres "$1" pg_restore --list >/dev/null
 sha256sum sb78.dump.gpg > SHA256SUMS
 sha256sum -c SHA256SUMS >/dev/null
 `,'backup',container,database,key],{cwd:dir,timeout:60000,stdio:'pipe'});
 writeFileSync(dir+'/metadata.txt','schema=sb78\nrevision=078\nkey_file='+dir.split('/').pop()+'\ncreated_utc='+new Date().toISOString()+'\n',{mode:384});
 console.log('LOCKED_BACKUP_OK',dir);
}
async function run(){
 const mode=process.argv[2],ci=mode==='--ci-rollback'||mode==='--ci-commit';
 check(process.argv.length===3&&(ci||mode==='--apply-private-stage'),'MODE_REQUIRED');
 if(ci)check(process.env.GITHUB_ACTIONS==='true'&&/^[a-f0-9]{64}$/.test(process.env.PG_CONTAINER),'CI_ONLY');
 else check(process.getuid()===0&&process.env.SB78_PRIVATE_STOPPED==='02e90fb','STOP_PRIVATE_STAGE_FIRST');
 const container=ci?process.env.PG_CONTAINER:'supabase-db',db=ci?'sb78_atomic_ci':'postgres';
 const sql=migrations();
 check(digest(readSnapshot(container,db))===from,'SOURCE_MISMATCH');
 const child=spawn('docker',['exec','-i','-u','postgres',container,'psql','-X','-w','-qAt','-v','VERBOSITY=sqlstate','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],{stdio:['pipe','pipe','pipe']});
 let codes='';
 child.stderr.setEncoding('utf8');
 child.stderr.on('data',chunk=>{codes=(codes+chunk).slice(-1024);});
 const closed=new Promise(resolve=>child.once('close',resolve));
 child.stdin.on('error',()=>{});
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const timer=setTimeout(()=>child.kill(),160000);
 async function query(text){
  const end=randomBytes(16).toString('hex');
  child.stdin.write(text+"\nSELECT '"+end+"';\n");
  const rows=[];
  for(;;){
   const {done,value}=await lines.next();
   if(done){
    await closed;
    const state=codes.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})\b/)?.[1];
    throw Error(state?'SQLSTATE_'+state:'SQL_SESSION_STOPPED');
   }
   if(value===end)return rows;
   rows.push(value);
  }
 }
 async function compare(expected){
  const rows=await query('SET LOCAL search_path=pg_catalog; SELECT row_to_json(c)::text FROM ('+CATALOG_SQL+') AS c; RESET search_path;');
  check(digest(fingerprint(rows.map(r=>JSON.parse(r))))===expected,'TRANSACTION_SCHEMA_MISMATCH');
 }
 try{
  console.log('LOCKING_PRIVATE_SCHEMA');
  await query(`BEGIN;
   SET LOCAL lock_timeout='3s';
   SET LOCAL statement_timeout='25s';
   SET LOCAL idle_in_transaction_session_timeout='90s';
  `);
  // Poolers may keep completely idle sockets open after all writers stop.
  // Never proceed with a transaction, query or unknown state. SHARE locks
  // still fence row changes from all sessions during the snapshot.
  let busy;
  for(let attempt=0;attempt<10;attempt++){
   await query('SELECT pg_stat_clear_snapshot();');
   [busy]=await query(`SELECT count(*) FROM pg_stat_activity
    WHERE usename IN ('sb78_api','sb78_runtime') AND datname=current_database()
    AND (state IS DISTINCT FROM 'idle' OR xact_start IS NOT NULL OR backend_xid IS NOT NULL);`);
   if(busy==='0')break;
   await new Promise(resolve=>setTimeout(resolve,1000));
  }
  check(busy==='0','RUNTIME_BUSY');
  console.log('RUNTIME_QUIET');
  await query(`DO $$ DECLARE t record; BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='sb78' ORDER BY tablename LOOP
     EXECUTE format('LOCK TABLE sb78.%I IN SHARE MODE',t.tablename);
    END LOOP;
   END $$;`);
  console.log('TABLES_LOCKED');
  await compare(from);
  const tmp=ci?mkdtempSync(process.env.RUNNER_TEMP+'/atomic-'):null;
  backup(container,db,tmp||'/var/backups/sportbuddy78',ci?mkdtempSync(process.env.RUNNER_TEMP+'/keys-'):'/root/sb78-migration-backup-keys');
  console.log('APPLYING_079_TO_083');
  await query(sql);
  await compare(target);
  const defaults=await query("SELECT trial_days,first_goal,second_goal,third_goal,monthly_kopecks FROM sb78.box_policy; SELECT enabled FROM sb78.referral_settings WHERE id='main'; SELECT count(*) FROM sb78.presentation;");
  check(defaults.join(',')==='30|7|14|28|0,f,0','DEFAULTS_MISMATCH');
  const rollback=mode==='--ci-rollback';
  await query(rollback?'ROLLBACK;':'COMMIT;');
  child.stdin.end();
  check(await closed===0,'SESSION_EXIT_FAILURE');
  check(digest(readSnapshot(container,db))===(rollback?from:target),'FINAL_SCHEMA_MISMATCH');
  console.log(rollback?'ATOMIC_ROLLBACK_OK':'ATOMIC_083_OK');
 }finally{
  child.stdin.end();clearTimeout(timer);
 }
}
run().catch(e=>{console.error(/^[A-Z_0-9]+$/.test(e.message)?e.message:'TRANSACTION_CHECK_FAILED');process.exitCode=1;});
