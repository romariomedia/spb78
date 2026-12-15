import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianPushOutbox} from '../../server/russian-push-outbox.js';
import {createRussianPushDevices} from '../../server/russian-push-devices.js';
import {createRussianFcmDelivery} from '../../server/russian-push-fcm.js';
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true'||process.env.SB_POSTGRES_URL!=='postgres://sb78_api:fixture-ci-db-password-123@127.0.0.1:5432/postgres')throw Error('Disposable GitHub CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),chat='direct_'+randomUUID(),prefix='pushload_'+randomUUID(),devices=createRussianPushDevices({pool,key:randomBytes(32).toString('hex')});
const token='synthetic-'+randomUUID(),other='synthetic-'+randomUUID(),hash=t=>createHash('sha256').update(t).digest('hex');
try{
 // All earlier fixtures are disposable; defer unrelated remaining jobs.
 await pool.query("UPDATE sb78.push_outbox SET next_attempt_at=clock_timestamp()+interval '2 days' WHERE status IN ('pending','processing')");
 for(const uid of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic push load','active')",[uid]);
 await pool.query('INSERT INTO sb78.friendships(user_id,friend_user_id) VALUES($1,$2),($2,$1)',[a,b]);
 await pool.query("INSERT INTO sb78.chats(id,kind) VALUES($1,'direct')",[chat]);
 await devices.register(b,{token,platform:'android'});await devices.register(b,{token:other,platform:'web'});
 const stale=(await devices.tokens(b,{includeGeneration:true})).find(d=>d.token===token);
 await devices.register(b,{token,platform:'android'});
 await devices.revokeIfCurrent(b,stale);assert.equal((await devices.tokens(b)).length,2);
 const current=(await devices.tokens(b,{includeGeneration:true})).find(d=>d.token===token);
 await devices.revokeIfCurrent(b,current);assert.equal((await devices.tokens(b)).length,1);
 await devices.register(b,{token,platform:'android'});
 async function seed(count,tag,expired=false){
  const messages=Array.from({length:count},(_,i)=>prefix+'_'+tag+'_m_'+i),ids=messages.map((_,i)=>prefix+'_'+tag+'_q_'+i);
  await pool.query("INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at) SELECT id,$2,$3,'Synthetic push load',now() FROM unnest($1::varchar[]) id",[messages,chat,a]);
  await pool.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,message_id,kind,expires_at) SELECT q,$3,m,'direct_message',clock_timestamp()+CASE WHEN $4::boolean THEN interval '-1 minute' ELSE interval '1 hour' END FROM unnest($1::varchar[],$2::varchar[]) t(q,m)",[ids,messages,b,expired]);
  return ids;
 }
 const jobs=await seed(160,'batch'),expired=await seed(205,'expired',true);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.push_outbox WHERE id=ANY($1::varchar[]) AND expires_at<=clock_timestamp()",[expired])).rows[0].n,205);
 let active=0,peak=0;const seen=new Set(),deliver=async e=>{assert.ok(jobs.includes(e.eventId));assert.ok(!seen.has(e.eventId));seen.add(e.eventId);active++;peak=Math.max(peak,active);try{await sleep(5);await e.recordAccepted([hash(token)]);return {delivered:1};}finally{active--;}};
 const worker=createRussianPushOutbox({pool,deliver});await assert.rejects(worker.runBatch(5));
 const t=performance.now();assert.equal(await worker.runBatch(4),4);
 const firstExpiry=(await pool.query("SELECT count(*)::int AS n FROM sb78.push_outbox WHERE id=ANY($1::varchar[]) AND status='skipped'",[expired])).rows[0].n;assert.ok(firstExpiry<=200);
 for(let i=0;i<100;i++){if(!await worker.runBatch(4))break;}
 const elapsed=performance.now()-t;assert.equal(seen.size,160);assert.equal(peak,4);
 const {rows:[done]}=await pool.query("SELECT count(*)::int AS n FROM sb78.push_outbox WHERE id=ANY($1::varchar[]) AND status='sent' AND attempts=1 AND delivered_token_hashes=$2::jsonb AND lease_token IS NULL",[jobs,JSON.stringify([hash(token)])]);assert.equal(done.n,160);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.push_outbox WHERE id=ANY($1::varchar[]) AND status='skipped'",[expired])).rows[0].n,205);
 const [retry]=await seed(1,'retry'),calls=[];
 const fcm1=createRussianFcmDelivery({devices,messaging:{sendEachForMulticast:async p=>{calls.push(p.tokens);return {responses:p.tokens.map(t=>t===token?{success:true}:{success:false,error:{code:'messaging/server-unavailable'}})};}}});
 assert.equal(await createRussianPushOutbox({pool,deliver:fcm1}).runOnce(),true);
 const row=(await pool.query('SELECT status,attempts,delivered_token_hashes FROM sb78.push_outbox WHERE id=$1',[retry])).rows[0];
 assert.deepEqual(row,{status:'pending',attempts:1,delivered_token_hashes:[hash(token)]});
 await pool.query('UPDATE sb78.push_outbox SET next_attempt_at=clock_timestamp() WHERE id=$1',[retry]);
 const fcm2=createRussianFcmDelivery({devices,messaging:{sendEachForMulticast:async p=>{calls.push(p.tokens);return {responses:p.tokens.map(()=>({success:true}))};}}});
 assert.equal(await createRussianPushOutbox({pool,deliver:fcm2}).runOnce(),true);
 assert.deepEqual(calls[1],[other]);const final=(await pool.query('SELECT status,attempts,delivered_token_hashes FROM sb78.push_outbox WHERE id=$1',[retry])).rows[0];assert.equal(final.status,'sent');assert.equal(final.attempts,2);assert.equal(final.delivered_token_hashes.length,2);
 console.log('Push benchmark '+JSON.stringify({jobs:160,expiredJobs:205,parallelism:4,peakConcurrent:peak,elapsedMs:Math.round(elapsed),jobsPerSecond:Math.round(160000/elapsed),partialRetryAfterRestart:true,provider:'synthetic'}));
}finally{await pool.end();}
