import {MAX_RUN_POINTS} from '../shared/run-limits.js';
import {assertUserActive,requireActiveUser} from './user-status.js';
import {findRunCourse} from '../shared/run-courses.js';
import {leaderboardRef,addRankingAttempt,removeRankingAttempt,readCourseLeaderboard} from './run-leaderboard.js';
import {FieldPath} from 'firebase-admin/firestore';

import {RUN_CHUNK_POINTS,MAX_PERSONAL_RUNS,MAX_RUN_IDS,MAX_RUN_BODY_BYTES,PAGE_SIZE,MAX_KNOWN_IDS,fail,safeId,idOrFail,summary,preparePersonalRun,nextRunRate} from './run-record-policy.js';
export {RUN_CHUNK_POINTS,MAX_PERSONAL_RUNS,MAX_RUN_BODY_BYTES,splitRunTrace,preparePersonalRun,nextRunRate} from './run-record-policy.js';
const dataOf=s=>s.exists?s.data():null;
const rootFor=(db,uid)=>db.collection('runAccounts').doc(uid);
const refs=(db,uid,id)=>{const root=rootFor(db,uid);return {root,run:root.collection('runs').doc(id),deleted:root.collection('deletedRuns').doc(id),profile:db.collection('users').doc(uid)};};
export async function consumeRunRate(db,uid,kind,now=Date.now()){
 const root=rootFor(db,uid);
 await db.runTransaction(async tx=>{
  const snap=await tx.get(root),current=dataOf(snap)||{};
  tx.set(root,{rate:nextRunRate(current.rate,kind,now)},{merge:true});
 });
}
function assertProfile(snapshot){if(!snapshot.exists)throw fail('Профиль не найден',404);assertUserActive(snapshot.data());}
export async function saveServerRun(db,uid,body,now=Date.now(),lookup=findRunCourse){
 const prepared=preparePersonalRun(body,now,lookup),{id,chunks,traceHash}=prepared;
 const {root,run,deleted,profile}=refs(db,uid,id);
 return db.runTransaction(async tx=>{
  const record={...prepared.record};
  const [profileSnap,rootSnap,existing,tombstone]=await Promise.all([tx.get(profile),tx.get(root),tx.get(run),tx.get(deleted)]);
  assertProfile(profileSnap);
  if(tombstone.exists)throw fail('Пробежка была удалена',410,'RUN_DELETED');
  if(existing.exists){
   const v=existing.data();
   if(v.hash!==record.hash)throw fail('Пробежка с этим идентификатором уже сохранена',409,'RUN_CONFLICT');
   return {run:summary(id,v),created:false};
  }
  const account=dataOf(rootSnap)||{},count=Number(account.count)||0;
  if(count+(Number(account.tombstoneCount)||0)>=MAX_RUN_IDS)throw fail('Достигнут предел идентификаторов истории аккаунта',409,'RUN_ID_QUOTA');
  if(count>=MAX_PERSONAL_RUNS)throw fail('Хранилище пробежек заполнено. Удалите ненужные результаты.',409,'RUN_QUOTA');
  if(record.rankingEligible){
   const rankRef=leaderboardRef(db,uid,record.courseId,record.courseRevision),previous=await tx.get(rankRef);
   const rank=addRankingAttempt(dataOf(previous),{uid,courseId:record.courseId,courseRevision:record.courseRevision,id,elapsedMs:record.elapsedMs,traceHash});
   if(rank.duplicate){record.rankingEligible=false;record.courseStatus='duplicate';}
   else tx.set(rankRef,rank.entry);
  }
  tx.create(run,record);
  for(let i=0;i<chunks.length;i++)tx.create(run.collection('runTraceChunks').doc(String(i)),{payload:chunks[i]});
  tx.set(root,{count:count+1},{merge:true});
  return {run:summary(id,record),created:true};
 });
}
export async function getServerRun(db,uid,id){
 idOrFail(id);const {run}=refs(db,uid,id);
 // Read metadata and its exact chunk set atomically to avoid a concurrent delete
 // returning a partial track.
 return db.runTransaction(async tx=>{
  const snap=await tx.get(run);if(!snap.exists)throw fail('Пробежка не найдена',404,'RUN_NOT_FOUND');
  const v=snap.data();
  if(!Number.isInteger(v.chunkCount)||v.chunkCount<1||v.chunkCount>Math.ceil(MAX_RUN_POINTS/RUN_CHUNK_POINTS))throw fail('Повреждено хранилище пробежки',500,'RUN_STORAGE');
  const chunks=await Promise.all(Array.from({length:v.chunkCount},(_,i)=>tx.get(run.collection('runTraceChunks').doc(String(i)))));
  const points=[];
  for(const chunk of chunks){if(!chunk.exists)throw fail('Повреждено хранилище пробежки',500,'RUN_STORAGE');const values=JSON.parse(chunk.data().payload);if(!Array.isArray(values)||values.length>RUN_CHUNK_POINTS)throw fail('Повреждено хранилище пробежки',500,'RUN_STORAGE');points.push(...values);}
  if(points.length!==v.pointCount)throw fail('Повреждено хранилище пробежки',500,'RUN_STORAGE');
  return {run:{...summary(id,v),points}};
 });
}
export async function deleteServerRun(db,uid,id,now=Date.now()){
 idOrFail(id);const {root,run,deleted,profile}=refs(db,uid,id);
 return db.runTransaction(async tx=>{
  const [profileSnap,rootSnap,snap,tombstone]=await Promise.all([tx.get(profile),tx.get(root),tx.get(run),tx.get(deleted)]);
  assertProfile(profileSnap);
  if(tombstone.exists)return {deleted:true};
  const account=dataOf(rootSnap)||{},count=Number(account.count)||0,tombstoneCount=Number(account.tombstoneCount)||0;
  if(!snap.exists&&count+tombstoneCount>=MAX_RUN_IDS)throw fail('Достигнут предел идентификаторов истории аккаунта',409,'RUN_ID_QUOTA');
  if(snap.exists){
   const v=snap.data();
   if(!Number.isInteger(v.chunkCount)||v.chunkCount<1||v.chunkCount>Math.ceil(MAX_RUN_POINTS/RUN_CHUNK_POINTS))throw fail('Повреждено хранилище пробежки',500,'RUN_STORAGE');
   if(v.rankingEligible===true&&v.courseId&&v.courseRevision){
    const rankRef=leaderboardRef(db,uid,v.courseId,v.courseRevision),rankSnap=await tx.get(rankRef);
    if(rankSnap.exists){const next=removeRankingAttempt(rankSnap.data(),{uid,courseId:v.courseId,courseRevision:v.courseRevision,id});if(next)tx.set(rankRef,next);else tx.delete(rankRef);}
   }
   for(let i=0;i<v.chunkCount;i++)tx.delete(run.collection('runTraceChunks').doc(String(i)));
   tx.delete(run);
  }
  // A delete arriving before a delayed upload must still prevent resurrection.
  // Tombstones are bounded, and existing saved runs can always be deleted.
  tx.create(deleted,{deletedAt:now});
  tx.set(root,{count:Math.max(0,count-(snap.exists?1:0)),tombstoneCount:tombstoneCount+1},{merge:true});
  return {deleted:true};
 });
}
export async function listServerRuns(db,uid,body){
 const root=rootFor(db,uid);
 let query=root.collection('runs').orderBy('endedAt','desc').orderBy(FieldPath.documentId(),'desc');
 if(body.cursor!==undefined){
  const cursor=body.cursor;if(!cursor||!Number.isSafeInteger(cursor.endedAt)||!safeId(cursor.id))throw fail('Некорректная страница пробежек');
  query=query.startAfter(cursor.endedAt,cursor.id);
 }
 const known=body.knownIds===undefined?[]:body.knownIds;
 if(!Array.isArray(known)||known.length>MAX_KNOWN_IDS||known.some(id=>!safeId(id)))throw fail('Некорректные идентификаторы истории');
 const snapshot=await query.limit(PAGE_SIZE+1).get();
 const docs=snapshot.docs.slice(0,PAGE_SIZE);
 const deletedIds=(await Promise.all([...new Set(known)].map(async id=>(await root.collection('deletedRuns').doc(id).get()).exists?id:null))).filter(Boolean);
 const last=docs.at(-1);
 return {runs:docs.map(d=>summary(d.id,d.data())),deletedIds,nextCursor:snapshot.docs.length>PAGE_SIZE?{endedAt:last.data().endedAt,id:last.id}:null};
}
export async function runAction(db,uid,body,now=Date.now(),lookup=findRunCourse){
 if(!uid)throw fail('Требуется вход',401);
 await requireActiveUser(db,uid);
 if(!body||typeof body!=='object'||Array.isArray(body)||!['save','list','get','delete','leaderboard'].includes(body.action))throw fail('Неизвестное действие SB78 RUN');
 await consumeRunRate(db,uid,['save','delete'].includes(body.action)?'write':'read',now);
 if(Buffer.byteLength(JSON.stringify(body),'utf8')>MAX_RUN_BODY_BYTES)throw fail('Слишком большой GPS-трек',413,'RUN_BODY_LIMIT');
 if(body.action==='save')return saveServerRun(db,uid,body,now,lookup);
 if(Object.keys(body).some(k=>!({list:['action','cursor','knownIds'],get:['action','id'],delete:['action','id'],leaderboard:['action','courseId','courseRevision']}[body.action]||[]).includes(k)))throw fail('Запрос содержит неподдерживаемые поля');
 if(body.action==='leaderboard'){if(!safeId(body.courseId)||!safeId(body.courseRevision))throw fail('Некорректный маршрут');return readCourseLeaderboard(db,uid,body.courseId,body.courseRevision,lookup);}
 if(body.action==='list')return listServerRuns(db,uid,body);
 if(body.action==='get')return getServerRun(db,uid,body.id);
 return deleteServerRun(db,uid,body.id,now);
}
