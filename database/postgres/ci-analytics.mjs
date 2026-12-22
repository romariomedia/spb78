import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianAnalytics,createRussianAnalyticsAdmin,pruneRussianAnalytics} from '../../server/russian-analytics.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),c=randomUUID(),sid=randomUUID(),sid2=randomUUID(),email='analytics-admin@example.test';
let clock=Date.parse('2027-01-05T00:00:00+03:00');
const api=createRussianAnalytics({pool,adminEmail:email,now:()=>clock}),admin=createRussianAnalyticsAdmin({pool,adminEmail:email,now:()=>clock,requireAdmin:async t=>t==='fixture'?{authorized:true,email}:null});
try{
 for(const [uid,mail,raw] of [[a,'analytics-user@example.test',{}],[b,email,{}],[c,'analytics-demo@example.test',{isDemo:true}]])await pool.query("INSERT INTO sb78.users(id,display_name,email_normalized,status,raw_profile,created_at) VALUES($1,'Synthetic analytics','' || $2,'active',$3::jsonb,$4)",[uid,mail,JSON.stringify(raw),new Date(clock)]);
 await assert.rejects(admin.dashboard('ordinary'),{code:'ADMIN_ACCESS_DENIED'});
 const baseline=await admin.dashboard('fixture');assert.equal(baseline.metrics.dau,null);assert.equal(baseline.metrics.realRevenue7dRub,null);
 assert.equal((await api.pulse(b,{sessionId:sid,seq:0,activeSeconds:90})).excluded,true);
 assert.equal((await api.pulse(c,{sessionId:sid,seq:0,activeSeconds:90})).excluded,true);
 assert.equal((await api.pulse(a,{sessionId:sid,seq:0,activeSeconds:90})).creditedSeconds,0);
 clock+=30000;
 const pair=await Promise.all([api.pulse(a,{sessionId:sid,seq:1,activeSeconds:90}),api.pulse(a,{sessionId:sid,seq:1,activeSeconds:90})]);
 assert.equal(pair.reduce((n,r)=>n+r.creditedSeconds,0),30);
 assert.equal((await api.pulse(a,{sessionId:sid2,seq:0,activeSeconds:90})).creditedSeconds,0);
 clock+=10000;
 const tabs=await Promise.all([api.pulse(a,{sessionId:sid,seq:2,activeSeconds:90}),api.pulse(a,{sessionId:sid2,seq:1,activeSeconds:90})]);
 assert.equal(tabs.reduce((n,r)=>n+r.creditedSeconds,0),10);
 const data=await admin.dashboard('fixture');assert.equal(data.metrics.dau,1);assert.equal(data.metrics.wau,1);assert.equal(data.coverageDays7d,1);assert.equal(data.daily.at(-1).activeSeconds,40);assert.equal(data.daily.at(-1).sessions,2);assert.equal(data.daily[0].dau,null);assert.equal(data.metrics.retentionD7,null);
 // New-account activation and repeat participation come from durable rows.
 const d=randomUUID(),held='growth_held_'+randomUUID(),future='growth_future_'+randomUUID(),cancelled='growth_cancel_'+randomUUID(),draft='growth_draft_'+randomUUID();
 const priorAt=new Date(clock-4*86400000);
 await pool.query("INSERT INTO sb78.users(id,display_name,email_normalized,status,created_at) VALUES($1,'Synthetic trainee',$2,'active',$3)",[d,d+'@example.test',priorAt]);
 for(const [id,owner,kind,status,start,payload] of [[held,d,'user','completed',clock-3*3600000,{}],[future,null,'official','active',clock+86400000,{officialStatus:'published'}],[cancelled,null,'official','cancelled',clock-4*3600000,{officialStatus:'cancelled',officialPublishedAt:new Date(clock-86400000).toISOString()}],[draft,null,'official','active',clock+2*86400000,{officialStatus:'draft'}]])await pool.query("INSERT INTO sb78.trainings(id,owner_user_id,organizer_type,title,status,starts_at,source_payload) VALUES($1,$2,$3,'Synthetic growth',$4,$5,$6::jsonb)",[id,owner,kind,status,new Date(start),JSON.stringify(payload)]);
 await pool.query("INSERT INTO sb78.training_members(training_id,user_id,joined_at) VALUES($1,$2,$3),($4,$5,$6)",[held,d,new Date(clock-4*3600000),future,a,new Date(clock)]);
 for(const [uid,at] of [[d,clock-2*86400000],[d,clock],[c,clock]])await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[uid,new Date(at),held]);
 const after=await admin.dashboard('fixture');
 for(const [k,delta] of Object.entries({newBooked7d:2,newCredited7d:1,attended7d:1,repeated7d:1,due7d:2,held7d:1,officialUpcoming7d:1,officialDrafts:1}))assert.equal(after.growth[k]-data.growth[k],delta,k);
 await pool.query("UPDATE sb78.users SET status='suspended' WHERE id=$1",[a]);await assert.rejects(api.pulse(a,{sessionId:sid,seq:3,activeSeconds:90}),{code:'SOCIAL_ACCESS_DENIED'});
 await pool.query("INSERT INTO sb78.analytics_daily(user_id,day,first_seen_at,last_seen_at) VALUES($1,'2026-01-01','2026-01-01','2026-01-01')",[a]);
 assert.ok(await pruneRussianAnalytics(pool,clock)>=1);
 console.log('Analytics observed coverage, excluded accounts, concurrent pulse and retention passed');
}finally{await pool.end();}
