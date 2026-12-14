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
 await pool.query("UPDATE sb78.users SET status='suspended' WHERE id=$1",[a]);await assert.rejects(api.pulse(a,{sessionId:sid,seq:3,activeSeconds:90}),{code:'SOCIAL_ACCESS_DENIED'});
 await pool.query("INSERT INTO sb78.analytics_daily(user_id,day,first_seen_at,last_seen_at) VALUES($1,'2026-01-01','2026-01-01','2026-01-01')",[a]);
 assert.ok(await pruneRussianAnalytics(pool,clock)>=1);
 console.log('Analytics observed coverage, excluded accounts, concurrent pulse and retention passed');
}finally{await pool.end();}
