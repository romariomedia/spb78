import {readAppLimits} from './russian-presentation.js';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {recordTrainingSignal,inspectTrainingCredit} from './russian-training-integrity.js';
import {confirmedMedalProgress,grantMedalReward} from './russian-medal-progress.js';
import {grantAscent} from './russian-ascent.js';
import {enqueueTrainingPush,enqueueTrainingChange} from './russian-training-push.js';
import {CITIES,cityFromPoint,trainingStart,trainingDay} from '../shared/cities.js';
import {validateDistrictId,getDistrict} from '../shared/districts.js';
import {assertMeetingAllowed} from './russian-meeting-reliability.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const idOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(v);
const CHALLENGE_TTL=90000;
const digest=value=>createHash('sha256').update(value).digest('hex');
const digestOk=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const MINUTE=60000,EARLY_CHECKIN=60*MINUTE,LATE_CHECKIN=90*MINUTE,MIN_ATTENDANCE=15*MINUTE;
// Optional for older APK/browser compatibility. A client report is not
// hardware attestation; a missing or negative flag never proves authentic GPS.
function parseLocationEvidence(value){
 if(value===undefined)return null;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['source','mocked','accuracyMeters','ageMs'].includes(k))
  ||value.source!=='android_native'||typeof value.mocked!=='boolean'||!Number.isFinite(value.accuracyMeters)||value.accuracyMeters<0.01||value.accuracyMeters>100
  ||!Number.isSafeInteger(value.ageMs)||value.ageMs<0||value.ageMs>10000)throw fail('TRAINING_LOCATION_EVIDENCE_INVALID',400);
 return {mocked:value.mocked};
}
const timeValue=v=>v instanceof Date?v.getTime():typeof v==='string'?Date.parse(v):NaN;
const checkinInWindow=(start,at)=>Number.isFinite(start)&&Number.isFinite(at)&&at>=start-EARLY_CHECKIN&&at<=start+LATE_CHECKIN;
export const validAttendance=(start,checkin,end)=>checkinInWindow(start,checkin)&&Number.isFinite(end)&&end>=Math.max(start,checkin)+MIN_ATTENDANCE;
function distanceBetween(lat,lng,otherLat,otherLng){
 const rad=x=>x*Math.PI/180,a=Math.sin(rad(otherLat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(otherLat))*Math.sin(rad(otherLng-lng)/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
}
export function normalizeTraining(input){
 const d=input||{},title=str(d.title,121),max=d.participantsMax;
 if(title.length<2||title.length>120||!Number.isInteger(max)||max<2||max>100)throw fail('TRAINING_INVALID_INPUT');
 if(!Number.isFinite(d.lat)||!Number.isFinite(d.lng)||Math.abs(d.lat)>90||Math.abs(d.lng)>180)throw fail('TRAINING_INVALID_COORDINATES');
 const city=cityFromPoint(d.lat,d.lng)||'spb';
 let districtId;try{districtId=validateDistrictId(d.districtId||'');}catch{throw fail('TRAINING_INVALID_DISTRICT');}
 if(districtId&&(getDistrict(districtId)?.region==='khb'?'khb':'spb')!==city)throw fail('TRAINING_INVALID_DISTRICT');
 const participantGender=d.participantGender??'any';
 if(!['any','male','female'].includes(participantGender))throw fail('TRAINING_INVALID_GENDER');
 const venueId=str(d.venueId,120);
 if(venueId&&d.venueRentalConfirmed!==true)throw fail('TRAINING_VENUE_CONFIRMATION_REQUIRED');
 if(d.runningRouteId)throw fail('TRAINING_ROUTE_NOT_READY',409);
 const result={title,participantsMax:max,cityId:city,districtId,participantGender,lat:d.lat,lng:d.lng,dateKey:typeof d.dateKey==='string'?d.dateKey:'',time:typeof d.time==='string'?d.time:'',locationName:CITIES[city].name,address:str(d.address,300),sport:str(d.sport,120),description:str(d.description,2000),level:['amateur','semi-pro','pro'].includes(d.level)?d.level:'amateur',venueId,venueName:str(d.venueName,160),venueRentalConfirmed:!!venueId};
 if(!Number.isFinite(trainingStart(result)))throw fail('TRAINING_INVALID_DATE');
 return result;
}
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function user(db,uid,lock=false){const {rows}=await db.query("SELECT id,gender,raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active'"+(lock?' FOR UPDATE':''),[uid]);if(rows.length!==1||rows[0].raw_profile?.isSuspended===true)throw fail('TRAINING_ACCOUNT_UNAVAILABLE',403);return rows[0];}
async function members(db,id){return (await db.query("SELECT user_id FROM sb78.training_members WHERE training_id=$1 AND status='joined' ORDER BY joined_at,user_id",[id])).rows.map(r=>r.user_id);}
export async function syncChat(db,id,archive=false){
 const chatId='training_'+id;
 await db.query("INSERT INTO sb78.chats(id,kind,training_id,source_payload) VALUES($1,'group',$2,'{}'::jsonb) ON CONFLICT(id) DO NOTHING",[chatId,id]);
 await db.query("INSERT INTO sb78.chat_members(chat_id,user_id) SELECT $1,user_id FROM sb78.training_members WHERE training_id=$2 AND status='joined' ON CONFLICT(chat_id,user_id) DO UPDATE SET left_at=NULL",[chatId,id]);
 await db.query("UPDATE sb78.chat_members SET left_at=now() WHERE chat_id=$1 AND left_at IS NULL AND NOT EXISTS (SELECT 1 FROM sb78.training_members m WHERE m.training_id=$2 AND m.user_id=chat_members.user_id AND m.status='joined')",[chatId,id]);
 if(archive)await db.query("UPDATE sb78.chats SET source_payload=source_payload || jsonb_build_object('archivedAt',now()),updated_at=now() WHERE id=$1",[chatId]);
}
const view=(r,participantIds)=>{const {ratings,requestFingerprint,officialRevision,officialSeriesId,officialPublishedAt,...payload}=r.source_payload;return {...payload,id:r.id,createdBy:r.owner_user_id,participantIds,isOfficial:r.organizer_type==='official',isCompleted:r.status==='completed',status:r.status};};
async function eligibleCheckin(db,r,uid,at){
 if(r.status!=='active'||r.organizer_type==='official'&&r.source_payload.officialStatus!=='published'||r.source_payload.dateKey!==trainingDay(r.source_payload,at))throw fail('TRAINING_CLOSED',409);
 const m=(await db.query("SELECT * FROM sb78.training_members WHERE training_id=$1 AND user_id=$2 AND status='joined'",[r.id,uid])).rows[0];
 if(!m)throw fail('TRAINING_ACCESS_DENIED',403);
 if(m.checked_in_at)throw fail('TRAINING_ALREADY_CHECKED_IN',409);
 if(!checkinInWindow(timeValue(r.starts_at),at))throw fail('TRAINING_CHECKIN_WINDOW',409);
}
export function createRussianTrainingService({pool,now=Date.now,requireCheckinChallenge=true,verifyAppAttestation=null}){
 if(verifyAppAttestation!==null&&(typeof verifyAppAttestation!=='function'||!requireCheckinChallenge))throw Error('TRAINING_ATTESTATION_CONFIG_INVALID');
 return {
 async create(uid,body){
  const d=normalizeTraining(body?.training),request=body?.requestId;
  if(typeof request!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(request))throw fail('TRAINING_INVALID_REQUEST');
  const id='tr_'+createHash('sha256').update(uid+':'+request).digest('hex').slice(0,40),fingerprint=createHash('sha256').update(JSON.stringify(d)).digest('hex');
  return tx(pool,async db=>{
   // Serialize creation per organizer so free access does not permit spam races.
   await user(db,uid,true);
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[id]);
   const old=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1',[id])).rows[0];
   if(old){if(old.source_payload.requestFingerprint!==fingerprint)throw fail('TRAINING_REQUEST_CONFLICT',409);return {training:view(old,await members(db,id))};}
   const at=now();
   await assertMeetingAllowed(db,uid,at);
   // Creation and joining are free; enforce the same anti-spam ceiling for
   // every account, without consulting a subscription or granting any reward.
   const {rows:[quota]}=await db.query("SELECT count(*)::int AS n FROM sb78.trainings WHERE owner_user_id=$1 AND organizer_type='user' AND created_at>$2 AND created_at<=$3",[uid,new Date(at-86400000),new Date(at)]);
   if(quota.n>=(await readAppLimits(db)).trainings)throw fail('TRAINING_CREATE_LIMIT',429);
   const start=trainingStart(d);if(start<=at)throw fail('TRAINING_INVALID_DATE');
   const row=(await db.query("INSERT INTO sb78.trainings(id,owner_user_id,title,sport,description,starts_at,venue_id,latitude,longitude,gender_filter,source_payload,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$12) RETURNING *",[id,uid,d.title,d.sport,d.description,new Date(start),d.venueId||null,d.lat,d.lng,d.participantGender,JSON.stringify({...d,requestFingerprint:fingerprint}),new Date(at)])).rows[0];
   await db.query("INSERT INTO sb78.training_members(training_id,user_id,role) VALUES($1,$2,'organizer')",[id,uid]);
   await syncChat(db,id);
   await enqueueTrainingPush(db,id,at);
   return {training:view(row,[uid])};
  });
 },
 async list(uid,{cityId,history=false,trainingId}={}){
  await user(pool,uid);
  if(!Object.hasOwn(CITIES,cityId)||typeof history!=='boolean')throw fail('TRAINING_INVALID_REQUEST');
  if(trainingId!==undefined){
   if(history||!idOk(trainingId))throw fail('TRAINING_INVALID_REQUEST');
   const {rows:[t]}=await pool.query(`SELECT t.* FROM sb78.trainings t JOIN sb78.users u ON u.id=$3 LEFT JOIN sb78.users o ON o.id=t.owner_user_id
   WHERE t.id=$1 AND ((t.source_payload->>'cityId'=$2 AND u.raw_profile->>'cityId'=$2 AND t.status='active' AND t.starts_at>$4)
   OR (t.status IN ('active','cancelled','completed') AND EXISTS(SELECT 1 FROM sb78.training_members m WHERE m.training_id=t.id AND m.user_id=u.id AND m.status='joined')))
   AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
   AND ((t.organizer_type='official' AND ((t.status='active' AND t.source_payload->>'officialStatus'='published') OR (t.status IN ('completed','cancelled') AND t.source_payload->>'officialStatus' IN ('published','completed','cancelled')))) OR (t.organizer_type='user' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? u.id,false) AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? o.id,false)))`,[trainingId,cityId,uid,new Date(now())]);
   return {trainings:t?[view(t,await members(pool,t.id))]:[]};
  }
  // Separate active and archive paths so the planner can use the appropriate
  // partial index; preserve exact ordering, membership and 100-row limit.
  const selected=history
   ?"SELECT t.* FROM sb78.training_members mine JOIN sb78.trainings t ON t.id=mine.training_id WHERE mine.user_id=$2 AND mine.status='joined' AND t.source_payload->>'cityId'=$1 AND t.status IN ('completed','cancelled') ORDER BY t.starts_at DESC,t.id LIMIT 100"
   :"SELECT t.* FROM sb78.trainings t WHERE t.source_payload->>'cityId'=$1 AND t.status='active' AND (t.organizer_type<>'official' OR t.source_payload->>'officialStatus'='published') AND (t.starts_at>$3 OR EXISTS (SELECT 1 FROM sb78.training_members m WHERE m.training_id=t.id AND m.user_id=$2 AND m.status='joined')) ORDER BY t.starts_at DESC,t.id LIMIT 100";
  const rows=(await pool.query("WITH selected AS ("+selected+") SELECT s.*,COALESCE((SELECT array_agg(m.user_id ORDER BY m.joined_at,m.user_id) FROM sb78.training_members m WHERE m.training_id=s.id AND m.status='joined'),ARRAY[]::varchar[]) AS participant_ids FROM selected s ORDER BY s.starts_at DESC,s.id",history?[cityId,uid]:[cityId,uid,new Date(now())])).rows;
  return {trainings:rows.map(r=>view(r,r.participant_ids))};
 },
 async home(uid,{cityId}={}){
  await user(pool,uid);
  if(!Object.hasOwn(CITIES,cityId))throw fail('TRAINING_INVALID_REQUEST');
  const {rows}=await pool.query("WITH selected AS (SELECT * FROM sb78.trainings WHERE source_payload->>'cityId'=$1 AND status='active' AND (organizer_type<>'official' OR source_payload->>'officialStatus'='published') AND starts_at>=$2 ORDER BY starts_at,id LIMIT 4) SELECT s.*,COALESCE((SELECT array_agg(m.user_id ORDER BY m.joined_at,m.user_id) FROM sb78.training_members m WHERE m.training_id=s.id AND m.status='joined'),ARRAY[]::varchar[]) AS participant_ids FROM selected s ORDER BY s.starts_at,s.id",[cityId,new Date(now())]);
  return {trainings:rows.map(r=>view(r,r.participant_ids))};
 },
 async checkinChallenge(uid,{trainingId}={},sessionDigest){
  if(!idOk(trainingId))throw fail('TRAINING_INVALID_REQUEST');
  if(!digestOk(sessionDigest))throw fail('TRAINING_CHALLENGE_REQUIRED',409);
  return tx(pool,async db=>{
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   await user(db,uid,true);
   const at=now();
   await eligibleCheckin(db,r,uid,at);
   const challenge=randomBytes(32).toString('hex');
   await db.query(`INSERT INTO sb78.training_checkin_challenges(user_id,training_id,session_digest,token_digest,issued_at,expires_at)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id) DO UPDATE SET training_id=EXCLUDED.training_id,session_digest=EXCLUDED.session_digest,token_digest=EXCLUDED.token_digest,issued_at=EXCLUDED.issued_at,expires_at=EXCLUDED.expires_at,consumed_at=NULL`,
    [uid,trainingId,sessionDigest,digest(challenge),new Date(at),new Date(at+CHALLENGE_TTL)]);
   return {trainingId,challenge,expiresInMs:CHALLENGE_TTL,appProofRequired:verifyAppAttestation!==null};
  });
 },
 async checkin(uid,{trainingId,lat,lng,locationEvidence,challenge,attestation}={},sessionDigest){
  if(!idOk(trainingId))throw fail('TRAINING_INVALID_COORDINATES');
  const challenged=challenge!==undefined;
  if(!challenged&&requireCheckinChallenge)throw fail('TRAINING_CHALLENGE_REQUIRED',409);
  if(challenged&&(!digestOk(challenge)||!digestOk(sessionDigest)))throw fail('TRAINING_CHALLENGE_INVALID',409);
  const result=await tx(pool,async db=>{
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   await user(db,uid,true);
   const at=now();
   if(challenged){
    // Consume on both successful and domain-rejected submissions; no replay,
    // even if two requests arrive simultaneously. Database errors roll back.
    const used=await db.query(`UPDATE sb78.training_checkin_challenges SET consumed_at=$5
     WHERE user_id=$1 AND training_id=$2 AND session_digest=$3 AND token_digest=$4
      AND consumed_at IS NULL AND issued_at<=$5 AND expires_at>$5`,
     [uid,trainingId,sessionDigest,digest(challenge),new Date(at)]);
    if(used.rowCount!==1)throw fail('TRAINING_CHALLENGE_INVALID',409);
   }
   try{
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw fail('TRAINING_INVALID_COORDINATES');
    const evidence=parseLocationEvidence(locationEvidence);
    await eligibleCheckin(db,r,uid,at);
    if(verifyAppAttestation){
     if(!attestation||!evidence)throw fail('TRAINING_ATTESTATION_REQUIRED',409);
     if(!await verifyAppAttestation({trainingId,challenge,lat,lng,locationEvidence,attestation}))throw fail('TRAINING_ATTESTATION_INVALID',409);
    }else if(attestation!==undefined)throw fail('TRAINING_ATTESTATION_UNAVAILABLE',503);
    if(evidence?.mocked===true){
     await recordTrainingSignal(db,{uid,trainingId,kind:'mock_location',at,count:1});
     return {rejected:'TRAINING_LOCATION_MOCKED',status:409};
    }
    if(r.latitude==null||r.longitude==null)throw fail('TRAINING_INVALID_COORDINATES',409);
    const venueLat=Number(r.latitude),venueLng=Number(r.longitude);
    const distanceMeters=Math.round(distanceBetween(venueLat,venueLng,lat,lng));
    if(!Number.isFinite(distanceMeters)||distanceMeters>300)throw fail('TRAINING_TOO_FAR',409);
    // A conservative impossibility check, not a judgment about the athlete.
    // Do not ingest a personal location history or infer an exact travel route.
    const recent=(await db.query("SELECT t.latitude,t.longitude FROM sb78.training_members m JOIN sb78.trainings t ON t.id=m.training_id WHERE m.user_id=$1 AND m.training_id<>$2 AND m.checked_in_at BETWEEN $3 AND $4 AND t.latitude IS NOT NULL AND t.longitude IS NOT NULL",[uid,trainingId,new Date(at-60*MINUTE),new Date(at)])).rows;
    const conflicts=recent.filter(x=>distanceBetween(venueLat,venueLng,Number(x.latitude),Number(x.longitude))>100000).length;
    if(conflicts){
     // Commit just the deduplicated diagnostic signal, then reject attendance.
     await recordTrainingSignal(db,{uid,trainingId,kind:'location_conflict',at,count:Math.min(conflicts,100)});
     return {rejected:'TRAINING_LOCATION_CONFLICT',status:409};
    }
    await db.query('UPDATE sb78.training_members SET checked_in_at=$3 WHERE training_id=$1 AND user_id=$2',[trainingId,uid,new Date(at)]);
    return {checkIn:{trainingId,userId:uid,timestamp:at,verified:true,distanceMeters},distanceMeters};
   }catch(e){
    if(challenged&&typeof e.code==='string'&&/^TRAINING_[A-Z_]+$/.test(e.code)&&Number.isInteger(e.status))return {rejected:e.code,status:e.status};
    throw e;
   }
  });
  if(result.rejected)throw fail(result.rejected,result.status);
  return result;
 },
 async complete(uid,{trainingId}={}){
  if(!idOk(trainingId))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   await user(db,uid);
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   if(r.owner_user_id!==uid||r.organizer_type==='official')throw fail('TRAINING_ACCESS_DENIED',403);
   const ids=await members(db,trainingId);
   if(r.status==='completed')return {training:view(r,ids)};
   const at=now(),start=timeValue(r.starts_at);
   if(r.status!=='active'||r.source_payload.dateKey!==trainingDay(r.source_payload,at))throw fail('TRAINING_CLOSED',409);
   if(!Number.isFinite(start)||start>at)throw fail('TRAINING_NOT_STARTED',409);
   const m=(await db.query("SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2 AND status='joined'",[trainingId,uid])).rows[0];
   if(!m?.checked_in_at)throw fail('TRAINING_CHECKIN_REQUIRED',409);
   if(!checkinInWindow(start,timeValue(m.checked_in_at)))throw fail('TRAINING_CHECKIN_WINDOW',409);
   if(!validAttendance(start,timeValue(m.checked_in_at),at))throw fail('TRAINING_TOO_SHORT',409);
   const updated=(await db.query("UPDATE sb78.trainings SET status='completed',updated_at=now(),source_payload=source_payload || $2::jsonb WHERE id=$1 RETURNING *",[trainingId,JSON.stringify({completedAt:new Date(at).toISOString()})])).rows[0];
   await syncChat(db,trainingId,true);
   return {training:view(updated,ids)};
  });
 },
 async inbox(uid,{archived=false}={}){
  if(typeof archived!=='boolean')throw fail('TRAINING_INVALID_REQUEST');
  await user(pool,uid);
  const {rows}=await pool.query(`WITH selected AS MATERIALIZED (SELECT t.id,t.title,t.sport,t.status,t.starts_at,c.updated_at,c.id AS chat_id,cm.training_last_read_seq
    FROM sb78.training_members mine JOIN sb78.trainings t ON t.id=mine.training_id
    JOIN sb78.chats c ON c.training_id=t.id AND c.id='training_'||t.id AND c.kind='group'
    JOIN sb78.chat_members cm ON cm.chat_id=c.id AND cm.user_id=mine.user_id AND cm.left_at IS NULL
    JOIN sb78.users u ON u.id=mine.user_id AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    WHERE mine.user_id=$1 AND mine.status='joined' AND (($2::boolean AND t.status IN ('completed','cancelled')) OR (NOT $2::boolean AND t.status='active'))
    ORDER BY c.updated_at DESC,t.id LIMIT 101)
    SELECT t.*,
    (SELECT count(*)::int FROM sb78.training_members m WHERE m.training_id=t.id AND m.status='joined') AS participant_count,
    (SELECT count(*)::int FROM sb78.chat_messages m JOIN sb78.users s ON s.id=m.sender_user_id JOIN sb78.users v ON v.id=$1 WHERE m.chat_id=t.chat_id AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $1,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false) AND m.sender_user_id<>$1 AND m.message_seq>t.training_last_read_seq) AS unread_count
    FROM selected t ORDER BY t.updated_at DESC,t.id`,[uid,archived]);
  return {groups:rows.slice(0,100).map(r=>({id:r.id,title:r.title,sport:r.sport||'',archived:r.status!=='active',participantCount:r.participant_count,unreadCount:r.unread_count,updatedAt:new Date(r.updated_at).toISOString(),startsAt:new Date(r.starts_at).toISOString()})),hasMore:rows.length>100};
 },
 async report(uid,input={}){
  const {trainingId,messageId,reason}=input||{},details=input?.details??'';
  if(!idOk(trainingId)||!idOk(messageId)||!['unsafe','harassment','spam','fake','other'].includes(reason)||typeof details!=='string'||details.trim().length>800||Object.keys(input||{}).some(k=>!['trainingId','messageId','reason','details'].includes(k)))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['reporter:'+uid]);await user(db,uid);
   const t=(await db.query('SELECT id FROM sb78.trainings WHERE id=$1 FOR SHARE',[trainingId])).rows[0];if(!t)throw fail('TRAINING_NOT_FOUND',404);
   const chatId='training_'+trainingId;
   if(!(await db.query("SELECT 1 FROM sb78.chat_members WHERE chat_id=$1 AND user_id=$2 AND left_at IS NULL",[chatId,uid])).rowCount)throw fail('TRAINING_ACCESS_DENIED',403);
   const {rows:[m]}=await db.query("SELECT m.id,m.sender_user_id,m.content,m.created_at FROM sb78.chat_messages m JOIN sb78.users s ON s.id=m.sender_user_id JOIN sb78.users v ON v.id=$3 WHERE m.chat_id=$1 AND m.id=$2 AND s.id<>$3 AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $3,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false)",[chatId,messageId,uid]);
   if(!m)throw fail('TRAINING_REPORT_DENIED',403);
   const at=now(),day=new Date(at).toISOString().slice(0,10),id=createHash('sha256').update(JSON.stringify(['training-report',uid,m.id,day])).digest('hex');
   if((await db.query('SELECT id FROM sb78.chat_reports WHERE id=$1',[id])).rowCount)return {ok:true,reportId:id};
   const {rows:[q]}=await db.query('SELECT count(*)::int AS n FROM sb78.chat_reports WHERE reporter_user_id=$1 AND created_at >= $2',[uid,new Date(day+'T00:00:00.000Z')]);
   if(q.n>=10)throw fail('TRAINING_REPORT_LIMIT',429);
   const excerpt=[{senderId:m.sender_user_id,text:m.content.slice(0,1000),createdAt:new Date(m.created_at).toISOString(),deletedAt:null}];
   await db.query("INSERT INTO sb78.chat_reports(id,reporter_user_id,target_user_id,chat_id,source,training_id,training_message_id,reason,details,excerpt,created_at,updated_at) VALUES($1,$2,$3,$4,'training',$5,$6,$7,$8,$9::jsonb,$10,$10)",[id,uid,m.sender_user_id,chatId,trainingId,messageId,reason,details.trim(),JSON.stringify(excerpt),new Date(at)]);
   return {ok:true,reportId:id};
  });
 },
 async read(uid,{trainingId,messageId}={}){
  if(!idOk(trainingId)||!idOk(messageId))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   await user(db,uid);
   const t=(await db.query('SELECT id FROM sb78.trainings WHERE id=$1 FOR SHARE',[trainingId])).rows[0];if(!t)throw fail('TRAINING_NOT_FOUND',404);
   const chatId='training_'+trainingId;
   const member=(await db.query('SELECT training_last_read_seq FROM sb78.chat_members WHERE chat_id=$1 AND user_id=$2 AND left_at IS NULL FOR UPDATE',[chatId,uid])).rows[0];
   if(!member)throw fail('TRAINING_ACCESS_DENIED',403);
   const message=(await db.query("SELECT m.message_seq FROM sb78.chat_messages m JOIN sb78.users s ON s.id=m.sender_user_id JOIN sb78.users v ON v.id=$3 WHERE m.chat_id=$1 AND m.id=$2 AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $3,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false)",[chatId,messageId,uid])).rows[0];
   if(!message)throw fail('TRAINING_INVALID_REQUEST');
   const {rows:[r]}=await db.query('UPDATE sb78.chat_members SET training_last_read_seq=GREATEST(training_last_read_seq,$3::bigint) WHERE chat_id=$1 AND user_id=$2 RETURNING training_last_read_seq',[chatId,uid,message.message_seq]);
   const {rows:[count]}=await db.query("SELECT count(*)::int AS n FROM sb78.chat_messages m JOIN sb78.users s ON s.id=m.sender_user_id JOIN sb78.users v ON v.id=$2 WHERE m.chat_id=$1 AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $2,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false) AND m.sender_user_id<>$2 AND m.message_seq>$3::bigint",[chatId,uid,r.training_last_read_seq]);
   return {trainingId,readThrough:messageId,unreadCount:count.n};
  });
 },
 async messages(uid,{trainingId,before,beforeId}={}){
  if((beforeId!==undefined&&(!idOk(beforeId)||before===undefined))||!idOk(trainingId)||(before!==undefined&&(typeof before!=='string'||!Number.isFinite(Date.parse(before)))))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   await user(db,uid);
   const t=(await db.query('SELECT status FROM sb78.trainings WHERE id=$1 FOR SHARE',[trainingId])).rows[0];
   if(!t)throw fail('TRAINING_NOT_FOUND',404);
   const chatId='training_'+trainingId;
   const m=(await db.query('SELECT 1 FROM sb78.chat_members WHERE chat_id=$1 AND user_id=$2 AND left_at IS NULL',[chatId,uid])).rows[0];
   if(!m)throw fail('TRAINING_ACCESS_DENIED',403);
   if(beforeId&&!(await db.query("SELECT 1 FROM sb78.chat_messages WHERE chat_id=$1 AND id=$2 AND date_trunc('milliseconds',created_at)=date_trunc('milliseconds',$3::timestamptz)",[chatId,beforeId,before])).rowCount)throw fail('TRAINING_INVALID_REQUEST');
   const rows=(await db.query("SELECT m.id,m.sender_user_id,m.content,m.created_at,m.message_seq FROM sb78.chat_messages m JOIN sb78.users s ON s.id=m.sender_user_id JOIN sb78.users v ON v.id=$4 WHERE m.chat_id=$1 AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $4,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? s.id,false) AND ($2::timestamptz IS NULL OR ($3::varchar IS NULL AND m.created_at<$2) OR ($3::varchar IS NOT NULL AND (m.created_at,m.id)<(SELECT created_at,id FROM sb78.chat_messages WHERE chat_id=$1 AND id=$3))) ORDER BY m.created_at DESC,m.id DESC LIMIT 51",[chatId,before??null,beforeId??null,uid])).rows;
   const page=rows.slice(0,50),last=page[page.length-1];
   const newest=page.reduce((a,b)=>!a||BigInt(b.message_seq)>BigInt(a.message_seq)?b:a,null);
   return {chatId,readThroughId:newest?.id??null,archived:t.status!=='active',nextCursor:rows.length>50?{before:last.created_at,beforeId:last.id}:null,messages:page.reverse().map(x=>({id:x.id,senderId:x.sender_user_id,text:x.content,createdAt:x.created_at}))};
  });
 },
 async sendMessage(uid,{trainingId,requestId,text}={}){
  if(!idOk(trainingId)||typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)||typeof text!=='string'||!text.trim()||text.trim().length>2000)throw fail('TRAINING_INVALID_REQUEST');
  const content=text.trim(),chatId='training_'+trainingId,id='msg_'+createHash('sha256').update(JSON.stringify([chatId,uid,requestId])).digest('hex');
  return tx(pool,async db=>{
   await user(db,uid);
   const t=(await db.query('SELECT status FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!t)throw fail('TRAINING_NOT_FOUND',404);
   const m=(await db.query('SELECT 1 FROM sb78.chat_members WHERE chat_id=$1 AND user_id=$2 AND left_at IS NULL',[chatId,uid])).rows[0];
   if(!m)throw fail('TRAINING_ACCESS_DENIED',403);
   if(t.status!=='active')throw fail('TRAINING_CLOSED',409);
   const old=(await db.query('SELECT * FROM sb78.chat_messages WHERE id=$1',[id])).rows[0];
   if(old&&(old.content!==content||old.deleted_at||old.moderation_hidden))throw fail('TRAINING_REQUEST_CONFLICT',409);
   if(!old){await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['training-send:'+uid]);const {rows:[q]}=await db.query("SELECT count(*)::int AS n FROM sb78.chat_messages m JOIN sb78.chats c ON c.id=m.chat_id AND c.kind='group' AND c.training_id IS NOT NULL WHERE m.id LIKE 'msg_%' AND m.sender_user_id=$1 AND m.created_at>$2",[uid,new Date(now()-60000)]);if(q.n>=10)throw fail('TRAINING_CHAT_RATE_LIMIT',429);}
   const row=old||(await db.query('INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at) VALUES($1,$2,$3,$4,$5) RETURNING *',[id,chatId,uid,content,new Date(now())])).rows[0];
   if(!old){
    await db.query('UPDATE sb78.chats SET updated_at=now() WHERE id=$1',[chatId]);
    await db.query(`INSERT INTO sb78.push_outbox(id,recipient_user_id,message_id,kind)
      SELECT 'trainingpush_'||md5($1::varchar||':'||x.user_id),x.user_id,$1::varchar,'training_message'
      FROM sb78.chat_members x JOIN sb78.training_members tm ON tm.training_id=$2 AND tm.user_id=x.user_id AND tm.status='joined'
      JOIN sb78.users u ON u.id=x.user_id JOIN sb78.users s ON s.id=$3
      WHERE x.chat_id=$4 AND x.left_at IS NULL AND u.id<>s.id AND u.status='active' AND s.status='active'
      AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
      AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? s.id,false) AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? u.id,false)
      ON CONFLICT DO NOTHING`,[id,trainingId,uid,chatId]);
   }
   return {message:{id:row.id,senderId:row.sender_user_id,text:row.content,createdAt:row.created_at}};
  });
 },
 async rate(uid,{trainingId,targetUserId,stars,comment,tags}={}){
  if(!idOk(trainingId)||!idOk(targetUserId)||uid===targetUserId||!Number.isInteger(stars)||stars<1||stars>5)throw fail('TRAINING_INVALID_RATING');
  return tx(pool,async db=>{
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   if(r.status!=='completed')throw fail('TRAINING_CLOSED',409);
   const participants=(await db.query("SELECT user_id,checked_in_at FROM sb78.training_members WHERE training_id=$1 AND status='joined'",[trainingId])).rows;
   if(!participants.some(m=>m.user_id===uid&&m.checked_in_at)||!participants.some(m=>m.user_id===targetUserId)||(uid!==r.owner_user_id&&targetUserId!==r.owner_user_id))throw fail('TRAINING_ACCESS_DENIED',403);
   await user(db,uid);
   const target=(await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[targetUserId])).rows[0];
   if(!target||target.raw_profile?.isSuspended===true)throw fail('TRAINING_ACCOUNT_UNAVAILABLE',403);
   const ratings=Array.isArray(r.source_payload.ratings)?r.source_payload.ratings:[];
   if(ratings.some(x=>x.reviewerId===uid&&x.targetUserId===targetUserId))throw fail('TRAINING_ALREADY_RATED',409);
   const rating={trainingId,reviewerId:uid,targetUserId,stars,comment:str(comment,500),tags:Array.isArray(tags)?tags.filter(x=>typeof x==='string').slice(0,10).map(x=>str(x,80)):[],timestamp:now(),kind:uid===r.owner_user_id?'organizer_to_participant':'participant_to_organizer'};
   const p=target.raw_profile||{},ratingCount=Number(p.ratingCount||0)+1,ratingSum=Number(p.ratingSum||0)+stars;
   await db.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1",[targetUserId,JSON.stringify({ratingCount,ratingSum,rating:Number((ratingSum/ratingCount).toFixed(1))})]);
   await db.query("UPDATE sb78.trainings SET source_payload=source_payload || $2::jsonb,updated_at=now() WHERE id=$1",[trainingId,JSON.stringify({ratings:[...ratings,rating]})]);
   return {rating};
  });
 },
 async weeklyCredits(uid){
  const at=now(),since=at-7*86400000;
  // A single statement reads the counter and ledger from the same snapshot.
  const {rows:[r]}=await pool.query("SELECT u.status,u.raw_profile,COALESCE(c.total,0)::int AS ledger_total,COALESCE(c.weekly,0)::int AS weekly FROM sb78.users u LEFT JOIN LATERAL (SELECT count(*) AS total,count(*) FILTER(WHERE credited_at >= $2 AND credited_at <= $3) AS weekly FROM sb78.training_credits WHERE user_id=u.id) c ON true WHERE u.id=$1",[uid,new Date(since),new Date(at)]);
  if(r?.status!=='active'||r.raw_profile?.isSuspended===true)throw fail('TRAINING_ACCOUNT_UNAVAILABLE',403);
  const total=r.raw_profile?.totalWorkouts??0;
  // Existing aggregate-only histories cannot be reconstructed reliably.
  const complete=Number.isSafeInteger(total)&&total>=0&&total===r.ledger_total;
  return {completed:complete?r.weekly:null,knownCompleted:r.weekly,complete,since:new Date(since).toISOString(),asOf:new Date(at).toISOString()};
 },
 async credit(uid,{trainingId,source}={}){
  if(!idOk(trainingId)||!['organizer-completion','participant-completion'].includes(source))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   const at=now();
   if(r.status!=='completed'||r.source_payload.dateKey!==trainingDay(r.source_payload,at))throw fail('TRAINING_CLOSED',409);
   const m=(await db.query("SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2 AND status='joined'",[trainingId,uid])).rows[0];
   if(!m?.checked_in_at||(source==='organizer-completion')!==(r.owner_user_id===uid))throw fail('TRAINING_ACCESS_DENIED',403);
   const u=(await db.query("SELECT raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid])).rows[0];
   if(!u||u.raw_profile?.isSuspended===true)throw fail('TRAINING_ACCOUNT_UNAVAILABLE',403);
   const p=u.raw_profile||{},dayKey=trainingDay({locationName:'Санкт-Петербург'},at);
   // The immutable credit ledger, not the cached lastTrainingCredit, controls duplicates.
   // One training can span Moscow midnight while still on the same local
   // calendar day (e.g. Khabarovsk). The user row lock serializes all grants.
   if((await db.query('SELECT 1 FROM sb78.training_credits WHERE user_id=$1 AND training_id=$2 LIMIT 1',[uid,trainingId])).rowCount)throw fail('TRAINING_ALREADY_CREDITED',409);
   // Validate against the server-recorded end, never the later claim time:
   // waiting after a prematurely finished session cannot manufacture credit.
   const start=timeValue(r.starts_at),end=timeValue(r.source_payload.completedAt),checked=timeValue(m.checked_in_at);
   if(!checkinInWindow(start,checked))throw fail('TRAINING_CHECKIN_WINDOW',409);
   if(end>at||!validAttendance(start,checked,end))throw fail('TRAINING_TOO_SHORT',409);
   const prior=p.totalWorkouts??0;if(!Number.isSafeInteger(prior)||prior<0||prior>=Number.MAX_SAFE_INTEGER)throw fail('TRAINING_ACCOUNT_UNAVAILABLE',409);
   const inserted=await db.query('INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,credit_day) DO NOTHING',[uid,dayKey,new Date(at),trainingId,source]);
   if(inserted.rowCount!==1)throw fail('TRAINING_ALREADY_CREDITED',409);
   const total=prior+1;
   const credit={id:uid+'_'+dayKey,userId:uid,dayKey,timestamp:at,source,trainingId,trainingTitle:r.title,sport:r.sport};
   const patch={totalWorkouts:total,lastTrainingCredit:credit};
   patch.medalProgress=await confirmedMedalProgress(db,uid,at);
   // Gold may complete with the last workout AFTER the day's login.
   if(p.isDemo!==true&&patch.medalProgress.tier==='gold'&&await grantMedalReward(db,uid,at,patch.medalProgress)){
    patch.medalProgress=await confirmedMedalProgress(db,uid,at);
    patch.dailyMedalStreak=patch.medalProgress.cycleDays;
   }
   await db.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1",[uid,JSON.stringify(patch)]);
   await inspectTrainingCredit(db,{uid,trainingId,at});
   if(p.isDemo!==true)await grantAscent(db,uid,at,u);
   return {total,credit};
  });
 },
 async update(uid,{trainingId,training}={}){
  if(!idOk(trainingId))throw fail('TRAINING_INVALID_REQUEST');
  const d=normalizeTraining(training);
  return tx(pool,async db=>{
   await user(db,uid);
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   if(r.owner_user_id!==uid||r.organizer_type==='official')throw fail('TRAINING_ACCESS_DENIED',403);
   if(r.status!=='active'||Date.parse(r.starts_at)<=now()||trainingStart(d)<=now())throw fail('TRAINING_CLOSED',409);
   const ids=await members(db,trainingId);
   if(d.participantsMax<ids.length)throw fail('TRAINING_FULL',409);
   // Do not invalidate existing participants by changing eligibility or city.
   if(ids.length>1&&(d.participantGender!==r.gender_filter||d.cityId!==r.source_payload.cityId))throw fail('TRAINING_ACCESS_DENIED',409);
   const scheduleChanged=trainingStart(d)!==Date.parse(r.starts_at)||d.lat!==Number(r.latitude)||d.lng!==Number(r.longitude)||d.venueId!==(r.venue_id||'')||d.address!==(r.source_payload.address||'');
   if(scheduleChanged&&(await db.query("SELECT 1 FROM sb78.training_members WHERE training_id=$1 AND status='joined' AND checked_in_at IS NOT NULL LIMIT 1",[trainingId])).rowCount)throw fail('TRAINING_CHECKIN_LOCKED',409);
   const payload={...d,requestFingerprint:r.source_payload.requestFingerprint};
   // Compare normalized source coordinates rather than rounded numeric columns.
   const important=['dateKey','time','lat','lng','venueId','venueName','address','sport'].some(k=>d[k]!==r.source_payload[k]);
   const revision=important?randomUUID():r.push_revision;
   const updated=(await db.query("UPDATE sb78.trainings SET title=$2,sport=$3,description=$4,starts_at=$5,venue_id=$6,latitude=$7,longitude=$8,gender_filter=$9,source_payload=$10::jsonb,push_revision=$11,updated_at=now() WHERE id=$1 RETURNING *",[trainingId,d.title,d.sport,d.description,new Date(trainingStart(d)),d.venueId||null,d.lat,d.lng,d.participantGender,JSON.stringify(payload),revision])).rows[0];
   if(important)await enqueueTrainingChange(db,trainingId,revision,'training_changed');
   return {training:view(updated,ids)};
  });
 },
 async cancel(uid,{trainingId}={}){
  if(!idOk(trainingId))throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   await user(db,uid);
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   if(r.owner_user_id!==uid||r.organizer_type==='official')throw fail('TRAINING_ACCESS_DENIED',403);
   if(r.status==='cancelled')return {training:view(r,await members(db,trainingId))};
   if(r.status!=='active')throw fail('TRAINING_CLOSED',409);
   const revision=randomUUID();
   const updated=(await db.query("UPDATE sb78.trainings SET status='cancelled',push_revision=$2,updated_at=now() WHERE id=$1 RETURNING *",[trainingId,revision])).rows[0];
   await syncChat(db,trainingId,true);
   await enqueueTrainingChange(db,trainingId,revision,'training_cancelled');
   return {training:view(updated,await members(db,trainingId))};
  });
 },
 async membership(uid,{trainingId,joined}={}){
  if(!idOk(trainingId)||typeof joined!=='boolean')throw fail('TRAINING_INVALID_REQUEST');
  return tx(pool,async db=>{
   const u=await user(db,uid);
   const r=(await db.query('SELECT * FROM sb78.trainings WHERE id=$1 FOR UPDATE',[trainingId])).rows[0];
   if(!r)throw fail('TRAINING_NOT_FOUND',404);
   const ids=await members(db,trainingId),present=ids.includes(uid);
   if(present===joined)return {joined,participantIds:ids};
   if(r.status!=='active')throw fail('TRAINING_CLOSED',409);
   if(!joined&&r.owner_user_id===uid)throw fail('TRAINING_OWNER_CANNOT_LEAVE',409);
   if(joined){
    await assertMeetingAllowed(db,uid,now());
    if(!r.starts_at||Date.parse(r.starts_at)<=now())throw fail('TRAINING_CLOSED',409);
    if(r.organizer_type==='official'){if(r.source_payload.officialStatus!=='published')throw fail('TRAINING_CLOSED',409);}
    else {const owner=await user(db,r.owner_user_id);if((u.raw_profile?.blockedUserIds||[]).includes(owner.id)||(owner.raw_profile?.blockedUserIds||[]).includes(uid))throw fail('TRAINING_ACCESS_DENIED',403);}
    if(r.gender_filter&&r.gender_filter!=='any'&&(u.gender!==r.gender_filter||u.raw_profile?.genderSet===false))throw fail('TRAINING_ACCESS_DENIED',403);
    const max=r.source_payload.participantsMax;if(!Number.isInteger(max)||ids.length>=max)throw fail('TRAINING_FULL',409);
    await db.query("INSERT INTO sb78.training_members(training_id,user_id) VALUES($1,$2) ON CONFLICT(training_id,user_id) DO UPDATE SET status='joined',joined_at=now(),checked_in_at=NULL",[trainingId,uid]);
   }else await db.query("UPDATE sb78.training_members SET status='left' WHERE training_id=$1 AND user_id=$2",[trainingId,uid]);
   await syncChat(db,trainingId);
   return {joined,participantIds:await members(db,trainingId)};
  });
 }
 };
}
