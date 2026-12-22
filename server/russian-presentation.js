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
 return {items:rows.filter(r=>Object.hasOwn(defaults,r.slot)),...(row?{uiControls:decodeControls(row,true)}:{})};
}
export function presentationEdit(input){
 const {slot,revision,reset=false}=input??{};
 if(typeof slot!=='string'||!Object.hasOwn(defaults,slot)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||typeof reset!=='boolean'||input.confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
 if(reset)return {slot,revision,title:null,body:null,tag:null,photoId:null};
 const banner=slot.startsWith('banner.'),tour=slot.startsWith('tour.');
 const title=clean(input.title,banner?56:72),body=clean(input.body,banner?100:480);
 if(banner&&(title.split('\n').length>(slot==='banner.home'?3:2)||title.split('\n').some(x=>!x.trim()||x.length>16)))throw fail('ADMIN_INVALID_INPUT');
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
