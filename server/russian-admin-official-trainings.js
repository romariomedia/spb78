import {createHash,randomUUID} from 'node:crypto';
import {CITIES,trainingDay,trainingStart,cityFromPoint} from '../shared/cities.js';
import {normalizeTraining,syncChat,validAttendance} from './russian-trainings.js';
import {enqueueTrainingChange} from './russian-training-push.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const str=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max?v.trim():null;
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const day=86400000;
const dateOf=v=>new Date(v).toISOString();
const statusOf=r=>r.status==='cancelled'?'cancelled':r.status==='completed'?'completed':r.source_payload?.officialStatus==='published'?'published':'draft';
const revisionOf=r=>Number.isSafeInteger(r.source_payload?.officialRevision)&&r.source_payload.officialRevision>=1?r.source_payload.officialRevision:1;
const stateSql="CASE WHEN t.status='cancelled' THEN 'cancelled' WHEN t.status='completed' THEN 'completed' WHEN t.source_payload->>'officialStatus'='published' THEN 'published' ELSE 'draft' END";
const countsSql="(SELECT count(*)::int FROM sb78.training_members m WHERE m.training_id=t.id AND m.status='joined') AS joined,(SELECT count(*)::int FROM sb78.training_members m WHERE m.training_id=t.id AND m.status='joined' AND m.checked_in_at IS NOT NULL) AS checked";
function view(r){const p=r.source_payload||{};return {id:r.id,city:p.cityId,status:statusOf(r),revision:revisionOf(r),seriesId:uuid(p.officialSeriesId)?p.officialSeriesId:null,title:r.title,sport:r.sport||'',description:r.description||'',organizer:p.officialOrganizer||'SportBuddy78',startsAt:dateOf(r.starts_at),dateKey:p.dateKey,time:p.time,address:p.address||'',venueId:p.venueId||'',venueName:p.venueName||'',venueRentalConfirmed:p.venueRentalConfirmed===true,lat:Number(r.latitude),lng:Number(r.longitude),capacity:p.participantsMax,participantGender:r.gender_filter||'any',level:p.level||'amateur',joined:r.joined??0,checkedIn:r.checked??0,completedAt:p.completedAt||null};}
const snapshot=r=>{const x=view(r);return {status:x.status,revision:x.revision,title:x.title,city:x.city,startsAt:x.startsAt,capacity:x.capacity,organizer:x.organizer,address:x.address,joined:x.joined,checkedIn:x.checkedIn,completedAt:x.completedAt};};
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function audit(db,email,op,row,before,reason,requestId=null){await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,request_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)',[randomUUID(),email,'official_training.'+op,'training',row.id,requestId,JSON.stringify(before),JSON.stringify({...snapshot(row),reason})]);}
async function get(db,id,lock=false){const {rows:[r]}=await db.query('SELECT t.*,'+countsSql+" FROM sb78.trainings t WHERE t.id=$1 AND t.organizer_type='official'"+(lock?' FOR UPDATE OF t':''),[id]);if(!r)throw fail('ADMIN_OFFICIAL_NOT_FOUND',404);return r;}
function draft(value){
 if(!only(value,['city','title','sport','description','organizer','dateKey','time','address','venueId','venueName','venueRentalConfirmed','lat','lng','capacity','participantGender','level']))throw fail('ADMIN_INVALID_INPUT');
 const {city,lat,lng,capacity,participantGender,level}=value,organizer=str(value.organizer,3,120),title=str(value.title,3,120),sport=str(value.sport,2,120),address=str(value.address,5,300),description=str(value.description,0,2000),venueName=str(value.venueName||'',0,160),venueId=str(value.venueId||'',0,120);
 if(!Object.hasOwn(CITIES,city)||!organizer||!title||!sport||!address||description===null||venueName===null||venueId===null||venueId&&!idOk(venueId)||!Number.isFinite(lat)||!Number.isFinite(lng)||!['any','male','female'].includes(participantGender)||!['amateur','semi-pro','pro'].includes(level))throw fail('ADMIN_INVALID_INPUT');
 // The confirmed meeting point must be in the requested region, not (0,0)
 // or a silently substituted city center. Petersburg's region includes Peterhof.
 const pointCity=cityFromPoint(lat,lng)==='khb'?'khb':lat>=59.35&&lat<=60.6&&lng>=28.8&&lng<=31.7?'spb':null;
 if(pointCity!==city)throw fail('ADMIN_OFFICIAL_COORDINATES',400);
 let d;try{d=normalizeTraining({title,sport,description,participantsMax:capacity,lat,lng,dateKey:value.dateKey,time:value.time,address,venueId,venueName,venueRentalConfirmed:value.venueRentalConfirmed===true,participantGender,level});}catch{throw fail('ADMIN_INVALID_INPUT');}
 // Do not infer city from free-text address, which can contradict coordinates.
 if(d.cityId!==city||trainingStart(d)!==Date.parse(d.dateKey+'T'+d.time+':00'+CITIES[city].offset))throw fail('ADMIN_INVALID_INPUT');
 return {...d,officialOrganizer:organizer};
}
function future(d,at){const start=trainingStart(d);if(!Number.isFinite(start)||start<=at||start>at+366*day)throw fail('ADMIN_OFFICIAL_SCHEDULE',409);return new Date(start);}
function approved(input){if(input.confirmed!==true||!str(input.reason,5,300))throw fail('ADMIN_INVALID_INPUT');return input.reason.trim();}
function weekly(d,i){return {...d,dateKey:new Date(Date.parse(d.dateKey+'T00:00:00Z')+i*7*day).toISOString().slice(0,10)};}
export function createRussianOfficialTrainingAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function auth(token){const s=await requireAdmin(token);if(!s?.authorized||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,input={}){
   await auth(token);const {city='spb',status='all',after=null}=input;
   if(!only(input,['city','status','after'])||!Object.hasOwn(CITIES,city)||!['all','draft','published','completed','cancelled'].includes(status)||after!==null&&!idOk(after))throw fail('ADMIN_INVALID_INPUT');
   // Cursor represents an exact prior row; order by start then id, not hash.
   const {rows}=await pool.query(`SELECT t.*,${countsSql} FROM sb78.trainings t WHERE t.organizer_type='official' AND t.source_payload->>'cityId'=$1 AND t.starts_at IS NOT NULL AND ($2='all' OR ${stateSql}=$2) AND ($3::varchar IS NULL OR (t.starts_at,t.id)>(SELECT starts_at,id FROM sb78.trainings WHERE id=$3 AND organizer_type='official' AND source_payload->>'cityId'=$1)) ORDER BY t.starts_at,t.id LIMIT 31`,[city,status,after]);
   return {items:rows.slice(0,30).map(view),nextCursor:rows.length>30?rows[29].id:null};
  },
  async create(token,input={}){
   const email=await auth(token),{requestId,training,repeatWeeks=1}=input;
   if(!only(input,['requestId','training','repeatWeeks'])||!uuid(requestId)||!Number.isInteger(repeatWeeks)||repeatWeeks<1||repeatWeeks>8)throw fail('ADMIN_INVALID_INPUT');
   const d=draft(training),fingerprint=hash([d,repeatWeeks]),at=now(),series=Array.from({length:repeatWeeks},(_,i)=>weekly(d,i));
   return tx(pool,async db=>{await auth(token);await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['official-series:'+requestId]);
    const ids=series.map((_,i)=>'tr_'+hash(['official',requestId,i]).slice(0,40));
    const {rows:prior}=await db.query("SELECT t.*,"+countsSql+" FROM sb78.trainings t WHERE t.id=ANY($1::varchar[]) ORDER BY starts_at,id",[ids]);
    if(prior.length){if(prior.length!==series.length||prior.some(r=>r.organizer_type!=='official'||r.source_payload?.requestFingerprint!==fingerprint))throw fail('ADMIN_OFFICIAL_STALE',409);return {items:prior.map(view)};}
    const items=[];for(let i=0;i<series.length;i++){const w=series[i],start=future(w,at),payload={...w,officialStatus:'draft',officialRevision:1,officialSeriesId:requestId,requestFingerprint:fingerprint};
     await db.query("INSERT INTO sb78.trainings(id,organizer_type,title,sport,description,starts_at,venue_id,latitude,longitude,gender_filter,source_payload,created_at,updated_at) VALUES($1,'official',$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$11)",[ids[i],w.title,w.sport,w.description,start,w.venueId||null,w.lat,w.lng,w.participantGender,JSON.stringify(payload),new Date(at)]);
     const r=await get(db,ids[i]);await audit(db,email,'create_draft',r,null,'Official draft only',requestId);items.push(view(r));
    }return {items};
   });
  },
  async update(token,input={}){
   const email=await auth(token),{id,revision,training}=input;
   if(!only(input,['id','revision','training','confirmed','reason'])||!idOk(id)||!Number.isSafeInteger(revision)||revision<1)throw fail('ADMIN_INVALID_INPUT');
   const d=draft(training),reason=approved(input),at=now(),start=future(d,at);
   return tx(pool,async db=>{await auth(token);const old=await get(db,id,true),state=statusOf(old);if(revisionOf(old)!==revision)throw fail('ADMIN_OFFICIAL_STALE',409);
    if(!['draft','published'].includes(state)||state==='published'&&Date.parse(old.starts_at)<=at)throw fail('ADMIN_OFFICIAL_CLOSED',409);
    if(d.participantsMax<old.joined||old.joined>0&&(d.cityId!==old.source_payload.cityId||d.participantGender!==old.gender_filter))throw fail('ADMIN_OFFICIAL_CAPACITY',409);
    const changed=['dateKey','time','lat','lng','venueId','venueName','address','sport','officialOrganizer'].some(k=>d[k]!==old.source_payload[k]);
    if(changed&&old.checked>0)throw fail('ADMIN_OFFICIAL_CHECKIN_LOCK',409);
    const payload={...d,officialStatus:state,officialRevision:revision+1,officialSeriesId:old.source_payload.officialSeriesId,officialPublishedAt:old.source_payload.officialPublishedAt,requestFingerprint:old.source_payload.requestFingerprint},pushRevision=changed?randomUUID():old.push_revision;
    await db.query("UPDATE sb78.trainings SET title=$2,sport=$3,description=$4,starts_at=$5,venue_id=$6,latitude=$7,longitude=$8,gender_filter=$9,source_payload=$10::jsonb,push_revision=$11,updated_at=$12 WHERE id=$1",[id,d.title,d.sport,d.description,start,d.venueId||null,d.lat,d.lng,d.participantGender,JSON.stringify(payload),pushRevision,new Date(at)]);
    const next=await get(db,id);if(state==='published'&&changed)await enqueueTrainingChange(db,id,pushRevision,'training_changed');await audit(db,email,'update',next,snapshot(old),reason);return view(next);
   });
  },
  async action(token,input={}){
   const email=await auth(token),{id,revision,operation}=input;
   if(!only(input,['id','revision','operation','reason','confirmed'])||!idOk(id)||!Number.isSafeInteger(revision)||revision<1||!['publish','cancel','complete'].includes(operation))throw fail('ADMIN_INVALID_INPUT');
   const reason=approved(input),at=now();
   return tx(pool,async db=>{await auth(token);const old=await get(db,id,true),state=statusOf(old);if(revisionOf(old)!==revision)throw fail('ADMIN_OFFICIAL_STALE',409);
    if(operation==='publish'){
     if(state!=='draft'||!old.source_payload.officialOrganizer)throw fail('ADMIN_OFFICIAL_CLOSED',409);
     const v=view(old),checked=draft(Object.fromEntries(['city','title','sport','description','organizer','dateKey','time','address','venueId','venueName','venueRentalConfirmed','lat','lng','capacity','participantGender','level'].map(k=>[k,v[k]])));
     if(+future(checked,at)!==Date.parse(old.starts_at))throw fail('ADMIN_INVALID_INPUT');
    }
    if(operation==='cancel'&&!['draft','published'].includes(state)||operation==='complete'&&state!=='published')throw fail('ADMIN_OFFICIAL_CLOSED',409);
    const start=Date.parse(old.starts_at);
    if(operation==='complete'){
     if(old.source_payload.dateKey!==trainingDay(old.source_payload,at)||at<start+15*60000)throw fail('ADMIN_OFFICIAL_SCHEDULE',409);
     const {rows}=await db.query("SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND status='joined' AND checked_in_at IS NOT NULL",[id]);
     if(!rows.some(r=>validAttendance(start,Date.parse(r.checked_in_at),at)))throw fail('ADMIN_OFFICIAL_CHECKIN_REQUIRED',409);
    }
    const nextState=operation==='publish'?'published':operation==='cancel'?'cancelled':'completed';
    const pushRevision=randomUUID(),patch={officialStatus:nextState,officialRevision:revision+1,...(operation==='publish'?{officialPublishedAt:new Date(at).toISOString()}:{}),...(operation==='complete'?{completedAt:new Date(at).toISOString()}:{})};
    await db.query('UPDATE sb78.trainings SET status=$2,source_payload=source_payload||$3::jsonb,push_revision=$4,updated_at=$5 WHERE id=$1',[id,operation==='publish'?'active':nextState,JSON.stringify(patch),pushRevision,new Date(at)]);
    if(operation!=='publish'){await syncChat(db,id,true);if(operation==='cancel'&&state==='published')await enqueueTrainingChange(db,id,pushRevision,'training_cancelled');}
    const next=await get(db,id);await audit(db,email,operation,next,snapshot(old),reason);return view(next);
   });
  }
 });
}
