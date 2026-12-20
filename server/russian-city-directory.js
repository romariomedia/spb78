import {randomUUID} from 'node:crypto';
import {newEventPoster} from '../shared/new-event-poster.js';
import {enqueueCityEventPush,enqueueCityEventChange} from './russian-city-event-push.js';
import {catalogPhotos} from '../shared/catalog-photos.js';
import {CITY_DIRECTORY_KINDS,normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const cities=['spb','khb'];
export function createRussianCityDirectory({pool,now=Date.now}={}){
 return Object.freeze({async list(uid,input={}){
  if(!idOk(uid))throw fail('SOCIAL_ACCESS_DENIED',403);
  const a=await pool.query("SELECT id FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);if(!a.rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
  const {kind,city='spb',cursor=null,limit=100,eventId}=input||{};
  if(!CITY_DIRECTORY_KINDS.includes(kind)||!cities.includes(city)||!Number.isInteger(limit)||limit<1||limit>100||cursor!==null&&!idOk(cursor))throw fail('CITY_DIRECTORY_INVALID');
  const at=now();
  if(eventId!==undefined){
   if(kind!=='event'||cursor!==null||!idOk(eventId))throw fail('CITY_DIRECTORY_INVALID');
   const {rows}=await pool.query(`SELECT c.id,c.card,c.archived FROM sb78.city_public_catalog c WHERE c.kind='event' AND c.id=$1 AND c.city=$5 AND ((c.published AND NOT c.archived AND c.starts_at>$2 AND c.starts_at<=$3) OR (EXISTS(SELECT 1 FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.user_id=$4 AND x.joined WHERE m.kind='event' AND m.catalog_id=c.id AND ((c.published AND NOT c.archived) OR (c.archived AND ((c.card->>'eventStatus'='cancelled' AND m.status='cancelled') OR (c.card->>'eventStatus'='completed' AND m.starts_at+interval '6 hours'<=$2)))))))`,[eventId,new Date(at),new Date(at+30*86400000),uid,city]);
   return {kind,city,authoritative:true,items:rows.map(r=>({...r.card,id:r.id,eventStatus:r.archived?r.card.eventStatus:'published'})),nextCursor:null};
  }
  // Keep the existing opaque ID cursor and public order, but expose a
  // constant event predicate to the planner and remove the unrelated OR.
  const {rows}=kind==='event'
   ?await pool.query("SELECT id,card FROM sb78.city_public_catalog WHERE kind='event' AND city=$1 AND published AND NOT archived AND ($2::varchar IS NULL OR id>$2) AND starts_at>$3 AND starts_at<=$4 ORDER BY id LIMIT $5",[city,cursor,new Date(at),new Date(at+30*86400000),limit+1])
   :await pool.query("SELECT id,card FROM sb78.city_public_catalog WHERE kind=$1 AND city=$2 AND published AND NOT archived AND ($3::varchar IS NULL OR id>$3) ORDER BY id LIMIT $4",[kind,city,cursor,limit+1]);
  const page=rows.slice(0,limit);
  return {kind,city,authoritative:true,items:page.map(r=>({...r.card,id:r.id})),nextCursor:rows.length>limit?page.at(-1).id:null};
 }});
}
export async function seedRussianCityDirectory(pool,entries,{apply=false,now=Date.now(),notifyNewEvents=false}={}){
 if(!Array.isArray(entries)||entries.length>2000)throw fail('CITY_DIRECTORY_INVALID');
 const ids=new Set(),validated=entries.map(e=>{
  const {kind,city,card}=e;
  if(!cities.includes(city)||kind!=='event'&&((city==='khb')!==(card?.region==='khb')))throw fail('CITY_DIRECTORY_INVALID');
  const clean=normalizeCityDirectoryCard(kind,card,{city}),key=kind+':'+clean.id;
  if(kind==='event'&&clean.photo.startsWith('/catalog-photos/asset-'))throw fail('CITY_DIRECTORY_INVALID');
  if(ids.has(key))throw fail('CITY_DIRECTORY_INVALID');ids.add(key);
  return {kind,city,card:clean,published:card.isPublished!==false&&card.status!=='draft'&&card.status!=='cancelled'&&card.status!=='archived'&&(kind!=='event'||card.status==='published')};
 });
 const db=await pool.connect();try{
  await db.query('BEGIN');
  const result={created:0,preserved:0,wouldCreate:0,pastSkipped:0};
  for(const e of validated){
   if(e.kind==='event'&&e.card.startsAt<=now){result.pastSkipped++;continue;}
   const prior=await db.query('SELECT 1 FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2',[e.kind,e.card.id]);
   if(prior.rowCount){result.preserved++;continue;}
   if(!apply){result.wouldCreate++;continue;}
   const inserted=await db.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published) VALUES($1,$2,$3,$4::jsonb,$5,$6) ON CONFLICT DO NOTHING",[e.kind,e.card.id,e.city,JSON.stringify(e.card),e.kind==='event'?new Date(e.card.startsAt):null,e.published]);
   if(inserted.rowCount){result.created++;if(notifyNewEvents&&e.kind==='event'&&e.published)await enqueueCityEventPush(db,e.card.id,now);}else result.preserved++;
  }
  await db.query('COMMIT');return result;
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}

// Operator-only content patch; never alters publication, source, address or event schedule.
export async function patchRussianLeisureContent(pool,input,{apply=false}={}){
 const {kind,id,revision,description,photos}=input??{};
 if(!['destination','rink'].includes(kind)||!idOk(id)||!Number.isSafeInteger(revision)||revision<1||Object.keys(input??{}).some(k=>!['kind','id','revision','description','photos'].includes(k))||typeof description!=='string'||!description.trim()||description.length>3000||!Array.isArray(photos))throw fail('CITY_DIRECTORY_INVALID');
 let gallery;try{gallery=catalogPhotos(photos);if(gallery.some(p=>!p.startsWith('/')))throw Error('Local images required');}catch{throw fail('CITY_DIRECTORY_INVALID');}
 const db=await pool.connect();try{
  await db.query('BEGIN');
  const {rows:[old]}=await db.query('SELECT card,revision FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2 FOR UPDATE',[kind,id]);
  if(!old)throw fail('CITY_DIRECTORY_NOT_FOUND',404);
  if(old.revision!==revision)throw fail('CITY_DIRECTORY_STALE',409);
  const ids=[...new Set(gallery.map(v=>/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(v)?.[1]).filter(Boolean))];
  if(ids.length&&(await db.query('SELECT id FROM sb78.catalog_photo_assets WHERE id=ANY($1::varchar[])',[ids])).rowCount!==ids.length)throw fail('CITY_DIRECTORY_INVALID');
  const card={...old.card,description:description.trim(),photo:gallery[0]??'',photos:gallery};
  if(apply)await db.query('UPDATE sb78.city_public_catalog SET card=$3::jsonb,revision=revision+1,updated_at=now() WHERE kind=$1 AND id=$2',[kind,id,JSON.stringify(card)]);
  await db.query('COMMIT');
  return {kind,id,revision:apply?revision+1:revision,photoCount:gallery.length,applied:apply};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}

// Operator-only reviewed event changes. Catalogue lock precedes meeting lock,
// matching attendee/chat operations. No delete, no recreation of fan groups.
export async function patchRussianCityEvent(pool,input,{apply=false,now=Date.now(),adminEmail=null}={}){
 const {id,revision,operation,card,officialSourceUrl,checkedAt,city}=input??{};
 if(!idOk(id)||!Number.isSafeInteger(revision)||revision<1||!['reschedule','cancel'].includes(operation)||Object.keys(input??{}).some(k=>!['id','revision','operation','card','officialSourceUrl','checkedAt','city'].includes(k)))throw fail('CITY_DIRECTORY_INVALID');
 if(typeof officialSourceUrl!=='string'||officialSourceUrl.length>1800||typeof checkedAt!=='string'||!checkedAt.trim()||checkedAt.length>40)throw fail('CITY_DIRECTORY_INVALID');
 let source;try{const u=new URL(officialSourceUrl);if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid source');source=u.href;}catch{throw fail('CITY_DIRECTORY_INVALID');}
 const db=await pool.connect();try{
  await db.query('BEGIN');
  const {rows:[old]}=await db.query("SELECT * FROM sb78.city_public_catalog WHERE kind='event' AND id=$1 FOR UPDATE",[id]);
  if(!old||city!==undefined&&city!==old.city)throw fail('CITY_DIRECTORY_NOT_FOUND',404);
  if(old.revision!==revision)throw fail('CITY_DIRECTORY_STALE',409);
  if(!old.published||old.archived||Date.parse(old.starts_at)<=now)throw fail('CITY_DIRECTORY_CLOSED',409);
  const cancel=operation==='cancel';
  let next={...old.card,source,checkedAt,eventStatus:'cancelled',ticketUrl:'',organizerUrl:old.card.isMediaLeague?source:''};
  if(cancel&&card!==undefined)throw fail('CITY_DIRECTORY_INVALID');
  if(!cancel){
   if(!card||card.id!==id||card.status!=='published'||card.coverUrl&&!newEventPoster(card.coverUrl))throw fail('CITY_DIRECTORY_INVALID');
   next=normalizeCityDirectoryCard('event',{...card,officialSourceUrl:source,checkedAt},{city:old.city});
   if(adminEmail)await assertAdminEventPoster(db,next.photo,old.card.photo);
   else if(next.photo.startsWith('/catalog-photos/asset-'))throw fail('CITY_DIRECTORY_INVALID');
   if(next.startsAt<=now||next.sport!==old.card.sport||next.league!==old.card.league||next.title!==old.card.title||next.isMediaLeague!==old.card.isMediaLeague)throw fail('CITY_DIRECTORY_INVALID');
   if(next.startsAt===Date.parse(old.starts_at)&&next.address===old.card.address&&next.locationName===old.card.locationName)throw fail('CITY_DIRECTORY_NO_CHANGE',409);
   if(old.card.retentionHold===true)next.retentionHold=true;
  }
  if(apply){
   await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,starts_at=$3,published=$4,archived=$5,event_schedule_revision=revision+1,revision=revision+1,updated_at=now() WHERE kind='event' AND id=$1",[id,JSON.stringify(next),new Date(next.startsAt),!cancel,cancel]);
   await db.query("UPDATE sb78.city_meetings SET starts_at=$2,title=$3,status=$4 WHERE kind='event' AND catalog_id=$1",[id,new Date(next.startsAt),next.title,cancel?'cancelled':'open']);
   await enqueueCityEventChange(db,id,revision+1,cancel?'event_cancelled':'event_changed');
   if(adminEmail)await auditAdminEvent(db,adminEmail,operation,id,{revision,startsAt:Date.parse(old.starts_at)},{revision:revision+1,startsAt:next.startsAt,published:!cancel,archived:cancel});
  }
  await db.query('COMMIT');
  return {id,revision:apply?revision+1:revision,operation,applied:apply,startsAt:next.startsAt,...(adminEmail&&apply?{card:next,published:!cancel,archived:cancel}:{})};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}

export async function assertAdminEventPoster(db,photo,previous=''){
 if(!photo)return;
 const asset=/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(photo);
 if(asset){if(!(await db.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1 AND partner_owner_user_id IS NULL',[asset[1]])).rowCount)throw fail('CITY_DIRECTORY_INVALID');await db.query('INSERT INTO sb78.event_poster_candidates(asset_id) VALUES($1) ON CONFLICT(asset_id) DO UPDATE SET last_touched_at=clock_timestamp()',[asset[1]]);return;}
 if(photo!==previous||!newEventPoster(photo))throw fail('CITY_DIRECTORY_INVALID');
}
export async function auditAdminEvent(db,email,operation,id,before,after){
 await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'city_event.'+operation,'event',id,JSON.stringify(before),JSON.stringify(after)]);
}
