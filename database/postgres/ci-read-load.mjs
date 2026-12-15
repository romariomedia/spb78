import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
import {createRussianCityDirectory} from '../../server/russian-city-directory.js';
// A committed fixture is deliberately kept for the disposable backup/restore
// rehearsal. Never run this script on a real VPS or against user data.
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true'||process.env.SB_POSTGRES_URL!=='postgres://sb78_api:fixture-ci-db-password-123@127.0.0.1:5432/postgres')throw Error('Disposable GitHub CI only');
const pool=createRussianPostgresPool(),prefix='readload_'+randomUUID(),uid=randomUUID(),other=randomUUID(),at=Date.parse('2032-03-01T00:00:00Z');
const id=i=>prefix+'_'+String(i).padStart(6,'0');
const date=new Date(at);
const cases={
 home:{times:[],queries:[],bytes:[]},
 archive:{times:[],queries:[],bytes:[]},
 events:{times:[],queries:[],bytes:[]}
};
const sampled={};
async function run(kind,verify,work,record=true){
 let count=0,last;
 const metered={query(...args){count++;last=args;return pool.query(...args);}};
 const t=performance.now(),value=await work(metered);
 const elapsed=performance.now()-t;verify(value);
 assert.equal(count,2,'Read path must remain two SQL statements');
 if(record){const x=cases[kind];x.times.push(elapsed);x.queries.push(count);x.bytes.push(Buffer.byteLength(JSON.stringify(value)));sampled[kind]=last;}
 return value;
}
const training=p=>createRussianTrainingService({pool:p,now:()=>at});
const city=p=>createRussianCityDirectory({pool:p,now:()=>at});
const home=p=>training(p).home(uid,{cityId:'khb'});
const history=p=>training(p).list(uid,{cityId:'khb',history:true});
const events=p=>city(p).list(uid,{kind:'event',city:'spb',limit:100});
const homeCheck=r=>{assert.deepEqual(r.trainings.map(x=>x.id),[20001,20002,20003,20004].map(id));assert.ok(r.trainings.every(x=>x.participantIds.length===1&&x.participantIds[0]===other));};
const archiveCheck=r=>{assert.equal(r.trainings.length,100);assert.deepEqual(r.trainings.map(x=>x.id),Array.from({length:100},(_,i)=>id(120-i)));assert.ok(r.trainings.every(x=>x.participantIds.includes(uid)&&x.status==='completed'));};
const eventCheck=r=>{assert.deepEqual(r.items.map(x=>x.id),Array.from({length:100},(_,i)=>id(20001+i)));assert.equal(r.nextCursor,id(20100));};
function summary(x){const t=x.times.slice().sort((a,b)=>a-b);return {requests:t.length,p50Ms:Math.round(t[Math.floor(t.length*.5)]),p95Ms:Math.round(t[Math.ceil(t.length*.95)-1]),maxMs:Math.round(t.at(-1)),maxSqlQueries:Math.max(...x.queries),maxResponseBytes:Math.max(...x.bytes)};}
function scans(n,out=[]){if(n['Index Name'])out.push(n['Index Name']);for(const child of n.Plans??[])scans(child,out);return out;}
try{
 for(const u of [uid,other])await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile) VALUES($1,'Synthetic performance user','active','{\"cityId\":\"khb\"}')",[u]);
 // 20k historical records, 300 active candidates, 120 joined histories.
 // Different-city and unpublished official rows exercise the home filter.
 await pool.query(`INSERT INTO sb78.trainings(id,owner_user_id,organizer_type,title,status,starts_at,source_payload)
 SELECT $1||'_'||lpad(i::text,6,'0'),$2,'user','Synthetic historical','completed',$3::timestamptz-interval '60 days'+i*interval '1 minute',jsonb_build_object('cityId','khb','title','Synthetic historical')
 FROM generate_series(1,20000) i`,[prefix,other,date]);
 await pool.query(`INSERT INTO sb78.trainings(id,owner_user_id,organizer_type,title,status,starts_at,source_payload)
 SELECT $1||'_'||lpad(i::text,6,'0'),$2,'user','Synthetic upcoming','active',$3::timestamptz+(i-20000)*interval '1 minute',jsonb_build_object('cityId','khb','title','Synthetic upcoming')
 FROM generate_series(20001,20300) i`,[prefix,other,date]);
 await pool.query(`INSERT INTO sb78.trainings(id,owner_user_id,organizer_type,title,status,starts_at,source_payload)
 VALUES($1,$3,'official','Unpublished','active',$4::timestamptz,'{"cityId":"khb","officialStatus":"draft"}'),($2,$3,'user','Other city','active',$4::timestamptz,'{"cityId":"spb"}')`,[id(20301),id(20302),other,date]);
 await pool.query("INSERT INTO sb78.training_members(training_id,user_id) SELECT id,$2 FROM sb78.trainings WHERE id LIKE $1 AND status='active'",[prefix+'_%',other]);
 await pool.query("INSERT INTO sb78.training_members(training_id,user_id) SELECT id,$2 FROM sb78.trainings WHERE id LIKE $1 AND id<=$3",[prefix+'_%',uid,id(120)]);
 // 20k expired-but-not-yet-archived events, 160 current, one outside the 30-day window.
 await pool.query(`INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published)
 SELECT 'event',$1||'_'||lpad(i::text,6,'0'),'spb',jsonb_build_object('title','Synthetic expired'),$2::timestamptz-interval '1 day',true FROM generate_series(1,20000) i`,[prefix,date]);
 await pool.query(`INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published)
 SELECT 'event',$1||'_'||lpad(i::text,6,'0'),'spb',jsonb_build_object('title','Synthetic upcoming'),$2::timestamptz+interval '1 day',true FROM generate_series(20001,20160) i`,[prefix,date]);
 await pool.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published) VALUES('event',$1,'spb','{}',$2::timestamptz+interval '31 days',true),('event',$3,'spb','{}',$2::timestamptz+interval '1 day',false)",[id(20161),date,id(20162)]);
 await run('home',homeCheck,home,false);await run('archive',archiveCheck,history,false);await run('events',eventCheck,events,false);
 const last=await city(pool).list(uid,{kind:'event',city:'spb',limit:100,cursor:id(20100)});
 assert.deepEqual(last.items.map(x=>x.id),Array.from({length:60},(_,i)=>id(20101+i)));assert.equal(last.nextCursor,null);
 for(let round=0;round<3;round++)await Promise.all(Array.from({length:8},(_,i)=>{const [k,v,w]=[['home',homeCheck,home],['archive',archiveCheck,history],['events',eventCheck,events]][(round*8+i)%3];return run(k,v,w);}));
 const report={fixture:{historicalTrainings:20000,upcomingTrainings:300,joinedHistory:120,expiredEvents:20000,upcomingEvents:160,parallelClients:8,requests:24},paths:{}};
 for(const k of Object.keys(cases)){
  const [sql,args]=sampled[k];const {rows}=await pool.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,args);const plan=rows[0]['QUERY PLAN'][0];
  report.paths[k]={...summary(cases[k]),executionMs:Math.round(plan['Execution Time']*100)/100,sharedHitBlocks:plan.Plan['Shared Hit Blocks'],sharedReadBlocks:plan.Plan['Shared Read Blocks'],indexes:[...new Set(scans(plan.Plan))]};
 }
 // Timing is reported, not used as a fragile shared-runner SLO. The real gate
 // is bounded query count, correct filtering/order and complete pagination.
 console.log('Read paths benchmark '+JSON.stringify(report));
}finally{await pool.end();}
