import {verifiedRussianTrainer} from './russian-trainers.js';
import {PUBLIC_DISSEMINATION_VERSION} from './public-consent.js';
import {COMMERCIAL_LAUNCH_AT} from './business-billing.js';
import {isTrainerLevel} from '../shared/trainer-levels.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function cursorValue(cursor,level){
 if(cursor==null)return null;
 try{
  if(typeof cursor!=='string'||cursor.length>512||!/^[A-Za-z0-9_-]+$/.test(cursor))throw Error();
  const raw=Buffer.from(cursor,'base64url');
  if(raw.toString('base64url')!==cursor)throw Error();
  const value=JSON.parse(raw.toString('utf8'));
  if(!Array.isArray(value)||value.length!==3||value[0]!==level||typeof value[1]!=='boolean'||!validId(value[2]))throw Error();
  return value;
 }catch{throw fail('SOCIAL_INVALID_CURSOR');}
}
function project(row){
 const trainer=verifiedRussianTrainer(row.raw_profile||{});
 if(!trainer)return null;
 const groups=row.consent_groups;
 if(!Array.isArray(groups)||!groups.includes('trainer'))return null;
 const result={id:row.id,publicConsentVersion:PUBLIC_DISSEMINATION_VERSION,personalTrainer:{...trainer,isPromoted:row.promoted===true}};
 if(groups.includes('identity')){
  result.name=row.display_name||'Спортсмен';
  const avatar=row.raw_profile?.avatarAssetId;
  if(typeof avatar==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(avatar))result.avatarAssetId=avatar;
 }
 if(groups.includes('location'))result.locationName=row.location_name||'';
 return result;
}
/** Authenticated stage catalogue only. Commercial rules are read from trusted
 * PostgreSQL settings, never request input. No payment or grant endpoint here. */
export function createRussianTrainerCatalog({pool,now=Date.now}={}){
 if(!pool)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async list(uid,input={}){
   if(!input||typeof input!=='object'||Array.isArray(input))throw fail('SOCIAL_INVALID_INPUT');
   const {trainerLevel='all',limit=24,cursor=null}=input;
   if((trainerLevel!=='all'&&!isTrainerLevel(trainerLevel))||!Number.isInteger(limit)||limit<1||limit>50)throw fail('SOCIAL_INVALID_INPUT');
   const after=cursorValue(cursor,trainerLevel);
   const actor=await pool.query("SELECT id FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);
   if(actor.rowCount!==1)throw fail('SOCIAL_ACCESS_DENIED',403);
   const at=new Date(now());
   if(!Number.isFinite(at.getTime()))throw fail('SOCIAL_NOT_CONFIGURED',503);
   const result=await pool.query(
    "SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main'");
   if(result.rowCount!==1)throw fail('SOCIAL_NOT_CONFIGURED',503);
   const commercial=result.rows[0].commercial_enabled===true&&at.getTime()>=Date.parse(COMMERCIAL_LAUNCH_AT);
   // Eligibility is evaluated before pagination. Promotion is secondary to
   // verification, consent and commercial eligibility, never an override.
   const {rows}=await pool.query(
    "WITH eligible AS ("+
    " SELECT u.id,u.display_name,u.location_name,u.raw_profile,c.groups AS consent_groups,"+
    " COALESCE(e.promoted_until>$1::timestamptz,false) AS promoted"+
    " FROM sb78.users u JOIN sb78.public_dissemination_consents c ON c.user_id=u.id"+
    " LEFT JOIN sb78.trainer_listing_entitlements e ON e.trainer_user_id=u.id"+
    " WHERE u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb"+
    " AND u.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb"+
    " AND u.raw_profile#>'{personalTrainer,enabled}'='true'::jsonb"+
    " AND u.raw_profile#>>'{personalTrainer,status}'='verified'"+
    " AND u.raw_profile#>>'{personalTrainer,trainerLevel}' IN ('start','pro')"+
    " AND ($2='all' OR u.raw_profile#>>'{personalTrainer,trainerLevel}'=$2)"+
    " AND c.active AND c.version=$3 AND c.groups ? 'trainer'"+
    " AND NOT COALESCE(e.admin_paused,false)"+
    " AND (NOT $4::boolean OR COALESCE(GREATEST(e.paid_until,e.complimentary_until,e.founding_coach_until)>$1::timestamptz,false))"+
    ") SELECT * FROM eligible WHERE ($5::boolean IS NULL OR promoted<$5::boolean OR (promoted=$5::boolean AND id>$6::varchar))"+
    " ORDER BY promoted DESC,id ASC LIMIT $7",
    [at,trainerLevel,PUBLIC_DISSEMINATION_VERSION,commercial,after?.[1]??null,after?.[2]??null,limit+1]);
   const page=rows.slice(0,limit),last=page.at(-1);
   return {trainers:page.map(project).filter(Boolean),nextCursor:rows.length>limit&&last?Buffer.from(JSON.stringify([trainerLevel,last.promoted,last.id])).toString('base64url'):null};
  }
 });
}
