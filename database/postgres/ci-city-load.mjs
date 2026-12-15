import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianCityMeetings} from '../../server/russian-city-meetings.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),prefix='load_'+randomUUID(),owner=randomUUID(),viewer=randomUUID(),blocked=randomUUID(),catalogId=prefix,at=Date.parse('2026-12-15T00:00:00Z');
const counts=[];
const metered={async connect(){const db=await pool.connect();let queries=0;return {query(...args){queries++;return db.query(...args);},release(){counts.push(queries);db.release();}};}};
const svc=createRussianCityMeetings({pool:metered,now:()=>at});
try{
 for(const uid of [owner,viewer,blocked])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic load','active')",[uid]);
 await pool.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{blockedUserIds}',$2::jsonb,true) WHERE id=$1",[viewer,JSON.stringify([blocked])]);
 await pool.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,published) VALUES('rink',$1,'spb','{}',true)",[catalogId]);
 await pool.query("INSERT INTO sb78.city_meetings(id,kind,catalog_id,owner_user_id,title,starts_at,capacity) SELECT $1::varchar||'_'||i,'rink',$1::varchar,$2,'Synthetic load group',$3::timestamptz+i*interval '1 minute',10 FROM generate_series(1,105) i",[prefix,owner,new Date(at+86400000)]);
 await pool.query("INSERT INTO sb78.city_meeting_members(meeting_id,user_id) SELECT m.id,u.id FROM sb78.city_meetings m CROSS JOIN unnest($2::varchar[]) u(id) WHERE m.catalog_id=$1",[catalogId,[owner,viewer,blocked]]);
 await pool.query("INSERT INTO sb78.city_meeting_messages(id,meeting_id,sender_user_id,content,created_at,moderation_hidden) SELECT m.id||'_'||i,m.id,CASE WHEN i%10=0 THEN $2::varchar WHEN i%10=1 THEN $3::varchar ELSE $4::varchar END,'Synthetic load message',$5::timestamptz+i*interval '1 second',i%10=2 FROM sb78.city_meetings m CROSS JOIN generate_series(1,100) i WHERE m.catalog_id=$1",[catalogId,viewer,blocked,owner,new Date(at-3600000)]);
 const verify=result=>{assert.equal(result.meetings.length,100);assert.equal(result.hasMore,true);assert.ok(result.meetings.every(m=>m.count===3&&m.joined&&m.unreadCount===70));};
 verify(await svc.inbox(viewer));
 const times=[];
 for(let round=0;round<3;round++)await Promise.all(Array.from({length:8},async()=>{const t=performance.now();verify(await svc.inbox(viewer));times.push(performance.now()-t);}));
 assert.ok(counts.every(n=>n<=6),'Inbox SQL query count must remain bounded independently of group count');
 times.sort((a,b)=>a-b);
 console.log(JSON.stringify({fixture:{groups:105,messages:10500,parallelClients:8,requests:times.length},maxSqlQueries:Math.max(...counts),p50Ms:Math.round(times[Math.floor(times.length*0.5)]),p95Ms:Math.round(times[Math.ceil(times.length*0.95)-1])}));
}finally{await pool.end();}
