import {createHmac} from 'node:crypto';
import {businessDayKey,sanitizeBusinessEvent,summarizeBusinessMetrics} from './business-insights.js';
import {russianBusinessConfig,projectRussianBusiness} from './russian-business.js';
import {verifiedRussianTrainer} from './russian-trainers.js';
import {PUBLIC_DISSEMINATION_VERSION} from './public-consent.js';
const DAY=86400000,types=['trainer','venue','massage'];
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true&&u.raw_profile?.isDemo!==true;
const tx=async(pool,fn,readOnly=false)=>{const db=await pool.connect();try{await db.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const union="SELECT 'trainer'::text AS subject_type,u.id AS subject_id,u.display_name AS label,u.id AS owner_user_id,e.paid_until,e.complimentary_until,e.founding_coach_until,e.promoted_until,COALESCE(e.admin_paused,false) AS admin_paused,u.raw_profile,u.status FROM sb78.users u LEFT JOIN sb78.trainer_listing_entitlements e ON e.trainer_user_id=u.id WHERE u.raw_profile#>>'{personalTrainer,status}'='verified' UNION ALL SELECT b.subject_type,b.subject_id,b.label,b.owner_user_id,b.paid_until,b.complimentary_until,NULL::timestamptz,b.promoted_until,b.admin_paused,NULL::jsonb,NULL::varchar FROM sb78.business_listing_accounts b";
async function eventSubject(db,event){
 if(event.subjectType==='trainer'){
  const {rows:[r]}=await db.query("SELECT u.id AS subject_id,u.id AS owner_user_id,'trainer' AS subject_type,u.status,u.raw_profile,e.paid_until,e.complimentary_until,e.founding_coach_until,e.promoted_until,e.admin_paused,c.active AS consent_active,c.version AS consent_version,c.groups AS consent_groups FROM sb78.users u LEFT JOIN sb78.trainer_listing_entitlements e ON e.trainer_user_id=u.id LEFT JOIN sb78.public_dissemination_consents c ON c.user_id=u.id WHERE u.id=$1",[event.subjectId]);
  if(!active(r)||!verifiedRussianTrainer(r.raw_profile)||!r.consent_active||r.consent_version!==PUBLIC_DISSEMINATION_VERSION||!r.consent_groups?.includes('trainer'))return null;
  return {...r,verified:true};
 }
 const {rows:[r]}=await db.query('SELECT * FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2',[event.subjectType,event.subjectId]);return r||null;
}
async function account(db,uid){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1',[uid]);if(!active(u))throw fail('SOCIAL_ACCESS_DENIED',403);
}
async function metrics(db,r,at){
 const first=businessDayKey(at-29*DAY),last=businessDayKey(at);
 const {rows}=await db.query('SELECT day::text,views,clicks,leads FROM sb78.business_metric_days WHERE subject_type=$1 AND subject_id=$2 AND day BETWEEN $3::date AND $4::date',[r.subject_type,r.subject_id,first,last]);
 const by=new Map(rows.map(v=>[v.day,v]));
 const series=Array.from({length:30},(_,i)=>{const day=businessDayKey(at-(29-i)*DAY);return by.get(day)||{day,views:0,clicks:0,leads:0};});
 // Only explicitly non-test RUB placement payments enter real totals. Unclassified records are not verified revenue.
 const {rows:[f]}=await db.query("SELECT COALESCE(sum(amount_rub) FILTER(WHERE event_type IN ('payment','promotion_payment','business_subscription_payment','business_promotion_payment') AND payload->'test'='false'::jsonb),0) AS real,COALESCE(sum(amount_rub) FILTER(WHERE event_type IN ('business_test_subscription','business_test_promotion')),0) AS test, count(*) FILTER(WHERE event_type='business_test_manual_review')::int AS review FROM sb78.billing_ledger WHERE subject_type=$1 AND subject_id=$2 AND currency='RUB' AND created_at >= $3 AND created_at <= $4",[r.subject_type,r.subject_id,new Date(first+'T00:00:00+03:00'),new Date(at)]);
 const summary=summarizeBusinessMetrics(series),{views,clicks,leads}=summary.total30;
 const rate=n=>views?Math.round(n/views*10000)/100:0;
 return {series,metrics:{...summary,clickRate30:rate(clicks),conversion30:rate(leads)},finance:{revenue30Rub:Number(f.real),testVolume30Rub:Number(f.test),testManualReview30:f.review}};
}
async function page(pool,{owner=null,input={},at,admin=false}){
 const {limit=20,cursor=null,subjectType='all',search=''}=input||{};
 if(!Number.isInteger(limit)||limit<1||limit>50||!['all',...types].includes(subjectType)||typeof search!=='string'||search.length>100||cursor!==null&&(!cursor||!types.includes(cursor.subjectType)||!idOk(cursor.subjectId)))throw fail(admin?'ADMIN_INVALID_INPUT':'SOCIAL_INVALID_INPUT');
 const cfg=await russianBusinessConfig(pool);
 const {rows}=await pool.query("WITH subjects AS ("+union+") SELECT * FROM subjects WHERE ($1::varchar IS NULL OR owner_user_id=$1) AND ($2='all' OR subject_type=$2) AND ($3='' OR strpos(lower(COALESCE(label,'')),lower($3))>0 OR strpos(lower(subject_id),lower($3))>0) AND ($4::text IS NULL OR (subject_type,subject_id)>($4::text,$5::varchar)) ORDER BY subject_type,subject_id LIMIT $6",[owner,subjectType,search.trim(),cursor?.subjectType??null,cursor?.subjectId??null,limit+1]);
 const raw=rows.slice(0,limit),last=raw.at(-1),entries=[];
 for(const r of raw){
  // Include previously verified but no-longer-valid trainer in admin CRM; never mark it eligible.
  const verified=r.subject_type==='trainer'&&active(r)&&!!verifiedRussianTrainer(r.raw_profile);
  if(!admin&&r.subject_type==='trainer'&&!verified)continue;
  const item=projectRussianBusiness({...r,verified},cfg.enabled,at);
  const insight=await metrics(pool,r,at);
  const expires=Date.parse(item.activeUntil||''),expiresSoon=Number.isFinite(expires)&&expires>at&&expires<=at+7*DAY;
  entries.push({...item,...insight,expiresSoon});
 }
 return {generatedAt:new Date(at).toISOString(),entries,nextCursor:rows.length>limit&&last?{subjectType:last.subject_type,subjectId:last.subject_id}:null,pageSummary:{listings:entries.length,allowed:entries.filter(e=>e.allowed).length,paused:entries.filter(e=>e.adminPaused).length,expiring7:entries.filter(e=>e.expiresSoon).length,revenue30Rub:entries.reduce((n,e)=>n+e.finance.revenue30Rub,0),testVolume30Rub:entries.reduce((n,e)=>n+e.finance.testVolume30Rub,0)},metricsMeaning:'deduplicated_interactions_not_confirmed_sales'};
}
export function createRussianBusinessCrm({pool,pepper,placeVisible,now=Date.now}={}){
 if(!pool||typeof pepper!=='string'||pepper.length<32)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async record(uid,input={}){
   if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['subjectType','subjectId','eventType','target'].includes(k)))throw fail('SOCIAL_INVALID_INPUT');
   let event;try{event=sanitizeBusinessEvent(input);}catch{throw fail('SOCIAL_INVALID_INPUT');}
   const at=now(),day=businessDayKey(at);
   return tx(pool,async db=>{
    await account(db,uid);
    const s=await eventSubject(db,event);
    if(!s)throw fail('SOCIAL_BUSINESS_UNAVAILABLE',404);
    if(event.subjectType!=='trainer'&&placeVisible&&!await placeVisible(db,event.subjectType,event.subjectId,at))throw fail('SOCIAL_BUSINESS_UNAVAILABLE',409);
    if(s.owner_user_id===uid)return {ok:true,counted:false,selfTraffic:true};
    const cfg=await russianBusinessConfig(db);
    if(!projectRussianBusiness(s,cfg.enabled,at).allowed)throw fail('SOCIAL_BUSINESS_UNAVAILABLE',409);
    const key=createHmac('sha256',pepper).update(JSON.stringify([uid,event.subjectType,event.subjectId,event.eventType,event.target,day])).digest('hex');
    const seen=await db.query('INSERT INTO sb78.business_metric_dedup(id,day) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id',[key,day]);
    if(!seen.rowCount)return {ok:true,counted:false};
    const values=['view','click','lead'].map(t=>event.eventType===t?1:0);
    await db.query('INSERT INTO sb78.business_metric_days(subject_type,subject_id,day,views,clicks,leads) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(subject_type,subject_id,day) DO UPDATE SET views=sb78.business_metric_days.views+EXCLUDED.views,clicks=sb78.business_metric_days.clicks+EXCLUDED.clicks,leads=sb78.business_metric_days.leads+EXCLUDED.leads',[event.subjectType,event.subjectId,day,...values]);
    return {ok:true,counted:true};
   });
  },
  async dashboard(uid,input={}){const at=now();return tx(pool,async db=>{await account(db,uid);return page(db,{owner:uid,input,at});},true);}
 });
}
export function createRussianBusinessCrmAdmin({pool,requireAdmin,now=Date.now}={}){
 return Object.freeze({async list(token,input={}){const session=await requireAdmin(token);if(session?.authorized!==true)throw fail('ADMIN_ACCESS_DENIED',403);const at=now();return tx(pool,db=>page(db,{input,at,admin:true}),true);}});
}
// Maintenance-only, no user/admin HTTP endpoint. Retains aggregate metrics.
export async function pruneRussianBusinessDedup(pool,at=Date.now()){
 return (await pool.query('DELETE FROM sb78.business_metric_dedup WHERE day<$1::date',[businessDayKey(at-40*DAY)])).rowCount;
}
