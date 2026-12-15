import {bikePeakKmh,validBikePeak} from '../shared/bike-peak.js';
import {createHash} from 'node:crypto';
import {cleanRunPoints,validateRunTrace} from './run-policy.js';
import {RUN_RANKING_CONSENT_VERSION,RUN_SYNC_CONSENT_VERSION,MAX_RUN_POINTS,isGpsActivity} from '../shared/run-limits.js';
import {findRunCourse} from '../shared/run-courses.js';
import {checkRequestedCourse} from './run-course-policy.js';
export const RUN_CHUNK_POINTS=500;
export const MAX_PERSONAL_RUNS=200;
export const MAX_RUN_IDS=10000;
export const MAX_RUN_BODY_BYTES=2*1024*1024;
const MAX_CHUNK_BYTES=100*1024;
export const PAGE_SIZE=30;
export const MAX_KNOWN_IDS=60;
const WINDOW_MS=60000;
const RATE={read:90,write:20};
export const fail=(message,status=400,code='RUN_INVALID')=>Object.assign(new Error(message),{status,code});
export const safeId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id)&&!/^__.*__$/.test(id);
export const idOrFail=id=>{if(!safeId(id))throw fail('Некорректный идентификатор пробежки');return id;};
export const summary=(id,v)=>({id,activity:v.activity==='bike'?'bike':'run',startedAt:v.startedAt,endedAt:v.endedAt,meters:v.meters,durationMs:v.activeMs,elapsedMs:v.elapsedMs,breaks:v.breaks,pointCount:v.pointCount,early:v.early===true,validation:v.courseStatus==='passed'?'official_course_plausibility':'gps_plausibility',rankingEligible:v.activity!=='bike'&&v.rankingEligible===true,...(v.activity==='bike'?{maxSpeedKmh:validBikePeak(v.maxSpeedKmh)?v.maxSpeedKmh:null}:{}),...(v.courseId?{courseId:v.courseId,courseRevision:v.courseRevision,courseStatus:v.courseStatus}:{}),...(v.courseStatus==='passed'?{courseElapsedMs:v.elapsedMs}:{})});
export function splitRunTrace(points){
 const chunks=[];
 for(let i=0;i<points.length;i+=RUN_CHUNK_POINTS){
   const payload=JSON.stringify(points.slice(i,i+RUN_CHUNK_POINTS));
   if(Buffer.byteLength(payload,'utf8')>MAX_CHUNK_BYTES)throw fail('Слишком большой фрагмент GPS',413);
   chunks.push(payload);
 }
 return chunks;
}
export function preparePersonalRun(body,now=Date.now(),lookup=findRunCourse){
 if(body?.consentVersion!==RUN_SYNC_CONSENT_VERSION)throw fail('Подтвердите сохранение GPS-треков в личной истории аккаунта',428,'RUN_CONSENT_REQUIRED');
 if(!body||typeof body!=='object'||Array.isArray(body))throw fail('Некорректный запрос');
 if(Object.keys(body).some(k=>!['action','id','points','early','consentVersion','courseId','courseRevision','rankingConsent','activity'].includes(k)))throw fail('Запрос содержит неподдерживаемые поля');
 const id=idOrFail(body.id);
 if(typeof body.early!=='boolean')throw fail('Некорректный статус пробежки');
 const activity=body.activity===undefined?'run':body.activity;if(!isGpsActivity(activity))throw fail('Некорректный вид GPS-активности');
 const specified=body.courseId!==undefined||body.courseRevision!==undefined||body.rankingConsent!==undefined;
 if(activity==='bike'&&specified)throw fail('Велопрогулка не участвует в рейтинге беговых трасс');
 const result=validateRunTrace(body.points,now,activity);
 if(!result.ok)throw fail('GPS-трек не прошёл проверку: недостаточно достоверных данных',422,'RUN_TRACE_'+result.reason.toUpperCase());
 const points=cleanRunPoints(body.points,now),chunks=splitRunTrace(points);
 let courseFields={};
 if(specified){
  if(!safeId(body.courseId)||!safeId(body.courseRevision))throw fail('Некорректный маршрут');
  if(body.rankingConsent!==undefined&&body.rankingConsent!==RUN_RANKING_CONSENT_VERSION)throw fail('Подтвердите публикацию результата в рейтинге',428,'RUN_RANK_CONSENT_REQUIRED');
  const checked=checkRequestedCourse(body.courseId,body.courseRevision,points,body.early,now,lookup);
  courseFields={courseId:body.courseId,courseRevision:body.courseRevision,courseStatus:checked.ok?'passed':checked.reason,rankingEligible:checked.ok&&body.rankingConsent===RUN_RANKING_CONSENT_VERSION,...(body.rankingConsent?{rankingConsent:body.rankingConsent}:{})};
 }
 // Ignore absolute wall-clock shifts and reported accuracy in replay detection.
 const traceHash=createHash('sha256').update(JSON.stringify(points.map(p=>[Math.round(p.lat*1e6),Math.round(p.lng*1e6),Math.round((p.at-points[0].at)/1000)]))).digest('hex');
 const hash=createHash('sha256').update(JSON.stringify({points,early:body.early,...(activity==='bike'?{activity}:{}),...(specified?{courseId:body.courseId,courseRevision:body.courseRevision,rankingConsent:body.rankingConsent}:{})})).digest('hex');
 return {id,chunks,traceHash,record:{hash,activity,...(activity==='bike'?{maxSpeedKmh:bikePeakKmh(points)}:{}),startedAt:points[0].at,endedAt:points.at(-1).at,meters:Math.round(result.meters*100)/100,activeMs:result.activeMs,elapsedMs:result.elapsedMs,breaks:result.breaks,pointCount:points.length,chunkCount:chunks.length,early:body.early,validation:'gps_plausibility',consentVersion:RUN_SYNC_CONSENT_VERSION,createdAt:now,...courseFields}};
}
export function nextRunRate(previous,kind,now){
 if(!['read','write'].includes(kind))throw fail('Некорректное действие');
 const start=Number(previous?.start),fresh=Number.isFinite(start)&&start<=now&&now-start<WINDOW_MS;
 const window=fresh?{start,read:Number(previous.read)||0,write:Number(previous.write)||0}:{start:now,read:0,write:0};
 if(window[kind]>=RATE[kind])throw fail('Слишком много запросов SB78 RUN. Повторите через минуту.',429,'RUN_RATE_LIMIT');
 window[kind]++;
 return window;
}
