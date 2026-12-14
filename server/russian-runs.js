import {createHash} from 'node:crypto';
import {findRunCourse,RUN_COURSES} from '../shared/run-courses.js';
import {MAX_RUN_POINTS,RUN_RANKING_CONSENT_VERSION} from '../shared/run-limits.js';
import {compileVerifiedCourse} from './run-course-policy.js';
import {RUN_CHUNK_POINTS,MAX_PERSONAL_RUNS,MAX_RUN_IDS,MAX_RUN_BODY_BYTES,PAGE_SIZE,MAX_KNOWN_IDS,fail,safeId,idOrFail,summary,preparePersonalRun,nextRunRate} from './run-record-policy.js';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const denied=()=>fail('Нет доступа',403,'RUN_ACCESS_DENIED');
const bad=()=>fail('Некорректный запрос');
const storage=()=>fail('Повреждено хранилище пробежки',503,'RUN_STORAGE');
const tx=async(pool,work)=>{
 const db=await pool.connect();
 try{await db.query('BEGIN');const result=await work(db);await db.query('COMMIT');return result;}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
};
async function active(db,uid){
 const {rows:[u]}=await db.query("SELECT status,raw_profile FROM sb78.users WHERE id=$1 FOR UPDATE",[uid]);
 if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw denied();
}
export function createRussianRunService({pool,now=Date.now,lookup=findRunCourse}={}){
 if(!pool)throw storage();
 async function rate(uid,kind,at){
  await tx(pool,async db=>{
   await active(db,uid);
   await db.query('INSERT INTO sb78.run_accounts(user_id) VALUES($1) ON CONFLICT DO NOTHING',[uid]);
   const {rows:[r]}=await db.query('SELECT rate FROM sb78.run_accounts WHERE user_id=$1 FOR UPDATE',[uid]);
   await db.query('UPDATE sb78.run_accounts SET rate=$2::jsonb WHERE user_id=$1',[uid,JSON.stringify(nextRunRate(r.rate,kind,at))]);
  });
 }
 async function save(db,uid,body,at){
  const {id,chunks,traceHash,record}=preparePersonalRun(body,at,lookup);
  if((await db.query('SELECT 1 FROM sb78.deleted_runs WHERE user_id=$1 AND id=$2',[uid,id])).rowCount)throw fail('Пробежка была удалена',410,'RUN_DELETED');
  const {rows:[old]}=await db.query('SELECT record FROM sb78.personal_runs WHERE user_id=$1 AND id=$2',[uid,id]);
  if(old){if(old.record.hash!==record.hash)throw fail('Пробежка уже сохранена',409,'RUN_CONFLICT');return {run:summary(id,old.record),created:false};}
  const {rows:[counts]}=await db.query('SELECT (SELECT count(*)::int FROM sb78.personal_runs WHERE user_id=$1) AS runs,(SELECT count(*)::int FROM sb78.deleted_runs WHERE user_id=$1) AS deleted',[uid]);
  if(counts.runs+counts.deleted>=MAX_RUN_IDS)throw fail('Лимит идентификаторов',409,'RUN_ID_QUOTA');
  if(counts.runs>=MAX_PERSONAL_RUNS)throw fail('Хранилище заполнено',409,'RUN_QUOTA');
  if(record.rankingEligible){
   const {rowCount}=await db.query("SELECT 1 FROM sb78.personal_runs WHERE user_id=$1 AND trace_hash=$2 AND record->>'courseId'=$3 AND record->>'courseRevision'=$4 AND record->>'rankingEligible'='true' AND record->>'rankingConsent'=$5",[uid,traceHash,record.courseId,record.courseRevision,RUN_RANKING_CONSENT_VERSION]);
   if(rowCount){record.rankingEligible=false;record.courseStatus='duplicate';}
  }
  await db.query('INSERT INTO sb78.personal_runs(user_id,id,record,ended_at,trace_hash) VALUES($1,$2,$3::jsonb,$4,$5)',[uid,id,JSON.stringify(record),record.endedAt,traceHash]);
  for(let i=0;i<chunks.length;i++)await db.query('INSERT INTO sb78.run_trace_chunks(user_id,run_id,chunk_index,payload) VALUES($1,$2,$3,$4)',[uid,id,i,chunks[i]]);
  return {run:summary(id,record),created:true};
 }
 async function get(db,uid,id){
  idOrFail(id);
  const {rows:[r]}=await db.query('SELECT record FROM sb78.personal_runs WHERE user_id=$1 AND id=$2',[uid,id]);
  if(!r)throw fail('Пробежка не найдена',404,'RUN_NOT_FOUND');
  const v=r.record;
  if(!Number.isInteger(v.chunkCount)||v.chunkCount<1||v.chunkCount>Math.ceil(MAX_RUN_POINTS/RUN_CHUNK_POINTS))throw storage();
  const {rows}=await db.query('SELECT chunk_index,payload FROM sb78.run_trace_chunks WHERE user_id=$1 AND run_id=$2 ORDER BY chunk_index',[uid,id]);
  if(rows.length!==v.chunkCount)throw storage();
  const points=[];
  for(let i=0;i<rows.length;i++){
   let p;try{p=JSON.parse(rows[i].payload);}catch{throw storage();}
   if(rows[i].chunk_index!==i||!Array.isArray(p)||p.length<1||p.length>RUN_CHUNK_POINTS)throw storage();
   points.push(...p);
  }
  if(points.length!==v.pointCount)throw storage();
  return {run:{...summary(id,v),points}};
 }
 async function remove(db,uid,id,at){
  idOrFail(id);
  if((await db.query('SELECT 1 FROM sb78.deleted_runs WHERE user_id=$1 AND id=$2',[uid,id])).rowCount)return {deleted:true};
  const removed=await db.query('DELETE FROM sb78.personal_runs WHERE user_id=$1 AND id=$2',[uid,id]);
  if(!removed.rowCount){
   const {rows:[c]}=await db.query('SELECT (SELECT count(*)::int FROM sb78.personal_runs WHERE user_id=$1)+(SELECT count(*)::int FROM sb78.deleted_runs WHERE user_id=$1) AS total',[uid]);
   if(c.total>=MAX_RUN_IDS)throw fail('Лимит идентификаторов',409,'RUN_ID_QUOTA');
  }
  await db.query('INSERT INTO sb78.deleted_runs(user_id,id,deleted_at) VALUES($1,$2,$3)',[uid,id,new Date(at)]);
  return {deleted:true};
 }
 async function list(db,uid,body){
  const cursor=body.cursor;
  if(cursor!==undefined&&(!cursor||!Number.isSafeInteger(cursor.endedAt)||!safeId(cursor.id)))throw bad();
  const known=body.knownIds??[];
  if(!Array.isArray(known)||known.length>MAX_KNOWN_IDS||known.some(id=>!safeId(id)))throw bad();
  const {rows}=await db.query('SELECT id,record,ended_at FROM sb78.personal_runs WHERE user_id=$1 AND ($2::bigint IS NULL OR (ended_at,id)<($2::bigint,$3::varchar)) ORDER BY ended_at DESC,id DESC LIMIT $4',[uid,cursor?.endedAt??null,cursor?.id??null,PAGE_SIZE+1]);
  const deleted=new Set((await db.query('SELECT id FROM sb78.deleted_runs WHERE user_id=$1 AND id=ANY($2::varchar[])',[uid,known])).rows.map(r=>r.id));
  const page=rows.slice(0,PAGE_SIZE),last=page.at(-1);
  return {runs:page.map(r=>summary(r.id,r.record)),deletedIds:[...new Set(known)].filter(id=>deleted.has(id)),nextCursor:rows.length>PAGE_SIZE?{endedAt:Number(last.ended_at),id:last.id}:null};
 }
 async function leaderboard(db,uid,body){
  const {courseId,courseRevision}=body;
  if(!safeId(courseId)||!safeId(courseRevision))throw bad();
  const course=lookup(courseId);
  if(course?.revision!==courseRevision||!compileVerifiedCourse(course))return {available:false,entries:[]};
  const {rows}=await db.query("SELECT r.user_id,min((r.record->>'elapsedMs')::bigint) AS elapsed FROM sb78.personal_runs r JOIN sb78.users u ON u.id=r.user_id WHERE r.record->>'courseId'=$1 AND r.record->>'courseRevision'=$2 AND r.record->>'rankingEligible'='true' AND r.record->>'rankingConsent'=$3 AND r.record->>'activity'='run' AND r.record->>'courseStatus'='passed' AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb GROUP BY r.user_id ORDER BY elapsed,r.user_id LIMIT 50",[courseId,courseRevision,RUN_RANKING_CONSENT_VERSION]);
  return {available:true,entries:rows.map((r,i)=>({rank:i+1,alias:'Атлет '+digest([r.user_id,courseId,courseRevision]).slice(0,10).toUpperCase(),elapsedMs:Number(r.elapsed),isMine:r.user_id===uid}))};
 }
 return Object.freeze({
  async courses(uid){return tx(pool,async db=>{await active(db,uid);return {courses:RUN_COURSES};});},
  async action(uid,body){
   if(typeof uid!=='string'||!uid||!body||typeof body!=='object'||Array.isArray(body)||!['save','list','get','delete','leaderboard'].includes(body.action))throw bad();
   const at=now();
   await rate(uid,['save','delete'].includes(body.action)?'write':'read',at);
   if(Buffer.byteLength(JSON.stringify(body),'utf8')>MAX_RUN_BODY_BYTES)throw fail('Слишком большой GPS-трек',413,'RUN_BODY_LIMIT');
   if(body.action!=='save'&&Object.keys(body).some(k=>!({list:['action','cursor','knownIds'],get:['action','id'],delete:['action','id'],leaderboard:['action','courseId','courseRevision']}[body.action]).includes(k)))throw bad();
   return tx(pool,async db=>{
    await active(db,uid);
    if(body.action==='save')return save(db,uid,body,at);
    if(body.action==='list')return list(db,uid,body);
    if(body.action==='get')return get(db,uid,body.id);
    if(body.action==='delete')return remove(db,uid,body.id,at);
    return leaderboard(db,uid,body);
   });
  }
 });
}
