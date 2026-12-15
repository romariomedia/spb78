import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianDbMaintenance} from '../../server/russian-db-maintenance.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),chat='direct_'+randomUUID(),svc=createRussianDbMaintenance({pool});
try{
 for(const uid of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic maintenance','active')",[uid]);
 await pool.query("INSERT INTO sb78.chats(id,kind) VALUES($1,'direct')",[chat]);
 await pool.query('INSERT INTO sb78.chat_members(chat_id,user_id) VALUES($1,$2),($1,$3)',[chat,a,b]);
 async function job(status,expiryAge,nextAge,leased=false){
  const id='push_'+randomUUID(),messageId='dm_'+randomUUID(),lease=leased?randomUUID():null;
  await pool.query('INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at) VALUES($1,$2,$3,$4,now())',[messageId,chat,a,'Synthetic message']);
  await pool.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,message_id,kind,status,expires_at,next_attempt_at,lease_token,lease_until,created_at) VALUES($1,$2,$3,'direct_message',$4,now()-$5::int*interval '1 day',now()-$6::int*interval '1 day',$7,CASE WHEN $7::uuid IS NULL THEN NULL ELSE now()+interval '1 hour' END,now()-interval '90 days')",[id,b,messageId,status,expiryAge,nextAge,lease]);
  return {id,messageId};
 }
 const expired=await Promise.all(['sent','failed','skipped'].map(s=>job(s,45,45)));
 const protectedJobs=[await job('pending',45,45),await job('processing',45,45,true),await job('sent',15,45),await job('failed',45,15),await job('skipped',45,45,true)];
 const exists=async id=>(await pool.query('SELECT id FROM sb78.push_outbox WHERE id=$1',[id])).rowCount===1;
 assert.ok((await svc.preview()).candidatesInBatch>=3);
 for(const j of expired)assert.equal(await exists(j.id),true);
 await assert.rejects(pool.query('DELETE FROM sb78.push_outbox WHERE id=$1',[protectedJobs[0].id]),{code:'42501'});
 await assert.rejects(pool.query('SELECT sb78.purge_expired_push_jobs(501)'),{code:'22023'});
 await assert.rejects(pool.query('SELECT sb78.purge_expired_push_jobs(NULL)'),{code:'22023'});
 assert.equal((await svc.purgeBatch(1)).deleted,1);
 for(let i=0;i<20;i++){if((await svc.purgeBatch()).deleted<500)break;}
 for(const j of expired){assert.equal(await exists(j.id),false);assert.equal((await pool.query('SELECT id FROM sb78.chat_messages WHERE id=$1',[j.messageId])).rowCount,1);}
 for(const j of protectedJobs)assert.equal(await exists(j.id),true);
 assert.equal((await svc.purgeBatch()).deleted,0);
 const storage=await svc.storage();assert.equal(storage.schema,'sb78');assert.ok(BigInt(storage.totalBytes)>0n);assert.ok(storage.tables.some(t=>t.table==='push_outbox'));assert.ok(!storage.tables.some(t=>t.table==='users'&&'id' in t));
 console.log('Bounded terminal push retention, immutable messages, protected jobs, least privilege and storage metrics passed');
}finally{await pool.end();}
