#!/usr/bin/env node
import {constants} from 'node:fs';
import {lstat,open,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {collectSystemSnapshot} from '../server/russian-system-diagnostics.js';
import {readIncidentState,observations,advanceIncidents,acknowledgeIncidents} from '../server/russian-incident-monitor.js';
import {sendHeartbeat} from '../server/russian-external-monitor.js';
import {createRussianMonitorMail} from '../server/russian-monitor-mail.js';
const args=process.argv.slice(2),apply=args[0]==='--apply';
if(args.length>1||args.length===1&&!apply||apply&&process.env.SB_RUSSIAN_INCIDENT_MONITOR_ENABLED!=='yes')throw Error('MONITOR_EXPLICIT_ENABLE_REQUIRED');
const dir='/var/lib/sportbuddy78-monitor',file=join(dir,'incidents.json');
async function stateRead(){
 const d=await lstat(dir);if(!d.isDirectory()||d.uid!==process.getuid()||(d.mode&0o077)!==0)throw Error('MONITOR_STATE_UNSAFE');
 let f;try{f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);const s=await f.stat();if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>8192)throw Error('MONITOR_STATE_UNSAFE');return readIncidentState(JSON.parse(await f.readFile('utf8')));}
 catch(e){if(e.code==='ENOENT')return readIncidentState(null);throw e;}finally{await f?.close();}
}
async function stateWrite(state){
 const temp=join(dir,'.state-'+randomUUID());let f;try{f=await open(temp,'wx',0o600);await f.writeFile(JSON.stringify(state));await f.sync();await f.close();f=null;await rename(temp,file);}finally{await f?.close().catch(()=>{});await unlink(temp).catch(()=>{});}
}
let pool;
try{
 // Invalid DB credentials/config are still visible as unavailable. No DB
 // connection or admin session is required to send an alert.
 try{pool=createRussianPostgresPool();}catch{}
 const unavailable={query:async()=>{throw Error('DATABASE_UNAVAILABLE');}};
 const userStageKey=process.env.SB_STAGE_OPERATOR_KEY,adminStageKey=process.env.SB_ADMIN_STAGE_KEY;
 if(apply&&(!/^[a-f0-9]{64}$/i.test(userStageKey??'')||!/^[a-f0-9]{64}$/i.test(adminStageKey??'')||userStageKey===adminStageKey))throw Error('MONITOR_STAGE_KEYS_REQUIRED');
 const snapshot=await collectSystemSnapshot({pool:pool??unavailable,userStageKey,adminStageKey});
 const at=Date.now(),observed=observations(snapshot,{now:at,requireDatabaseBackup:process.env.SB_MONITOR_REQUIRE_DATABASE_BACKUP==='yes',requireMediaBackup:process.env.SB_MONITOR_REQUIRE_MEDIA_BACKUP==='yes'});
 if(!apply){console.log(JSON.stringify({dryRun:true,observed}));}
 else{
  // systemd's flock serializes all apply invocations. State is persisted
  // before SMTP; unsuccessful sends remain pending for the next run.
  const mail=createRussianMonitorMail(),previous=await stateRead(),{state,notices}=advanceIncidents(previous,observed,at);
  await stateWrite(state);
  if(notices.length){await mail.send(notices);await stateWrite(acknowledgeIncidents(state,notices,Date.now()));}
  if(process.env.SB_MONITOR_HEARTBEAT_ENABLED==='yes'){
   const key=process.env.SB_MONITOR_HEARTBEAT_KEY;
   if(!key||key.toLowerCase()===userStageKey.toLowerCase()||key.toLowerCase()===adminStageKey.toLowerCase())throw Error('HEARTBEAT_CONFIG_INVALID');
   await sendHeartbeat({url:process.env.SB_MONITOR_HEARTBEAT_URL,key});
  }
  console.log(JSON.stringify({observed,noticesSent:notices.length,active:Object.keys(state.items).filter(k=>state.items[k].active)}));
 }
}catch{console.error('INCIDENT_MONITOR_FAILED');process.exitCode=1;}
finally{if(pool)await pool.end().catch(()=>{});}
