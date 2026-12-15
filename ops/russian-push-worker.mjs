#!/usr/bin/env node
import {setTimeout as sleep} from 'node:timers/promises';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getMessaging} from 'firebase-admin/messaging';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianPushDevices} from '../server/russian-push-devices.js';
import {createRussianPushOutbox} from '../server/russian-push-outbox.js';
import {createRussianFcmDelivery} from '../server/russian-push-fcm.js';

// Standalone operator process; never started by the live application.
if(process.env.SB_RUSSIAN_PUSH_WORKER_ENABLED!=='yes')throw Error('PUSH_EXPLICIT_ENABLE_REQUIRED');
const projectId=process.env.SB_PUSH_FCM_PROJECT_ID;
if(!projectId||!process.env.GOOGLE_APPLICATION_CREDENTIALS)throw Error('PUSH_EXPLICIT_CREDENTIALS_REQUIRED');
const parallelism=Number(process.env.SB_PUSH_PARALLELISM??2);
if(!Number.isInteger(parallelism)||parallelism<1||parallelism>4)throw Error('PUSH_PARALLELISM_INVALID');
const pool=createRussianPostgresPool();
let app,stopping=false;
const stop=()=>{stopping=true;};
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
try{
 const devices=createRussianPushDevices({pool,key:process.env.SB_PUSH_ENCRYPTION_KEY});
 await pool.query('SELECT 1 FROM sb78.push_devices LIMIT 1');
 await pool.query('SELECT 1 FROM sb78.push_outbox LIMIT 1');
 app=initializeApp({credential:applicationDefault(),projectId},'sb78-russian-push');
 const deliver=createRussianFcmDelivery({devices,messaging:getMessaging(app)});
 const worker=createRussianPushOutbox({pool,deliver});
 while(!stopping){
  try{if(!await worker.runBatch(parallelism)&&!stopping)await sleep(1000);}
  catch{console.error('PUSH_WORKER_ITERATION_FAILED');if(!stopping)await sleep(5000);}
 }
}catch{console.error('PUSH_WORKER_STARTUP_FAILED');process.exitCode=1;}
finally{try{if(app)await deleteApp(app);}finally{await pool.end();}}
