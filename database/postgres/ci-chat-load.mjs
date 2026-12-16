import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianDirectChatService} from '../../server/russian-direct-chats.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true'||process.env.SB_POSTGRES_URL!=='postgres://sb78_api:fixture-ci-db-password-123@127.0.0.1:5432/postgres')throw Error('Disposable GitHub CI only');
const pool=createRussianPostgresPool(),uid=randomUUID(),blocked=randomUUID(),prefix='chatload_'+randomUUID(),peers=Array.from({length:105},()=>randomUUID()),at=new Date('2034-01-01T00:00:00Z');
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const directIds=peers.map(p=>'direct_'+hash([uid,p].sort())),trainingIds=peers.map((_,i)=>prefix+'_'+String(i+1).padStart(3,'0')),groups=trainingIds.map(t=>'training_'+t);
const direct=p=>createRussianDirectChatService({pool:p}),training=p=>createRussianTrainingService({pool:p,now:()=>Date.parse(at)});
const metrics={directInbox:[],trainingInbox:[],directHistory:[],trainingHistory:[]};
// Slower experimental aggregate, retained only for same-fixture comparison.
const experimentalInboxSql="WITH selected AS MATERIALIZED (SELECT t.id,t.title,t.sport,t.status,t.starts_at,c.updated_at,c.id AS chat_id,cm.training_last_read_seq\n    FROM sb78.training_members mine JOIN sb78.trainings t ON t.id=mine.training_id\n    JOIN sb78.chats c ON c.training_id=t.id AND c.id='training_'||t.id AND c.kind='group'\n    JOIN sb78.chat_members cm ON cm.chat_id=c.id AND cm.user_id=mine.user_id AND cm.left_at IS NULL\n    JOIN sb78.users u ON u.id=mine.user_id AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb\n    WHERE mine.user_id=$1 AND mine.status='joined' AND (($2::boolean AND t.status IN ('completed','cancelled')) OR (NOT $2::boolean AND t.status='active'))\n    ORDER BY c.updated_at DESC,t.id LIMIT 101),\n    sender_counts AS MATERIALIZED (\n      SELECT t.id,m.sender_user_id,count(*)::int AS n\n      FROM selected t JOIN sb78.chat_messages m ON m.chat_id=t.chat_id AND m.message_seq>t.training_last_read_seq\n      WHERE m.deleted_at IS NULL AND NOT m.moderation_hidden AND m.sender_user_id<>$1\n      GROUP BY t.id,m.sender_user_id\n    ), unread AS (\n      SELECT c.id,sum(c.n)::int AS n FROM sender_counts c\n      JOIN sb78.users s ON s.id=c.sender_user_id AND s.status='active'\n      JOIN sb78.users v ON v.id=$1\n      WHERE s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb\n      AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $1,false)\n      AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false)\n      GROUP BY c.id\n    ), participants AS (\n      SELECT t.id,count(*)::int AS n FROM selected t\n      JOIN sb78.training_members m ON m.training_id=t.id AND m.status='joined' GROUP BY t.id\n    )\n    SELECT t.*,COALESCE(p.n,0) AS participant_count,COALESCE(u.n,0) AS unread_count\n    FROM selected t LEFT JOIN participants p ON p.id=t.id LEFT JOIN unread u ON u.id=t.id\n    ORDER BY t.updated_at DESC,t.id";
async function measured(kind,work,check,record=true){
 let count=0,last;
 const p={query(...args){count++;last=args;return pool.query(...args);},async connect(){const db=await pool.connect();return {query(...args){count++;last=args;return db.query(...args);},release(){db.release();}};}};
 const t=performance.now(),value=await work(p),ms=performance.now()-t;check(value);
 if(record)metrics[kind].push({ms,count,bytes:Buffer.byteLength(JSON.stringify(value))});
 return {value,count,last};
}
const dcheck=r=>{assert.equal(r.chats.length,100);assert.deepEqual(r.chats.map(c=>c.chatId),directIds.slice(1).reverse().slice(0,100));assert.ok(r.chats.every(c=>c.unreadCount===30&&c.isFriend&&c.lastMessage));};
const gcheck=r=>{assert.equal(r.groups.length,100);assert.equal(r.hasMore,true);assert.ok(r.groups.every(c=>c.participantCount===3&&c.unreadCount===60&&!c.archived));};
const dhcheck=r=>{assert.equal(r.messages.length,50);assert.ok(r.nextCursor);assert.equal(new Set(r.messages.map(m=>m.id)).size,50);};
const ghcheck=r=>{assert.equal(r.messages.length,50);assert.ok(r.nextCursor);assert.ok(r.messages.every(m=>m.senderId!==blocked));assert.equal(new Set(r.messages.map(m=>m.id)).size,50);};
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status) SELECT id,'Synthetic chat participant','active' FROM unnest($1::varchar[]) id",[[uid,blocked,...peers]]);
 await pool.query("UPDATE sb78.users SET raw_profile=jsonb_build_object('blockedUserIds',jsonb_build_array($2::varchar,$3::varchar)) WHERE id=$1",[uid,blocked,peers[0]]);
 await pool.query("INSERT INTO sb78.friendships(user_id,friend_user_id) SELECT $1::varchar,id FROM unnest($2::varchar[]) id UNION ALL SELECT id,$1::varchar FROM unnest($2::varchar[]) id",[uid,peers]);
 await pool.query("INSERT INTO sb78.chats(id,kind,updated_at) SELECT id,'direct',$2::timestamptz+ord*interval '1 second' FROM unnest($1::varchar[]) WITH ORDINALITY t(id,ord)",[directIds,at]);
 await pool.query("INSERT INTO sb78.chat_members(chat_id,user_id) SELECT c,$3::varchar FROM unnest($1::varchar[]) c UNION ALL SELECT c,p FROM unnest($1::varchar[],$2::varchar[]) t(c,p)",[directIds,peers,uid]);
 await pool.query(`INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at,deleted_at,source_payload)
 SELECT 'dm_'||md5(c||':'||i)||md5('fixture:'||c||':'||i),c,CASE WHEN i%2=0 THEN $3 ELSE p END,
 CASE WHEN i%10=1 THEN NULL ELSE 'Synthetic direct message' END,$4::timestamptz+interval '0.123456 seconds',
 CASE WHEN i%10=1 THEN $4::timestamptz ELSE NULL END,CASE WHEN i%10=3 THEN jsonb_build_object('readAt',$4::timestamptz) ELSE '{}'::jsonb END
 FROM unnest($1::varchar[],$2::varchar[]) t(c,p) CROSS JOIN generate_series(1,100) i`,[directIds,peers,uid,at]);
 await pool.query("INSERT INTO sb78.trainings(id,owner_user_id,title,sport,status,starts_at) SELECT t,p,'Synthetic group','football','active',$3::timestamptz FROM unnest($1::varchar[],$2::varchar[]) v(t,p)",[trainingIds,peers,at]);
 // The first group's owner is blocked by the viewer, so its messages are
 // filtered. Put it outside the newest 100 groups.
 await pool.query("INSERT INTO sb78.chats(id,kind,training_id,updated_at) SELECT c,'group',t,$3::timestamptz+ord*interval '1 second' FROM unnest($1::varchar[],$2::varchar[]) WITH ORDINALITY v(c,t,ord)",[groups,trainingIds,at]);
 await pool.query("INSERT INTO sb78.training_members(training_id,user_id) SELECT t,p FROM unnest($1::varchar[],$2::varchar[]) v(t,p) UNION ALL SELECT t,$3::varchar FROM unnest($1::varchar[]) t UNION ALL SELECT t,$4::varchar FROM unnest($1::varchar[]) t",[trainingIds,peers,uid,blocked]);
 await pool.query("INSERT INTO sb78.chat_members(chat_id,user_id) SELECT c,p FROM unnest($1::varchar[],$2::varchar[]) v(c,p) UNION ALL SELECT c,$3::varchar FROM unnest($1::varchar[]) c UNION ALL SELECT c,$4::varchar FROM unnest($1::varchar[]) c",[groups,peers,uid,blocked]);
 await pool.query(`INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at,deleted_at,moderation_hidden)
 SELECT 'msg_'||md5(c||':'||i)||md5('fixture:'||c||':'||i),c,CASE WHEN i%10=0 THEN $3 WHEN i%10=1 THEN $4 ELSE p END,
 CASE WHEN i%10=2 THEN NULL ELSE 'Synthetic group message' END,$5::timestamptz+interval '0.123456 seconds',
 CASE WHEN i%10=2 THEN $5::timestamptz ELSE NULL END,i%10=3
 FROM unnest($1::varchar[],$2::varchar[]) v(c,p) CROSS JOIN generate_series(1,100) i`,[groups,peers,uid,blocked,at]);
 const d=await measured('directInbox',p=>direct(p).list(uid),dcheck,false);assert.equal(d.count,1);
 const g=await measured('trainingInbox',p=>training(p).inbox(uid),gcheck,false);assert.equal(g.count,2);
 const currentInboxSql=g.last[0];
 async function plan(sql){const {rows}=await pool.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,[uid,false]);const p=rows[0]['QUERY PLAN'][0];return {executionMs:Math.round(p['Execution Time']*100)/100,sharedHitBlocks:p.Plan['Shared Hit Blocks'],sharedReadBlocks:p.Plan['Shared Read Blocks']};}
 const prior=(await pool.query(experimentalInboxSql,[uid,false])).rows;
 const current=(await pool.query(currentInboxSql,[uid,false])).rows;
 assert.deepEqual(current,prior,'Experimental counts must preserve every selected inbox row');
 const experimental=await plan(experimentalInboxSql),selected=await plan(currentInboxSql);
 console.log('Training inbox plan comparison '+JSON.stringify({experimental,selected}));
 // Compare again with a partially-read marker and a suspended sender, not
 // just the uniform initial fixture. Restore fixtures before timing.
 const changed=groups.at(-1),sender=peers.at(-1);
 await pool.query("UPDATE sb78.chat_members SET training_last_read_seq=(SELECT min(message_seq) FROM sb78.chat_messages WHERE chat_id=$1) WHERE chat_id=$1 AND user_id=$2",[changed,uid]);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||'{\"isSuspended\":true}'::jsonb WHERE id=$1",[sender]);
 try{assert.deepEqual((await pool.query(currentInboxSql,[uid,false])).rows,(await pool.query(experimentalInboxSql,[uid,false])).rows);}
 finally{await pool.query("UPDATE sb78.users SET raw_profile=raw_profile-'isSuspended' WHERE id=$1",[sender]);await pool.query("UPDATE sb78.chat_members SET training_last_read_seq=0 WHERE chat_id=$1 AND user_id=$2",[changed,uid]);}
 const dh=await measured('directHistory',p=>direct(p).history(uid,{targetUserId:peers.at(-1)}),dhcheck,false);
 const gh=await measured('trainingHistory',p=>training(p).messages(uid,{trainingId:trainingIds.at(-1)}),ghcheck,false);
 const olderD=await direct(pool).history(uid,{targetUserId:peers.at(-1),beforeId:dh.value.nextCursor});
 const olderG=await training(pool).messages(uid,{trainingId:trainingIds.at(-1),before:new Date(gh.value.nextCursor.before).toISOString(),beforeId:gh.value.nextCursor.beforeId});
 assert.equal(olderD.messages.length,50);assert.equal(new Set([...dh.value.messages,...olderD.messages].map(m=>m.id)).size,100);
 assert.equal(olderG.messages.length,20);assert.equal(new Set([...gh.value.messages,...olderG.messages].map(m=>m.id)).size,70);
 await assert.rejects(direct(pool).history(uid,{targetUserId:peers[0]}),{code:'SOCIAL_ACCESS_DENIED'});
 for(let round=0;round<3;round++)await Promise.all(Array.from({length:8},(_,i)=>{
 const [kind,work,check]=[
 ['directInbox',p=>direct(p).list(uid),dcheck],['trainingInbox',p=>training(p).inbox(uid),gcheck],
 ['directHistory',p=>direct(p).history(uid,{targetUserId:peers.at(-1)}),dhcheck],['trainingHistory',p=>training(p).messages(uid,{trainingId:trainingIds.at(-1)}),ghcheck]][i%4];
 return measured(kind,work,check);
 }));
 assert.ok(metrics.directInbox.every(x=>x.count===1));assert.ok(metrics.trainingInbox.every(x=>x.count===2));
 assert.ok(metrics.directHistory.every(x=>x.count<=8));assert.ok(metrics.trainingHistory.every(x=>x.count<=6));
 const latest=dh.value.messages[0];await direct(pool).read(uid,{targetUserId:peers.at(-1),messageId:latest.id});
 assert.equal((await direct(pool).unread(uid,{targetUserId:peers.at(-1)})).unreadCount,0);
 const newest=gh.value.readThroughId;const result=await training(pool).read(uid,{trainingId:trainingIds.at(-1),messageId:newest});
 assert.ok(result.unreadCount<=60);
 const again=await training(pool).read(uid,{trainingId:trainingIds.at(-1),messageId:gh.value.messages[0].id});assert.equal(again.unreadCount,result.unreadCount);
 const report={fixture:{directChats:105,trainingChats:105,messages:21000,parallelClients:8,requests:24},paths:{}};
 for(const [k,v] of Object.entries(metrics)){const times=v.map(x=>x.ms).sort((a,b)=>a-b);report.paths[k]={requests:v.length,p50Ms:Math.round(times[Math.floor(times.length/2)]),p95Ms:Math.round(times[Math.ceil(times.length*.95)-1]),maxSqlQueries:Math.max(...v.map(x=>x.count)),maxResponseBytes:Math.max(...v.map(x=>x.bytes))};}
 console.log('Chat benchmark '+JSON.stringify(report));
}finally{await pool.end();}
