import defaults from '../shared/presentation-defaults.json' with {type:'json'};
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const clean=(value,max)=>{
 if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[<>\u0000-\u0009\u000b-\u001f\u202a-\u202e]/u.test(value))throw fail('ADMIN_INVALID_INPUT');
 return value.trim();
};
export async function presentation(db){
 const {rows}=await db.query('SELECT slot,revision,title,body,tag,photo_id AS "photoId" FROM sb78.presentation ORDER BY slot');
 return {items:rows.filter(r=>Object.hasOwn(defaults,r.slot))};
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
