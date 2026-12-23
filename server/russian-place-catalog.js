import {validPartnerCityPoint} from '../shared/partner-city-point.js';
import {BUSINESS_FREE_FROM,BUSINESS_FREE_UNTIL,businessPilotActive} from '../shared/business-pilot.js';
import {catalogPhotos} from '../shared/catalog-photos.js';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
import {randomUUID} from 'node:crypto';
import {sanitizeMassage} from './massage.js';
import {validVenueCoordinates} from '../shared/venue-location.js';
import {COMMERCIAL_LAUNCH_AT} from './business-billing.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const types=['venue','massage'],cities=['spb','khb'];
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const list=(v,max,n)=>Array.isArray(v)?[...new Set(v.map(x=>text(x,max)).filter(Boolean))].slice(0,n):[];
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}};
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
export function normalizePlaceCard(type,input={}){
 if(!types.includes(type)||!input||typeof input!=='object'||Array.isArray(input))throw fail('ADMIN_INVALID_INPUT');
 if(type==='massage'){
  try{return sanitizeMassage(input,{}, {localImages:true});}catch{throw fail('ADMIN_INVALID_INPUT');}
 }
 const name=text(input.name,160),address=text(input.address,300),sports=list(input.sports,60,12);
 if(name.length<2||address.length<3||!sports.length)throw fail('ADMIN_INVALID_INPUT');
 const result={name,address,sports,status:['curated','needs_confirmation','restricted'].includes(input.status)?input.status:'needs_confirmation',isPublished:input.isPublished!==false,isVerified:input.isVerified===true};
 for(const [key,max] of Object.entries({networkId:80,checkedAt:10,phone:80,hours:180,priceText:180,description:3000,note:1000,contactName:160,priceNote:500,priceValidThrough:10}))if(text(input[key],max))result[key]=text(input[key],max);
 if(validVenueCoordinates(input.coordinates))result.coordinates={lat:input.coordinates.lat,lng:input.coordinates.lng};
 if(typeof input.rating==='number'&&Number.isFinite(input.rating)&&input.rating>=0&&input.rating<=5)result.rating=input.rating;
 if(Number.isSafeInteger(input.reviews)&&input.reviews>=0)result.reviews=input.reviews;
 if(url(input.website))result.website=url(input.website);
 for(const field of ['ratingSource','priceSource'])if(url(input[field]))result[field]=url(input[field]);
 if(result.priceValidThrough&&(!result.priceText||!result.priceSource||!/^\d{4}-\d{2}-\d{2}$/.test(result.priceValidThrough)))delete result.priceValidThrough;
 try{result.photos=catalogPhotos(input.photos);}catch{throw fail('ADMIN_INVALID_INPUT');}
 result.amenities=list(input.amenities,80,20);
 return result;
}
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true;
const commercialAt=at=>new Date(at)>=new Date(COMMERCIAL_LAUNCH_AT);
const visibility="c.published AND NOT c.archived AND NOT COALESCE(b.admin_paused,false) AND (NOT $3::boolean OR b.owner_user_id IS NULL OR COALESCE(GREATEST(b.paid_until,b.complimentary_until)>$4::timestamptz,false)) AND (b.owner_user_id IS NULL OR (u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb))";
async function config(db,at){
 const {rows:[r]}=await db.query("SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main'");
 if(!r)throw fail('SOCIAL_NOT_CONFIGURED',503);return r.commercial_enabled&&commercialAt(at);
}
const join=' FROM sb78.place_catalog c LEFT JOIN sb78.business_listing_accounts b ON b.subject_type=c.subject_type AND b.subject_id=c.subject_id LEFT JOIN sb78.users u ON u.id=b.owner_user_id ';
export async function russianPlaceVisible(db,type,id,at){
 const commercial=await config(db,at);
 const r=await db.query('SELECT c.subject_id'+join+'WHERE c.subject_type=$1 AND c.subject_id=$2 AND '+visibility,[type,id,commercial,new Date(at)]);return r.rowCount===1;
}
export function createRussianPlaceCatalog({pool,now=Date.now,allowPartnerVideos=false}={}){
 return Object.freeze({async list(uid,input={}){
  if(!idOk(uid))throw fail('SOCIAL_INVALID_INPUT');
  const {rows:[u]}=await pool.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1',[uid]);if(!active(u))throw fail('SOCIAL_ACCESS_DENIED',403);
  const {subjectType:type,city='spb',limit=50,cursor=null}=input||{};
  if(!types.includes(type)||!cities.includes(city)||!Number.isInteger(limit)||limit<1||limit>100||cursor!==null&&(!cursor||typeof cursor.promoted!=='boolean'||!idOk(cursor.id)||cursor.type!==type||cursor.city!==city))throw fail('SOCIAL_INVALID_INPUT');
  const at=now(),commercial=await config(pool,at);
  const {rows}=await pool.query('WITH visible AS (SELECT c.subject_id,c.card,COALESCE(b.promoted_until>$4::timestamptz,false) AS promoted'+join+'WHERE c.subject_type=$1 AND c.city=$2 AND '+visibility+') SELECT * FROM visible WHERE ($5::boolean IS NULL OR promoted<$5::boolean OR (promoted=$5::boolean AND subject_id>$6::varchar)) ORDER BY promoted DESC,subject_id LIMIT $7',[type,city,commercial,new Date(at),cursor?.promoted??null,cursor?.id??null,limit+1]);
  const page=rows.slice(0,limit),last=page.at(-1);
  return {items:page.map(r=>{const {partnerVideoIds,privatePartnerApproved,...card}=r.card;return {...card,...(allowPartnerVideos&&Array.isArray(partnerVideoIds)?{partnerVideoIds}:{}),id:r.subject_id,isPublished:true,isPromoted:r.promoted};}),nextCursor:rows.length>limit?{type,city,promoted:last.promoted,id:last.subject_id}:null,authoritative:true};
 }});
}
async function createRow(db,{type,id,city,card}){
 // Registry and catalogue use the same stable ID. A pre-existing owner is preserved.
 await db.query('INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[type,id,card.name]);
 return (await db.query('INSERT INTO sb78.place_catalog(subject_type,subject_id,city,card,published) VALUES($1,$2,$3,$4::jsonb,$5) ON CONFLICT DO NOTHING RETURNING subject_id',[type,id,city,JSON.stringify(card),card.isPublished===true])).rowCount===1;
}
/** Create-only import from reviewed bundled public catalogue; no account or private profile import. */
export async function seedRussianPlaces(pool,entries,{apply=false}={}){
 if(!Array.isArray(entries)||entries.length>2000)throw fail('ADMIN_INVALID_INPUT');
 const keys=new Set(),validated=entries.map(({type,id,city,card})=>{
  if(!types.includes(type)||!idOk(id)||!cities.includes(city)||keys.has(type+':'+id))throw fail('ADMIN_INVALID_INPUT');
  keys.add(type+':'+id);
  const clean=normalizePlaceCard(type,card);
  // Individual specialists require explicit administrator review before publishing.
  if(type==='massage'&&clean.providerType==='private')clean.isPublished=false;
  return {type,id,city,card:clean};
 });
 return tx(pool,async db=>{
  const result={created:0,preserved:0,wouldCreate:0};
  for(const entry of validated){
   const old=await db.query('SELECT 1 FROM sb78.place_catalog WHERE subject_type=$1 AND subject_id=$2',[entry.type,entry.id]);
   if(old.rowCount)result.preserved++;
   else if(!apply)result.wouldCreate++;
   else if(await createRow(db,entry))result.created++;else result.preserved++;
  }
  return result;
 });
}
async function verifyUploadedPhotos(db,photos){
 const ids=[...new Set(photos.map(p=>/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(p)?.[1]).filter(Boolean))];
 if(ids.length&&(await db.query('SELECT id FROM sb78.catalog_photo_assets WHERE id=ANY($1::varchar[])',[ids])).rowCount!==ids.length)throw fail('ADMIN_INVALID_INPUT');
}
const leisureType=type=>type==='destination'||type==='rink';
const dateKey=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function normalizeAdminLeisure(type,id,city,input){
 if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.isPublished!=='boolean'||!cities.includes(city)||!['spb','lo','karelia','khb'].includes(input.region)||(input.region==='khb')!==(city==='khb'))throw fail('ADMIN_INVALID_INPUT');
 let photos,card;
 try{
  photos=catalogPhotos(input.photos);
  if(!Array.isArray(input.photos)||photos.some(p=>!p.startsWith('/')))throw Error('Local photos only');
  if(input.rating!=null&&(typeof input.rating!=='number'||!Number.isFinite(input.rating)||input.rating<0||input.rating>5))throw Error('Invalid rating');
  if(input.reviews!=null&&(!Number.isSafeInteger(input.reviews)||input.reviews<0||input.rating==null))throw Error('Invalid review count');
  // Uploaded catalog assets are valid gallery paths but are not legacy seed covers.
  card=normalizeCityDirectoryCard(type,{...input,id,category:type,photo:'',photos},{draft:!input.isPublished});
  card.photo=photos[0]??'';
  if(card.title.length<2||card.phone&&(!/^\+?[0-9 ()-]{6,80}$/.test(card.phone)||card.phone.replace(/\D/g,'').length<7||card.phone.replace(/\D/g,'').length>15))throw Error('Invalid contact');
  if(card.checkedAt&&!dateKey(card.checkedAt)||card.priceCheckedAt&&!dateKey(card.priceCheckedAt))throw Error('Invalid date');
  if(input.isPublished&&(!card.address||!card.checkedAt||!photos.length||!card.phone&&!card.website||card.rating!=null&&!card.ratingSource||card.priceText&&(!card.priceSource||!card.priceCheckedAt)))throw Error('Publication evidence required');
 }catch{throw fail('ADMIN_INVALID_INPUT');}
 return card;
}
async function mutateAdminLeisure(db,{email,type,id,city,revision,operation,input}){
 // Serialize new IDs and edits. The catalogue row lock also excludes meeting creation (FOR SHARE).
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['city-place:'+type+':'+id]);
 const {rows:[old]}=await db.query('SELECT * FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2 FOR UPDATE',[type,id]);
 if((old?.revision??0)!==revision)throw fail('ADMIN_PLACE_STALE',409);
 if(old&&city!==old.city)throw fail('ADMIN_INVALID_INPUT');
 let card,published,archived;
 if(operation==='archive'){
  if(!old)throw fail('ADMIN_PLACE_NOT_FOUND',404);
  card=old.card;published=false;archived=true;
 }else{
  card=normalizeAdminLeisure(type,id,city,input.card);published=input.card.isPublished;archived=false;
  await verifyUploadedPhotos(db,card.photos);
 }
 // Until archived leisure history has independent access, never hide or relocate a place that has meetings,
 // including past meetings. Users must retain their existing chat and historical context.
 if(old&&(old.published&&!published||operation==='archive'||card.title!==old.card.title||card.address!==old.card.address||card.region!==old.card.region)){
  if((await db.query('SELECT 1 FROM sb78.city_meetings WHERE kind=$1 AND catalog_id=$2 LIMIT 1',[type,id])).rowCount)throw fail('ADMIN_PLACE_HAS_MEETINGS',409);
 }
 const returning=" RETURNING kind AS subject_type,id AS subject_id,city,card || jsonb_build_object('name',card->>'title') AS card,published,archived,revision";
 const result=old
  ?await db.query('UPDATE sb78.city_public_catalog SET card=$3::jsonb,published=$4,archived=$5,revision=revision+1,updated_at=now() WHERE kind=$1 AND id=$2'+returning,[type,id,JSON.stringify(card),published,archived])
  :await db.query('INSERT INTO sb78.city_public_catalog(kind,id,city,card,published) VALUES($1,$2,$3,$4::jsonb,$5) ON CONFLICT DO NOTHING'+returning,[type,id,city,JSON.stringify(card),published]);
 const next=result.rows[0];if(!next)throw fail('ADMIN_PLACE_STALE',409);
 await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'place.'+operation,type,id,JSON.stringify(old?{revision:old.revision,published:old.published,archived:old.archived}:null),JSON.stringify({revision:next.revision,published:next.published,archived:next.archived,photoCount:next.card.photos?.length??0})]);
 return next;
}
export function createRussianPlaceAdmin({pool,requireAdmin}={}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,input={}){
   await auth(token);const {subjectType:type,city='spb',limit=50,after=null,search='',status='all'}=input||{};
   if(![...types,'destination','rink'].includes(type)||!cities.includes(city)||!Number.isInteger(limit)||limit<1||limit>100||after!==null&&!idOk(after)||typeof search!=='string'||search.length>100||!['all','published','draft','archived'].includes(status))throw fail('ADMIN_INVALID_INPUT');
   if(type==='destination'||type==='rink'){
    const {rows}=await pool.query("SELECT kind AS subject_type,id AS subject_id,city,card || jsonb_build_object('name',card->>'title') AS card,published,archived,revision FROM sb78.city_public_catalog WHERE kind=$1 AND city=$2 AND ($3::varchar IS NULL OR id>$3) AND ($5='' OR strpos(lower(COALESCE(card->>'title','')),lower($5))>0 OR strpos(lower(COALESCE(card->>'address','')),lower($5))>0 OR id=$5) AND ($6='all' OR ($6='published' AND published AND NOT archived) OR ($6='draft' AND NOT published AND NOT archived) OR ($6='archived' AND archived)) ORDER BY id LIMIT $4",[type,city,after,limit+1,search.trim(),status]);
    return {items:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].subject_id:null};
   }
   const {rows}=await pool.query("SELECT * FROM sb78.place_catalog WHERE subject_type=$1 AND city=$2 AND ($3::varchar IS NULL OR subject_id>$3) AND ($5='' OR strpos(lower(COALESCE(card->>'name','')),lower($5))>0 OR strpos(lower(COALESCE(card->>'address','')),lower($5))>0 OR subject_id=$5) AND ($6='all' OR ($6='published' AND published AND NOT archived) OR ($6='draft' AND NOT published AND NOT archived) OR ($6='archived' AND archived)) ORDER BY subject_id LIMIT $4",[type,city,after,limit+1,search.trim(),status]);
   return {items:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].subject_id:null};
  },
  async mutate(token,input={}){
   const email=await auth(token),{subjectType:type,subjectId:id,city,revision,operation}=input;
   if(![...types,'destination','rink'].includes(type)||!idOk(id)||!Number.isSafeInteger(revision)||revision<0||!['save','archive','save_details'].includes(operation)||operation==='save_details'&&!leisureType(type))throw fail('ADMIN_INVALID_INPUT');
   if(leisureType(type)&&operation!=='save')return tx(pool,db=>mutateAdminLeisure(db,{email,type,id,city,revision,operation,input}));
   if(type==='destination'||type==='rink')return tx(pool,async db=>{
    const {rows:[old]}=await db.query('SELECT * FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2 FOR UPDATE',[type,id]);
    if(!old)throw fail('ADMIN_PLACE_NOT_FOUND',404);
    if(old.revision!==revision)throw fail('ADMIN_PLACE_STALE',409);
    if(operation!=='save'||city!==old.city)throw fail('ADMIN_INVALID_INPUT');
    const description=input.card?.description;let photos;
    try{photos=catalogPhotos(input.card?.photos);if(!Array.isArray(input.card?.photos)||photos.some(p=>!p.startsWith('/'))||typeof description!=='string'||!description.trim()||description.length>3000)throw Error('invalid');}catch{throw fail('ADMIN_INVALID_INPUT');}
    await verifyUploadedPhotos(db,photos);
    const card={...old.card,description:description.trim(),photo:photos[0]??'',photos};
    const {rows:[next]}=await db.query("UPDATE sb78.city_public_catalog SET card=$3::jsonb,revision=revision+1,updated_at=now() WHERE kind=$1 AND id=$2 RETURNING kind AS subject_type,id AS subject_id,city,card || jsonb_build_object('name',card->>'title') AS card,published,archived,revision",[type,id,JSON.stringify(card)]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'place.content',type,id,JSON.stringify({revision:old.revision}),JSON.stringify({revision:next.revision,photoCount:photos.length})]);return next;
   });
   return tx(pool,async db=>{
    // Match business operations lock order: registry before catalogue.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['place:'+type+':'+id]);
    await db.query('SELECT 1 FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,id]);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.place_catalog WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,id]);
    if((old?.revision??0)!==revision)throw fail('ADMIN_PLACE_STALE',409);
    if(operation==='archive'&&!old)throw fail('ADMIN_PLACE_NOT_FOUND',404);
    let next;
    if(operation==='archive'){
     const r=await db.query("UPDATE sb78.place_catalog SET archived=true,published=false,revision=revision+1,updated_at=now() WHERE subject_type=$1 AND subject_id=$2 RETURNING *",[type,id]);next=r.rows[0];
    }else{
     if(!cities.includes(city)||typeof input.card?.isPublished!=='boolean')throw fail('ADMIN_INVALID_INPUT');
     const card=normalizePlaceCard(type,input.card);
     // A changed tariff must not inherit evidence or expiry of the old tariff.
     if(type==='venue'&&old&&card.priceText!==old.card.priceText&&card.priceSource===old.card.priceSource)for(const k of ['priceSource','priceNote','priceValidThrough'])delete card[k];
     if(type==='massage'&&old&&card.priceText!==old.card.priceText&&card.research&&card.research.priceSourceUrl===old.card.research?.priceSourceUrl){delete card.research.priceSourceUrl;delete card.research.priceCheckedAt;}
     if(Array.isArray(old?.card?.partnerVideoIds))card.partnerVideoIds=old.card.partnerVideoIds;
     await verifyUploadedPhotos(db,type==='venue'?card.photos:card.media.filter(x=>x.type==='image').map(x=>x.url));
     if(card.isPublished&&type==='massage'&&card.providerType==='private'&&input.confirmedPublicConsent!==true)throw fail('ADMIN_PUBLIC_CONSENT_REQUIRED',409);
     if(type==='massage'&&card.providerType==='private'&&(card.isPublished&&input.confirmedPublicConsent===true||old?.card?.privatePartnerApproved===true))card.privatePartnerApproved=true;
     if(!old){if(!await createRow(db,{type,id,city,card}))throw fail('ADMIN_PLACE_STALE',409);}
     else await db.query('UPDATE sb78.place_catalog SET city=$3,card=$4::jsonb,published=$5,archived=false,revision=revision+1,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[type,id,city,JSON.stringify(card),card.isPublished]);
     await db.query('UPDATE sb78.business_listing_accounts SET label=$3,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[type,id,card.name]);
     next=(await db.query('SELECT * FROM sb78.place_catalog WHERE subject_type=$1 AND subject_id=$2',[type,id])).rows[0];
    }
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'place.'+operation,type,id,JSON.stringify(old?{revision:old.revision,published:old.published,archived:old.archived}:null),JSON.stringify({revision:next.revision,published:next.published,archived:next.archived,...(operation==='save'&&type==='massage'&&next.card.providerType==='private'&&next.published?{confirmedPublicConsent:true}:{})})]);
    return next;
   });
  }
 });
}

export const PARTNER_SELF_SERVICE_FROM=Date.parse(BUSINESS_FREE_FROM);
export const PARTNER_SELF_SERVICE_UNTIL=Date.parse(BUSINESS_FREE_UNTIL);
const partnerFields={venue:['name','description','phone','hours','priceText','website','sports','amenities','photos','coordinates'],massage:['name','description','services','priceText','hours','phone','bookingUrl','media','coordinates']};
const partnerPilot=businessPilotActive;
export function partnerCardAvailability(row,commercial,at){
 const paused=!!row.admin_paused,archived=!!row.archived,editable=!paused&&!archived;
 const privateApproved=row.card?.providerType!=='private'||row.published||row.card?.privatePartnerApproved===true||row.private_consent===true;
 const entitled=!commercial||Math.max(new Date(row.paid_until||0).getTime(),new Date(row.complimentary_until||0).getTime())>at;
 return {editable,mayPublish:editable&&privateApproved,visibility:paused?'paused':archived?'archived':!row.published?'draft':entitled?'visible':'expired'};
}


export function createRussianPartnerCardService({pool,now=Date.now,allowVideos=false}={}){
 async function account(db,uid,lock=false){
  if(!idOk(uid))throw fail('SOCIAL_INVALID_INPUT');
  const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
  if(!active(u))throw fail('SOCIAL_ACCESS_DENIED',403);
 }
 const view=(r,at,commercial)=>({subjectType:r.subject_type,subjectId:r.subject_id,city:r.city,requiredComplete:r.onboarding_approved===true,revision:r.revision,card:r.card,published:r.published,...partnerCardAvailability(r,commercial,at)});
 return Object.freeze({
  async list(uid){
   await account(pool,uid);
   const at=now(),commercial=await config(pool,at),{rows}=await pool.query("SELECT c.*,b.admin_paused,b.paid_until,b.complimentary_until,EXISTS(SELECT 1 FROM sb78.partner_applications a WHERE a.status='approved' AND a.subject_type=c.subject_type AND a.subject_id=c.subject_id AND a.owner_user_id=b.owner_user_id AND c.subject_id='partner-'||a.id::text) AS onboarding_approved,EXISTS(SELECT 1 FROM sb78.partner_applications a WHERE a.status='approved' AND a.subject_type=c.subject_type AND a.subject_id=c.subject_id AND a.owner_user_id=b.owner_user_id AND a.details->>'publicConsent'='true') AS private_consent FROM sb78.business_listing_accounts b JOIN sb78.place_catalog c USING(subject_type,subject_id) WHERE b.owner_user_id=$1 ORDER BY c.subject_type,c.subject_id LIMIT 100",[uid]);
   return {pilotFrom:new Date(PARTNER_SELF_SERVICE_FROM).toISOString(),pilotUntil:new Date(PARTNER_SELF_SERVICE_UNTIL).toISOString(),pilotActive:partnerPilot(at),selfService:true,videoPublicationEnabled:allowVideos===true,items:rows.map(r=>view(r,at,commercial))};
  },
  async save(uid,input={}){
   const {subjectType:type,subjectId:id,revision,changes,published}=input??{};
   if(!types.includes(type)||!idOk(id)||!Number.isSafeInteger(revision)||revision<1||typeof published!=='boolean'||!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(k=>!partnerFields[type].includes(k)&&!(allowVideos&&k==='partnerVideoIds')))throw fail('SOCIAL_INVALID_INPUT');
   return tx(pool,async db=>{
    const at=now();
    await account(db,uid,true);
    const {rows:[b]}=await db.query('SELECT * FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,id]);
    if(!b||b.owner_user_id!==uid||b.admin_paused)throw fail('SOCIAL_ACCESS_DENIED',403);
    const {rows:[old]}=await db.query("SELECT c.*,EXISTS(SELECT 1 FROM sb78.partner_applications a WHERE a.status='approved' AND a.subject_type=c.subject_type AND a.subject_id=c.subject_id AND a.owner_user_id=$3 AND c.subject_id='partner-'||a.id::text) AS onboarding_approved,EXISTS(SELECT 1 FROM sb78.partner_applications a WHERE a.status='approved' AND a.subject_type=c.subject_type AND a.subject_id=c.subject_id AND a.owner_user_id=$3 AND a.details->>'publicConsent'='true') AS private_consent FROM sb78.place_catalog c WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE OF c",[type,id,uid]);
    if(!old||old.archived)throw fail('SOCIAL_ACCESS_DENIED',403);
    if(old.revision!==revision)throw fail('SOCIAL_PARTNER_STALE',409);
    const fixedLocation=type==='venue'||old.card.providerType==='salon';
    if(Object.hasOwn(changes,'coordinates')&&(!fixedLocation||changes.coordinates!==null&&!validPartnerCityPoint(old.city,changes.coordinates)))throw fail('SOCIAL_PARTNER_INVALID_POINT');
    // Existing attachments can be reordered. New images must belong to this exact card and owner.
    async function ownPhoto(url){
     const asset=/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(typeof url==='string'?url:'')?.[1];
     return !!asset&&(await db.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1 AND partner_owner_user_id=$2 AND partner_subject_type=$3 AND partner_subject_id=$4',[asset,uid,type,id])).rowCount===1;
    }
    if(type==='venue'&&'photos' in changes){
     if(!Array.isArray(changes.photos)||changes.photos.length>8)throw fail('SOCIAL_INVALID_INPUT');
     for(const url of changes.photos)if(!(old.card.photos??[]).includes(url)&&!await ownPhoto(url))throw fail('SOCIAL_INVALID_INPUT');
    }
    if(type==='massage'&&'media' in changes){
     if(!Array.isArray(changes.media)||changes.media.length>8)throw fail('SOCIAL_INVALID_INPUT');
     for(const m of changes.media)if(!m||(!(old.card.media??[]).some(y=>y.type===m.type&&y.url===m.url)&&!(m.type==='image'&&await ownPhoto(m.url))))throw fail('SOCIAL_INVALID_INPUT');
    }
    if('partnerVideoIds' in changes){
     const ids=changes.partnerVideoIds;
     if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x)))throw fail('SOCIAL_INVALID_INPUT');
     if(ids.length){
      const {rowCount}=await db.query("SELECT id FROM sb78.media_assets WHERE id=ANY($1::uuid[]) AND owner_user_id=$2 AND provider='supabase_storage' AND cleanup_state='live' AND public_url='' AND mime_type='video/mp4' AND media_type='video' AND bytes BETWEEN 1 AND 8388608 AND metadata->>'visibility'='private' AND metadata->>'purpose'='partner-video' AND metadata->>'partnerSubjectType'=$3 AND metadata->>'partnerSubjectId'=$4",[ids,uid,type,id]);
      if(rowCount!==ids.length)throw fail('SOCIAL_INVALID_INPUT');
     }
    }
    // Private practitioner consent remains an administrator-controlled publication prerequisite.
    if(type==='massage'&&old.card.providerType==='private'&&published&&!old.published&&old.card.privatePartnerApproved!==true&&!old.private_consent)throw fail('SOCIAL_PARTNER_REVIEW_REQUIRED',409);
    let normalized;try{normalized=normalizePlaceCard(type,{...old.card,...changes,isPublished:published});}catch{throw fail('SOCIAL_INVALID_INPUT');}
    if(published&&old.onboarding_approved){
     const imageCount=type==='venue'?normalized.photos.length:normalized.media.filter(m=>m.type==='image').length;
     if(!normalized.priceText||normalized.description?.length<10||!normalized.description||!imageCount||!(normalized.phone||(type==='venue'?normalized.website:normalized.bookingUrl)))throw fail('SOCIAL_PARTNER_CARD_INCOMPLETE',409);
     if(fixedLocation&&!validPartnerCityPoint(old.city,normalized.coordinates))throw fail('SOCIAL_PARTNER_POINT_REQUIRED',409);
    }
    const card={...old.card,isPublished:published};
    if(type==='massage'&&old.card.providerType==='private'&&(old.published||old.private_consent))card.privatePartnerApproved=true;
    for(const k of Object.keys(changes)){if(k==='partnerVideoIds')card[k]=[...changes[k]];else if(Object.hasOwn(normalized,k))card[k]=normalized[k];else delete card[k];}
    if(Object.hasOwn(changes,'priceText')){
     card.priceManagedByPartner=true;card.priceUpdatedAt=new Date(at).toISOString();
     if(type==='venue')for(const k of ['priceSource','priceNote','priceValidThrough'])delete card[k];
     else if(card.research){card.research={...card.research};delete card.research.priceSourceUrl;delete card.research.priceCheckedAt;}
    }
    const {rows:[next]}=await db.query('UPDATE sb78.place_catalog SET card=$3::jsonb,published=$4,revision=revision+1,updated_at=now() WHERE subject_type=$1 AND subject_id=$2 RETURNING *',[type,id,JSON.stringify(card),published]);
    // Complimentary basic placement through the pilot, without promotion or ad privileges.
    const freeGrant=published&&at<PARTNER_SELF_SERVICE_UNTIL;
    const {rows:[entitlement]}=await db.query('UPDATE sb78.business_listing_accounts SET label=$3,complimentary_until=CASE WHEN $4 THEN GREATEST(complimentary_until,$5::timestamptz) ELSE complimentary_until END,updated_at=now() WHERE subject_type=$1 AND subject_id=$2 RETURNING paid_until,complimentary_until',[type,id,card.name,freeGrant,new Date(PARTNER_SELF_SERVICE_UNTIL)]);
    await db.query('INSERT INTO sb78.admin_audit(id,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)',[randomUUID(),'partner.self_edit',type,id,JSON.stringify({revision:old.revision,published:old.published}),JSON.stringify({actorUserId:uid,revision:next.revision,published:next.published,fields:Object.keys(changes),pilotUntil:new Date(PARTNER_SELF_SERVICE_UNTIL).toISOString()})]);
    return view({...next,...entitlement,admin_paused:false,onboarding_approved:old.onboarding_approved,private_consent:old.private_consent},at,await config(db,at));
   });
  }
 });
}
