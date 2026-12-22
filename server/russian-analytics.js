import {analyticsDayKey,shiftAnalyticsDay,analyticsSessionId,percent} from './analytics.js';
import {isBetaActive} from '../shared/access-policy.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const sessionOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(v);
const excluded=(u,email)=>u.raw_profile?.isDemo===true||u.raw_profile?.analyticsExcluded===true||!!email&&u.email_normalized?.toLowerCase()===email.toLowerCase();
const tx=async(pool,fn,readOnly=false)=>{const db=await pool.connect();try{await db.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const midnight=day=>new Date(day+'T00:00:00+03:00');
const n=v=>Number(v);
const iso=v=>v?new Date(v).toISOString():null;
const eligible="u.status IN ('active','suspended') AND u.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb AND u.raw_profile->'analyticsExcluded' IS DISTINCT FROM 'true'::jsonb AND lower(COALESCE(u.email_normalized,''))<>$1";
export function createRussianAnalytics({pool,adminEmail,now=Date.now}={}){
 if(!pool||typeof adminEmail!=='string'||!adminEmail.includes('@'))throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({async pulse(uid,input={}){
  const {sessionId,seq,activeSeconds}=input||{};
  if(!uidOk(uid)||!sessionOk(sessionId)||!Number.isSafeInteger(seq)||seq<0||seq>1000000||!Number.isInteger(activeSeconds)||activeSeconds<0||activeSeconds>90||Object.keys(input||{}).some(k=>!['sessionId','seq','activeSeconds'].includes(k)))throw fail('SOCIAL_INVALID_INPUT');
  const at=now(),day=analyticsDayKey(at),key=analyticsSessionId(day,uid,sessionId);
  return tx(pool,async db=>{
   const {rows:[u]}=await db.query('SELECT status,raw_profile,email_normalized FROM sb78.users WHERE id=$1 FOR UPDATE',[uid]);
   if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   if(excluded(u,adminEmail))return {ok:true,excluded:true,creditedSeconds:0};
   const {rows:[old]}=await db.query('SELECT * FROM sb78.analytics_daily WHERE user_id=$1 AND day=$2 FOR UPDATE',[uid,day]);
   const states=old?.session_states||{},previous=states[key];
   if(previous&&previous.seq>=seq)return {ok:true,day,creditedSeconds:0};
   if(!previous&&Object.keys(states).length>=100)throw fail('SOCIAL_ANALYTICS_RATE_LIMIT',429);
   // No initial time credit, no double credit across tabs, no tolerance
   // accumulating via rapid calls. At most 90 seconds per heartbeat.
   const elapsed=previous?Math.max(0,Math.floor((at-previous.at)/1000)):0;
   const global=old?Math.max(0,Math.floor((at-new Date(old.last_seen_at).getTime())/1000)):0;
   const credit=Math.min(activeSeconds,elapsed,global,86400-(old?.active_seconds??0));
   const next={...states,[key]:{seq,at}};
   await db.query('INSERT INTO sb78.analytics_daily(user_id,day,active_seconds,sessions,session_states,first_seen_at,last_seen_at) VALUES($1,$2,$3,1,$4::jsonb,$5,$5) ON CONFLICT(user_id,day) DO UPDATE SET active_seconds=sb78.analytics_daily.active_seconds+EXCLUDED.active_seconds,sessions=sb78.analytics_daily.sessions+$6,session_states=EXCLUDED.session_states,last_seen_at=GREATEST(sb78.analytics_daily.last_seen_at,EXCLUDED.last_seen_at)',[uid,day,credit,JSON.stringify(next),new Date(at),previous?0:1]);
   return {ok:true,day,creditedSeconds:credit};
  });
 }});
}
export function createRussianAnalyticsAdmin({pool,requireAdmin,adminEmail,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function'||typeof adminEmail!=='string'||!adminEmail.includes('@'))throw fail('ADMIN_CONFIG_REQUIRED',503);
 return Object.freeze({async dashboard(token){
  const s=await requireAdmin(token);if(s?.authorized!==true)throw fail('ADMIN_ACCESS_DENIED',403);
  const at=now(),today=analyticsDayKey(at),first=shiftAnalyticsDay(today,-6),prev=shiftAnalyticsDay(today,-13),cohort=shiftAnalyticsDay(today,-7),yesterday=shiftAnalyticsDay(today,-1),email=adminEmail.toLowerCase();
  return tx(pool,async db=>{
   const {rows:[u]}=await db.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb)::int AS active,count(*) FILTER(WHERE u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND u.premium_until>$2)::int AS entitlement FROM sb78.users u WHERE "+eligible,[email,new Date(at)]);
   const {rows:regs}=await db.query("SELECT (u.created_at AT TIME ZONE 'Europe/Moscow')::date::text AS day,count(*)::int AS count FROM sb78.users u WHERE "+eligible+" AND u.created_at >= $2 AND u.created_at <= $3 GROUP BY 1",[email,midnight(prev),new Date(at)]);
   const {rows:activity}=await db.query("SELECT a.day::text,count(*)::int AS dau,sum(a.active_seconds)::bigint AS seconds,sum(a.sessions)::bigint AS sessions FROM sb78.analytics_daily a JOIN sb78.users u ON u.id=a.user_id WHERE "+eligible+" AND a.day BETWEEN $2::date AND $3::date GROUP BY a.day",[email,prev,today]);
   const {rows:[coverage]}=await db.query("SELECT min(a.first_seen_at) AS started,count(DISTINCT a.day)::int AS coverage FROM sb78.analytics_daily a JOIN sb78.users u ON u.id=a.user_id WHERE "+eligible,[email]);
   const {rows:[w]}=await db.query("SELECT count(DISTINCT a.user_id)::int AS wau FROM sb78.analytics_daily a JOIN sb78.users u ON u.id=a.user_id WHERE "+eligible+" AND a.day BETWEEN $2::date AND $3::date",[email,first,today]);
   const {rows:[ret]}=await db.query("SELECT count(*)::int AS cohort,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM sb78.analytics_daily a WHERE a.user_id=u.id AND a.day=$4::date))::int AS returned FROM sb78.users u WHERE "+eligible+" AND u.created_at >= $2 AND u.created_at < $3",[email,midnight(cohort),midnight(shiftAnalyticsDay(cohort,1)),today]);
   const regMap=new Map(regs.map(r=>[r.day,r.count])),actMap=new Map(activity.map(r=>[r.day,r]));
   // A missing telemetry day is unknown, not zero. Coverage cannot prove all
   // clients were instrumented; these are observed users only.
   const daily=Array.from({length:7},(_,i)=>{const day=shiftAnalyticsDay(first,i),a=actMap.get(day);return {day,registrations:regMap.get(day)||0,dau:a?.dau??null,activeSeconds:a?n(a.seconds):null,sessions:a?n(a.sessions):null};});
   const registrations7d=daily.reduce((sum,d)=>sum+d.registrations,0),registrationsPrev7d=regs.filter(r=>r.day<first).reduce((sum,d)=>sum+d.count,0);
   const observed=daily.filter(d=>d.dau!==null),userDays=observed.reduce((sum,d)=>sum+d.dau,0),seconds=observed.reduce((sum,d)=>sum+d.activeSeconds,0),sessions=observed.reduce((sum,d)=>sum+d.sessions,0);
   const dau=actMap.get(today)?.dau??null,dauYesterday=actMap.get(yesterday)?.dau??null;
   const {rows:[events]}=await db.query("WITH eligible AS (SELECT u.id FROM sb78.users u WHERE "+eligible+") SELECT (SELECT count(*)::int FROM sb78.trainings t JOIN eligible e ON e.id=t.owner_user_id WHERE t.created_at BETWEEN $2 AND $3) AS trainings,(SELECT count(*)::int FROM sb78.trainings t JOIN eligible e ON e.id=t.owner_user_id WHERE t.status='completed' AND t.updated_at BETWEEN $2 AND $3) AS completed,(SELECT count(*)::int FROM sb78.feed_posts p JOIN eligible e ON e.id=p.author_user_id WHERE p.created_at BETWEEN $2 AND $3) AS posts,(SELECT count(*)::int FROM sb78.chat_messages m JOIN eligible e ON e.id=m.sender_user_id WHERE m.created_at BETWEEN $2 AND $3) AS messages,(SELECT count(*)::int FROM sb78.match_history h JOIN eligible e ON e.id=h.user_id JOIN eligible other ON other.id=h.target_user_id WHERE h.user_id COLLATE \"C\"<h.target_user_id COLLATE \"C\" AND h.matched_at BETWEEN $2 AND $3) AS matches,(SELECT count(*)::int FROM sb78.personal_runs r JOIN eligible e ON e.id=r.user_id WHERE r.ended_at BETWEEN $4 AND $5) AS runs",[email,midnight(first),new Date(at),midnight(first).getTime(),at]);
   // Growth is derived from actual registrations, membership and immutable
   // training credits, not client-reported or profile-cached counters.
   const {rows:[g]}=await db.query(`WITH eligible AS (SELECT u.id,u.created_at FROM sb78.users u WHERE ${eligible}),
     credit_counts AS (SELECT c.user_id,count(*)::int AS n FROM sb78.training_credits c JOIN eligible e ON e.id=c.user_id WHERE c.credited_at BETWEEN $2 AND $3 GROUP BY c.user_id),
     due AS (SELECT t.status FROM sb78.trainings t WHERE t.starts_at BETWEEN $2 AND $4 AND ((t.organizer_type='user' AND EXISTS(SELECT 1 FROM eligible e WHERE e.id=t.owner_user_id)) OR (t.organizer_type='official' AND (t.source_payload->>'officialStatus'='published' OR t.source_payload->>'officialPublishedAt' IS NOT NULL))))
     SELECT (SELECT count(*)::int FROM eligible e WHERE e.created_at BETWEEN $2 AND $3 AND EXISTS(SELECT 1 FROM sb78.training_members m JOIN sb78.trainings t ON t.id=m.training_id AND t.status<>'cancelled' AND (t.organizer_type<>'official' OR t.source_payload->>'officialStatus' IN ('published','completed')) WHERE m.user_id=e.id AND m.status='joined' AND m.joined_at BETWEEN e.created_at AND $3)) AS new_booked,
       (SELECT count(*)::int FROM eligible e WHERE e.created_at BETWEEN $2 AND $3 AND EXISTS(SELECT 1 FROM sb78.training_credits c WHERE c.user_id=e.id AND c.credited_at BETWEEN e.created_at AND $3)) AS new_credited,
       (SELECT count(*)::int FROM credit_counts) AS attended,
       (SELECT count(*)::int FROM credit_counts WHERE n>=2) AS repeated,
       (SELECT count(*)::int FROM due) AS due,
       (SELECT count(*)::int FROM due WHERE status='completed') AS held,
       (SELECT count(*)::int FROM sb78.trainings t WHERE t.organizer_type='official' AND t.status='active' AND t.source_payload->>'officialStatus'='published' AND t.starts_at>$3 AND t.starts_at<=$5) AS official_upcoming,
       (SELECT count(*)::int FROM sb78.trainings t WHERE t.organizer_type='official' AND t.status='active' AND t.source_payload->>'officialStatus'='draft' AND t.starts_at>$3) AS official_drafts`,[email,midnight(first),new Date(at),new Date(at-2*3600000),new Date(at+7*86400000)]);
   const growth={newBooked7d:g.new_booked,newCredited7d:g.new_credited,attended7d:g.attended,repeated7d:g.repeated,due7d:g.due,held7d:g.held,officialUpcoming7d:g.official_upcoming,officialDrafts:g.official_drafts};
   const {rows:[f]}=await db.query("SELECT COALESCE(sum(amount_rub) FILTER(WHERE event_type IN ('premium_test_payment','business_test_subscription','business_test_promotion')),0) AS test_volume,count(*) FILTER(WHERE event_type IN ('premium_test_manual_review','business_test_manual_review'))::int AS manual_review FROM sb78.billing_ledger WHERE created_at BETWEEN $1 AND $2 AND currency='RUB'",[midnight(first),new Date(at)]);
   return {generatedAt:new Date(at).toISOString(),timezone:'Europe/Moscow',trackingStartedAt:iso(coverage.started),coverageDays7d:observed.length,metrics:{accounts:u.total,activeAccounts:u.active,premiumEntitlements:u.entitlement,betaFree:isBetaActive(at),registrations7d,registrationsPrev7d,registrationsChangePct:percent(registrations7d-registrationsPrev7d,registrationsPrev7d),dau,dauYesterday,wau:observed.length?w.wau:null,retentionD7:actMap.has(today)&&coverage.started&&new Date(coverage.started)<=midnight(cohort)?percent(ret.returned,ret.cohort):null,retentionCohort:ret.cohort,avgActiveMinutes7d:userDays?Math.round(seconds/userDays/6)/10:null,avgSessionMinutes7d:sessions?Math.round(seconds/sessions/6)/10:null,trainings7d:events.trainings,completedTrainingsUpdated7d:events.completed,posts7d:events.posts,messages7d:events.messages,matchPairs7d:events.matches,savedRuns7d:events.runs,testVolume7dRub:n(f.test_volume),testManualReview7d:f.manual_review,realRevenue7dRub:null},growth,daily};
  },true);
 }});
}
// Operator-only retention helper; 90-day daily activity window, not scheduled.
export async function pruneRussianAnalytics(pool,at=Date.now()){
 return (await pool.query('DELETE FROM sb78.analytics_daily WHERE day<$1::date',[shiftAnalyticsDay(analyticsDayKey(at),-89)])).rowCount;
}
