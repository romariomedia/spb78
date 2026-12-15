#!/usr/bin/env node
import {EXTERNAL_STATE_DIR,probePublicSite,heartbeatObservation} from '../server/russian-external-monitor.js';
import {readPrivateState,writePrivateState} from '../server/russian-monitor-private-state.js';
import {advanceIncidents,acknowledgeIncidents} from '../server/russian-incident-monitor.js';
import {createRussianMonitorMail} from '../server/russian-monitor-mail.js';
const args=process.argv.slice(2),apply=args[0]==='--apply';
if(args.length>1||args.length===1&&!apply||apply&&process.env.SB_EXTERNAL_MONITOR_ENABLED!=='yes')throw Error('EXTERNAL_MONITOR_EXPLICIT_ENABLE_REQUIRED');
try{
 const required=process.env.SB_EXTERNAL_EXPECT_HEARTBEAT==='yes';
 const public_https=await probePublicSite(),at=Date.now();
 let heartbeat='unknown';
 if(required){
  try{heartbeat=heartbeatObservation(await readPrivateState(EXTERNAL_STATE_DIR,'heartbeat.json'),{required,now:at});}
  catch{heartbeat='bad';}
 }
 const observed={public_https,heartbeat};
 if(!apply)console.log(JSON.stringify({dryRun:true,observed}));
 else{
  const previous=await readPrivateState(EXTERNAL_STATE_DIR,'incidents.json'),mail=createRussianMonitorMail(process.env,{scope:'external'});
  const {state,notices}=advanceIncidents(previous,observed,at,'external');
  await writePrivateState(EXTERNAL_STATE_DIR,'incidents.json',state);
  if(notices.length){await mail.send(notices);await writePrivateState(EXTERNAL_STATE_DIR,'incidents.json',acknowledgeIncidents(state,notices,Date.now(),'external'));}
  console.log(JSON.stringify({observed,noticesSent:notices.length}));
 }
}catch{console.error('EXTERNAL_MONITOR_FAILED');process.exitCode=1;}
