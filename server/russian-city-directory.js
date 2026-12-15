import {enqueueCityEventPush} from './russian-city-event-push.js';
import {catalogPhotos} from '../shared/catalog-photos.js';
import {CITY_DIRECTORY_KINDS,normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const cities=['spb','khb'];
export function createRussianCityDirectory({pool,now=Date.now}={}){
 return Object.freeze({async list(uid,input={}){
  if(!idOk(uid))throw fail('SOCIAL_ACCESS_DENIED',403);
  const a=await pool.query("SELECT id FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);if(!a.rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
  const {kind,city='spb',cursor=null,limit=100}=input||{};
  if(!CITY_DIRECTORY_KINDS.includes(kind)||!cities.includes(city)||!Number.isInteger(limit)||limit<1||limit>100||cursor!==null&&!idOk(cursor))throw fail('CITY_DIRECTORY_INVALID');
  const at=now();
  const {rows}=await pool.query("SELECT id,card FROM sb78.city_public_catalog WHERE kind=$1 AND city=$2 AND published AND NOT archived AND ($3::varchar IS NULL OR id>$3) AND (kind<>'event' OR (starts_at>$4 AND starts_at<=$5)) ORDER BY id LIMIT $6",[kind,city,cursor,new Date(at),new Date(at+30*86400000),limit+1]);
  const page=rows.slice(0,limit);
  return {kind,city,authoritative:true,items:page.map(r=>({...r.card,id:r.id})),nextCursor:rows.length>limit?page.at(-1).id:null};
 }});
}
export async function seedRussianCityDirectory(pool,entries,{apply=false,now=Date.now(),notifyNewEvents=false}={}){
 if(!Array.isArray(entries)||entries.length>2000)throw fail('CITY_DIRECTORY_INVALID');
 const ids=new Set(),validated=entries.map(e=>{
  const {kind,city,card}=e;
  if(!cities.includes(city)||kind==='event'&&city!=='spb'||kind!=='event'&&city!=='spb')throw fail('CITY_DIRECTORY_INVALID');
  const clean=normalizeCityDirectoryCard(kind,card),key=kind+':'+clean.id;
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
  const card={...old.card,description:description.trim(),photo:gallery[0]??'',photos:gallery};
  if(apply)await db.query('UPDATE sb78.city_public_catalog SET card=$3::jsonb,revision=revision+1,updated_at=now() WHERE kind=$1 AND id=$2',[kind,id,JSON.stringify(card)]);
  await db.query('COMMIT');
  return {kind,id,revision:apply?revision+1:revision,photoCount:gallery.length,applied:apply};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
