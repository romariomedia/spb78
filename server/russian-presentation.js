import {defaultAppLimits,parseAppLimits} from '../shared/app-limits.js';
import {defaultSportsCatalog,parseSportsCatalog,packSportsEntries} from '../shared/app-sports-catalog.js';
import {defaultAppHome,parseAppHome} from '../shared/app-home.js';
import {randomUUID} from 'node:crypto';
import {defaultUiControls,parseUiCities,parseUiControls} from '../shared/app-ui-controls.js';
import defaults from '../shared/presentation-defaults.json' with {type:'json'};
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const clean=(value,max)=>{
 if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[<>\u0000-\u0009\u000b-\u001f\u202a-\u202e]/u.test(value))throw fail('ADMIN_INVALID_INPUT');
 return value.trim();
};
export async function presentation(db){
 const {rows}=await db.query('SELECT slot,revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation ORDER BY slot');
 const row=rows.find(r=>r.slot===controlsSlot);
 return {items:rows.filter(r=>Object.hasOwn(defaults,r.slot)),...(row?{uiControls:decodeControls(row,true)}:{}),...(rows.some(r=>r.slot===homeSlot)?{appHome:decodeAppHome(rows,true)}:{}),...(rows.some(r=>sportsSlots.includes(r.slot))?{sportsCatalog:decodeSportsCatalog(rows,true)}:{}),...(rows.some(r=>r.slot===limitsSlot)?{appLimits:decodeLimits(rows.find(r=>r.slot===limitsSlot),true)}:{})};
}
export function presentationEdit(input){
 const {slot,revision,reset=false}=input??{};
 if(typeof slot!=='string'||!Object.hasOwn(defaults,slot)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||typeof reset!=='boolean'||input.confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
 if(reset)return {slot,revision,title:null,body:null,tag:null,photoId:null};
 const banner=slot.startsWith('banner.'),tour=slot.startsWith('tour.');
 const title=clean(input.title,banner?56:72),body=clean(input.body,banner?100:480);
 if(banner&&(title.split('\n').length>(slot.startsWith('banner.home')?3:2)||title.split('\n').some(x=>!x.trim()||x.length>16)))throw fail('ADMIN_INVALID_INPUT');
 const tag=tour?clean(input.tag,32):null,photoId=input.photoId??null;
 if(photoId!==null&&(!(banner||tour)||typeof photoId!=='string'||!/^[a-f0-9]{64}$/.test(photoId)))throw fail('ADMIN_INVALID_INPUT');
 return {slot,revision,title,body,tag,photoId};
}
export async function publishPresentation(db,edit){
 const {slot,revision,title,body,tag,photoId}=edit;
 if(photoId&&!(await db.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1 AND partner_owner_user_id IS NULL AND partner_subject_type IS NULL AND partner_subject_id IS NULL',[photoId])).rowCount)throw fail('ADMIN_INVALID_INPUT');
 const args=[slot,title,body,tag,photoId];
 const result=revision===0?
  await db.query('INSERT INTO sb78.presentation(slot,title,body,tag,photo_id,revision) VALUES($1,$2,$3,$4,$5,1) ON CONFLICT DO NOTHING',args):
  await db.query('UPDATE sb78.presentation SET title=$2,body=$3,tag=$4,photo_id=$5,revision=revision+1 WHERE slot=$1 AND revision=$6',[...args,revision]);
 if(result.rowCount!==1)throw fail('ADMIN_PRESENTATION_CONFLICT',409);
 return {...edit,revision:revision+1};
}

const controlsSlot='guide.appControlsV1',controlsTitle='SB78_UI_CONTROLS_V1';
function decodeControls(row,publicRead=false){
 if(!row)return defaultUiControls;
 try{
  if(row.title!==controlsTitle||row.tag!==null||row.photoId!==null)throw Error('invalid');
  return parseUiControls({revision:row.revision,cities:JSON.parse(row.body)});
 }catch{if(publicRead)return defaultUiControls;throw fail('ADMIN_UI_CONTROLS_CORRUPT',409);}
}
export function createRussianUiControlsAdmin({pool,requireAdmin}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 const query='SELECT revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation WHERE slot=$1';
 return Object.freeze({
  async get(token){await auth(token);return decodeControls((await pool.query(query,[controlsSlot])).rows[0]);},
  async save(token,input){
   const email=await auth(token);let cities,reason;
   try{
    if(!input||Object.keys(input).sort().join(',')!=='cities,confirmed,reason,revision'||input.confirmed!==true||!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=2147483647)throw Error('invalid');
    cities=parseUiCities(input.cities);reason=clean(input.reason,300);if(reason.length<5)throw Error('invalid');
   }catch{throw fail('ADMIN_INVALID_INPUT');}
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);
    const before=decodeControls((await db.query(query+' FOR UPDATE',[controlsSlot])).rows[0]);
    if(before.revision!==input.revision)throw fail('ADMIN_PRESENTATION_CONFLICT',409);
    const saved=await publishPresentation(db,{slot:controlsSlot,revision:input.revision,title:controlsTitle,body:JSON.stringify(cities),tag:null,photoId:null});
    const after={revision:saved.revision,cities};
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'app_ui_controls.publish','presentation',controlsSlot,JSON.stringify(before),JSON.stringify({...after,reason})]);
    await db.query('COMMIT');return after;
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}

const homeSlot='guide.appHomeV1',homeTitle='SB78_APP_HOME_V1',noticeSlots={spb:'guide.appNoticeSpbV1',khb:'guide.appNoticeKhbV1'};
function decodeAppHome(rows,publicRead=false){
 const layoutRow=rows.find(r=>r.slot===homeSlot),noticeRows=Object.fromEntries(Object.entries(noticeSlots).map(([city,slot])=>[city,rows.find(r=>r.slot===slot)]));
 if(!layoutRow&&!Object.values(noticeRows).some(Boolean))return defaultAppHome;
 try{
  if(!layoutRow||layoutRow.title!==homeTitle||layoutRow.tag!==null||layoutRow.photoId!==null)throw Error('invalid');
  const notices={};
  for(const [city,row] of Object.entries(noticeRows)){
   if(!row||row.revision!==layoutRow.revision||row.photoId!==null)throw Error('invalid');
   if(row.title===null&&row.body===null&&row.tag===null){notices[city]=null;continue;}
   const m=/^([iw]):(\d{13}):(\d{13})$/.exec(row.tag??'');
   if(!m)throw Error('invalid');
   notices[city]={title:row.title,body:row.body,kind:m[1]==='i'?'info':'important',startsAt:Number(m[2]),endsAt:Number(m[3])};
  }
  return parseAppHome({revision:layoutRow.revision,layout:JSON.parse(layoutRow.body),notices});
 }catch{if(publicRead)return defaultAppHome;throw fail('ADMIN_APP_HOME_CORRUPT',409);}
}
export function createRussianAppHomeAdmin({pool,requireAdmin}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 const slots=[homeSlot,...Object.values(noticeSlots)],query='SELECT slot,revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation WHERE slot=ANY($1::varchar[]) ORDER BY slot';
 return Object.freeze({
  async get(token){await auth(token);return decodeAppHome((await pool.query(query,[slots])).rows);},
  async save(token,input){
   const email=await auth(token);let value,reason;
   try{
    if(!input||Object.keys(input).sort().join(',')!=='confirmed,layout,notices,reason,revision'||input.confirmed!==true||input.revision>=2147483647)throw Error('invalid');
    value=parseAppHome({revision:input.revision,layout:input.layout,notices:input.notices});reason=clean(input.reason,300);if(reason.length<5)throw Error('invalid');
   }catch{throw fail('ADMIN_INVALID_INPUT');}
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);
    const before=decodeAppHome((await db.query(query+' FOR UPDATE',[slots])).rows);
    if(before.revision!==value.revision)throw fail('ADMIN_PRESENTATION_CONFLICT',409);
    await publishPresentation(db,{slot:homeSlot,revision:value.revision,title:homeTitle,body:JSON.stringify(value.layout),tag:null,photoId:null});
    for(const [city,slot] of Object.entries(noticeSlots)){
     const n=value.notices[city];
     await publishPresentation(db,{slot,revision:value.revision,title:n?.title??null,body:n?.body??null,tag:n?(n.kind==='info'?'i':'w')+':'+n.startsAt+':'+n.endsAt:null,photoId:null});
    }
    const after={...value,revision:value.revision+1};
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'app_home.publish','presentation',homeSlot,JSON.stringify(before),JSON.stringify({...after,reason})]);
    await db.query('COMMIT');return after;
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}

const sportsSlots=Array.from({length:8},(_,i)=>'guide.appSportsV1Part'+i),sportsTitle='SB78_APP_SPORTS_V1';
function decodeSportsCatalog(rows,publicRead=false){
 const parts=sportsSlots.map(slot=>rows.find(r=>r.slot===slot));
 if(!parts.some(Boolean))return defaultSportsCatalog;
 try{
  if(parts.some(r=>!r||r.revision!==parts[0].revision||r.title!==sportsTitle||r.tag!==null||r.photoId!==null))throw Error('invalid');
  const raw=parts.flatMap(r=>{const group=JSON.parse(r.body);if(!Array.isArray(group))throw Error('invalid');return group;});
  const entries=raw.map(e=>{if(!Array.isArray(e)||e.length!==2||![0,1].includes(e[1]))throw Error('invalid');return {name:e[0],active:e[1]===1};});
  return parseSportsCatalog({revision:parts[0].revision,entries});
 }catch{if(publicRead)return defaultSportsCatalog;throw fail('ADMIN_SPORTS_CATALOG_CORRUPT',409);}
}
const sportsQuery='SELECT slot,revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation WHERE slot=ANY($1::varchar[]) ORDER BY slot';
export async function readSportsCatalog(db){return decodeSportsCatalog((await db.query(sportsQuery,[sportsSlots])).rows,true);}
export function createRussianSportsCatalogAdmin({pool,requireAdmin}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async get(token){await auth(token);return decodeSportsCatalog((await pool.query(sportsQuery,[sportsSlots])).rows);},
  async save(token,input){
   const email=await auth(token);let value,reason;
   try{
    if(!input||Object.keys(input).sort().join(',')!=='confirmed,entries,reason,revision'||input.confirmed!==true||input.revision>=2147483647)throw Error('invalid');
    value=parseSportsCatalog({revision:input.revision,entries:input.entries});reason=clean(input.reason,300);if(reason.length<5)throw Error('invalid');
   }catch{throw fail('ADMIN_INVALID_INPUT');}
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);
    const before=decodeSportsCatalog((await db.query(sportsQuery+' FOR UPDATE',[sportsSlots])).rows);
    if(before.revision!==value.revision)throw fail('ADMIN_PRESENTATION_CONFLICT',409);
    if(before.entries.some(e=>!value.entries.some(n=>n.name===e.name)))throw fail('ADMIN_SPORTS_CATALOG_IMMUTABLE',409);
    const groups=packSportsEntries(value.entries);
    for(let i=0;i<sportsSlots.length;i++)await publishPresentation(db,{slot:sportsSlots[i],revision:value.revision,title:sportsTitle,body:groups[i],tag:null,photoId:null});
    const after={...value,revision:value.revision+1};
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'app_sports.publish','presentation',sportsSlots[0],JSON.stringify(before),JSON.stringify({...after,reason})]);
    await db.query('COMMIT');return after;
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}

const limitsSlot='guide.appLimitsV1',limitsTitle='SB78_APP_LIMITS_V1';
function decodeLimits(row,publicRead=false){
 if(!row)return defaultAppLimits;
 try{
  if(row.title!==limitsTitle||row.tag!==null||row.photoId!==null)throw Error('invalid');
  return parseAppLimits({revision:row.revision,limits:JSON.parse(row.body)});
 }catch{if(publicRead)return defaultAppLimits;throw fail('ADMIN_APP_LIMITS_CORRUPT',409);}
}
const limitsQuery='SELECT slot,revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation WHERE slot=$1';
export async function readAppLimits(db){return decodeLimits((await db.query(limitsQuery,[limitsSlot])).rows[0],true).limits;}
export function createRussianAppLimitsAdmin({pool,requireAdmin}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async get(token){await auth(token);return decodeLimits((await pool.query(limitsQuery,[limitsSlot])).rows[0]);},
  async save(token,input){
   const email=await auth(token);let value,reason;
   try{
    if(!input||Object.keys(input).sort().join(',')!=='confirmed,limits,reason,revision'||input.confirmed!==true||input.revision>=2147483647)throw Error('invalid');
    value=parseAppLimits({revision:input.revision,limits:input.limits});reason=clean(input.reason,300);if(reason.length<5)throw Error('invalid');
   }catch{throw fail('ADMIN_INVALID_INPUT');}
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);
    const before=decodeLimits((await db.query(limitsQuery+' FOR UPDATE',[limitsSlot])).rows[0]);
    if(before.revision!==value.revision)throw fail('ADMIN_PRESENTATION_CONFLICT',409);
    await publishPresentation(db,{slot:limitsSlot,revision:value.revision,title:limitsTitle,body:JSON.stringify(value.limits),tag:null,photoId:null});
    const after={...value,revision:value.revision+1};
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'app_limits.publish','presentation',limitsSlot,JSON.stringify(before),JSON.stringify({...after,reason})]);
    await db.query('COMMIT');return after;
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}
