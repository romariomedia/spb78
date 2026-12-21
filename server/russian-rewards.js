import {presentation,presentationEdit,publishPresentation} from './russian-presentation.js';
import {boxPolicy,boxBudget,unitCost,validBoxPolicy} from './russian-box-policy.js';
import {createTrainingIntegrityAdmin} from './russian-training-integrity.js';
import {insertBoxNotice,scheduleBoxNotices,listBoxNotices,readBoxNotice} from './russian-box-notifications.js';
import {randomUUID,randomBytes} from 'node:crypto';
import {BETA_END,hasPremiumAccess} from '../shared/access-policy.js';
const DAY=86400000,tiers=[7,14,28],categories=['ticket','gear','coupon','premium','certificate'];
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
// New stock is eligible only after a recorded quality review and while claimable.
const baseAvailable="s.consumed_at IS NULL AND s.withdrawn_at IS NULL AND s.quality_verified_at IS NOT NULL AND (s.category='premium' OR s.redeem_until>$2) AND NOT EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id)";
const partnerAllowed="(NOT s.partner_attributed OR EXISTS(SELECT 1 FROM sb78.box_partner_controls pc JOIN sb78.users puser ON puser.id=pc.owner_user_id WHERE pc.owner_user_id=s.partner_owner_user_id AND NOT pc.paused AND puser.status='active' AND puser.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND puser.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb))";
const reviewFresh="(s.category='premium' OR EXISTS(SELECT 1 FROM sb78.box_stock_reviews qr WHERE qr.stock_id=s.id AND qr.reviewed_at<=$2 AND qr.review_until>$2))";
const available=baseAvailable+' AND '+reviewFresh+' AND '+partnerAllowed;
const reviewJoin="LEFT JOIN LATERAL (SELECT revision,benefit_summary,discount_kind,discount_value,evidence_reference,reviewed_at,review_until FROM sb78.box_stock_reviews WHERE stock_id=s.id ORDER BY revision DESC LIMIT 1) qr ON true";
const reviewDays=14;
function reviewInput(category,v){
 if(category==='premium'){if(v!=null)throw fail('ADMIN_INVALID_INPUT');return null;}
 if(!v||typeof v!=='object'||Array.isArray(v))throw fail('ADMIN_INVALID_INPUT');
 const benefitSummary=clean(v.benefitSummary,300),evidenceReference=clean(v.evidenceReference,200),discountKind=v.discountKind??null,discountValue=v.discountValue??null;
 if(benefitSummary.length<10||evidenceReference.length<5||(category==='coupon'?(!['percent','rubles'].includes(discountKind)||!Number.isSafeInteger(discountValue)||discountValue<1||discountValue>(discountKind==='percent'?100:1000000)):discountKind!==null||discountValue!==null))throw fail('ADMIN_INVALID_INPUT');
 return {benefitSummary,evidenceReference,discountKind,discountValue};
}
const sameBenefit=(r,v)=>r.benefit_summary===v.benefitSummary&&r.discount_kind===v.discountKind&&r.discount_value===v.discountValue;
const sameReview=(r,v)=>sameBenefit(r,v)&&r.evidence_reference===v.evidenceReference;
const reviewView=r=>r?.revision?{revision:r.revision,benefitSummary:r.benefit_summary,discountKind:r.discount_kind,discountValue:r.discount_value,evidenceReference:r.evidence_reference,reviewedAt:r.reviewed_at.toISOString(),reviewUntil:r.review_until.toISOString()}:null;
async function writeReview(db,id,revision,v,at,validUntil){
 const until=new Date(Math.min(at.getTime()+reviewDays*DAY,validUntil.getTime()));
 const {rows:[r]}=await db.query('INSERT INTO sb78.box_stock_reviews(stock_id,revision,benefit_summary,discount_kind,discount_value,evidence_reference,reviewed_at,review_until) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[id,revision,v.benefitSummary,v.discountKind,v.discountValue,v.evidenceReference,at,until]);
 return reviewView(r);
}
const controlView=r=>({partnerOwnerId:r.owner_user_id,paused:r.paused,revision:r.revision,reason:r.reason,changedAt:r.changed_at?.toISOString()??null});
const isoDate=v=>{if(typeof v!=='string')return null;const t=Date.parse(v);return Number.isFinite(t)&&new Date(t).toISOString()===v?new Date(t):null;};
const codeFor=prefix=>prefix+'-'+randomBytes(12).toString('hex').toUpperCase();
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
async function user(db,uid,lock=false){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile,premium_until FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
 if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
 return u;
}
// Only the one-time registration grant and settled subscriptions count.
// Neither a client profile flag nor other free days can bridge a gap.
async function boxProgress(db,uid,u,at,testPayments){
 const current=await boxPolicy(db,at);
 const empty={boxGoals:current.goals,boxTrialDays:current.trialDays,boxPaidUntil:null,boxEligibleUntil:null,boxWelcomeUntil:null,totalWorkouts:0};
 if(u.raw_profile?.isDemo===true||at<BETA_END||!u.premium_until||new Date(u.premium_until).getTime()<=at)return empty;
 const {rows:[r]}=await db.query(`
  WITH RECURSIVE welcome AS (
   SELECT min(l.created_at) AS starts, min(l.created_at+plan.trial_days*interval '24 hours') AS ends
   FROM sb78.billing_ledger l JOIN sb78.users u ON u.id=l.owner_user_id AND u.created_at=l.created_at
   CROSS JOIN LATERAL (SELECT trial_days FROM sb78.box_policy WHERE effective_at<=l.created_at ORDER BY effective_at DESC,revision DESC LIMIT 1) plan
   WHERE l.owner_user_id=$1 AND l.event_type='welcome_box_30d' AND l.id LIKE 'welcome-box:v1:%'
     AND l.amount_rub=0 AND l.created_at<=$2
  ), grants AS (
   SELECT 'welcome' AS id,greatest(starts,$3::timestamptz) AS purchased,
          ends-greatest(starts,$3::timestamptz) AS duration,0 AS priority
   FROM welcome WHERE ends>$3
   UNION ALL
   SELECT i.id,greatest($3::timestamptz,processed_at),days*interval '24 hours',1
   FROM sb78.premium_payment_intents i
   WHERE owner_user_id=$1 AND test_mode=$5 AND state='fulfilled' AND processed_at IS NOT NULL AND processed_at<=$2
     AND premium_until IS NOT NULL AND provider_payment_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sb78.billing_ledger l WHERE l.payment_id=i.provider_payment_id
       AND l.owner_user_id=i.owner_user_id AND l.event_type IN ('premium_test_refund_review','premium_refund_review'))
  ), payments AS (
   SELECT row_number() OVER (ORDER BY purchased,priority,id) AS n,purchased,duration FROM grants
  ), paid(n,starts,ends) AS (
   -- A purchase during welcome extends that period. Other gifts are ignored.
   SELECT n,purchased,purchased+duration FROM payments WHERE n=1
   UNION ALL
   SELECT p.n,greatest(p.purchased,a.ends),greatest(p.purchased,a.ends)+p.duration
   FROM paid a JOIN payments p ON p.n=a.n+1
  ), periods AS (
   SELECT unnest(range_agg(tstzrange(starts,ends,'[)'))) AS span FROM paid WHERE ends>starts
  )
  SELECT coalesce((SELECT starts FROM welcome WHERE ends>lower(span) AND starts<=lower(span)),lower(span)) AS period_start,
    least(upper(span),$4::timestamptz) AS expires,
    (SELECT ends FROM welcome WHERE ends>$2) AS welcome_end,
    (SELECT count(DISTINCT c.training_id)::int FROM sb78.training_credits c
     JOIN sb78.trainings t ON t.id=c.training_id
     WHERE c.user_id=$1 AND t.starts_at>=lower(span) AND t.starts_at<=c.credited_at
       AND c.credited_at>=lower(span) AND c.credited_at<=$2) AS total
  FROM periods WHERE span @> $2::timestamptz
 `,[uid,new Date(at),new Date(BETA_END),u.premium_until,testPayments]);
 if(!r)return empty;
 const until=r.expires.toISOString();
 const plan=await boxPolicy(db,r.period_start);
 return {boxGoals:plan.goals,boxTrialDays:plan.trialDays,boxEligibleUntil:until,boxWelcomeUntil:r.welcome_end?.toISOString()??null,
  boxPaidUntil:r.welcome_end?null:until,totalWorkouts:r.total};
}
async function config(db,lock=false){
 const {rows:[r]}=await db.query("SELECT box_enabled FROM sb78.reward_settings WHERE id='main'"+(lock?' FOR UPDATE':''));
 if(!r)throw fail('SOCIAL_NOT_CONFIGURED',503);return r.box_enabled;
}
const reasons=['partner_refused','cannot_contact','terms_mismatch','other'],fulfillmentStatuses=['awaiting','needs_help','received'];
const eventStatus=action=>action==='reported'?'needs_help':action==='received'?'received':'awaiting';
const fulfillmentView=(r)=>{
 if(r.category==='premium')return {status:r.promo_redeemed_at?'received':'awaiting',revision:0,actor:r.promo_redeemed_at?'system':null,reason:null,message:null,updatedAt:new Date(r.promo_redeemed_at??r.claimed_at).toISOString()};
 return {status:eventStatus(r.ful_action),revision:r.ful_revision??0,actor:r.ful_actor??null,reason:r.ful_reason??null,message:r.ful_message??null,updatedAt:new Date(r.ful_created_at??r.claimed_at).toISOString()};
};
const latestJoin="LEFT JOIN LATERAL (SELECT action,actor,reason,message,revision,created_at FROM sb78.box_fulfillment_events WHERE stock_id=c.stock_id ORDER BY revision DESC LIMIT 1) e ON true";
const usageJoin="LEFT JOIN LATERAL (SELECT confirmed,revision,created_at FROM sb78.box_usage_events WHERE stock_id=c.stock_id AND fulfillment_revision=e.revision ORDER BY revision DESC LIMIT 1) u ON true";
const usageColumns="u.confirmed AS usage_confirmed,u.revision AS usage_revision,u.created_at AS usage_created_at";
const usageView=(r)=>({confirmed:r.usage_confirmed??false,revision:r.usage_revision??0,updatedAt:r.usage_created_at?.toISOString()??null});
const eventColumns="e.action AS ful_action,e.actor AS ful_actor,e.reason AS ful_reason,e.message AS ful_message,e.revision AS ful_revision,e.created_at AS ful_created_at";
const eventView=(row,event)=>fulfillmentView({...row,ful_action:event?.action,ful_actor:event?.actor,ful_reason:event?.reason,ful_message:event?.message,ful_revision:event?.revision,ful_created_at:event?.created_at});
const revisionOk=v=>Number.isSafeInteger(v)&&v>=0&&v<2147483647;
async function applyFulfillment(db,{id,uid=null,revision,action,actor,reason=null,message=null,at}){
 // Serialize every owner/admin action without granting UPDATE on immutable claims.
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['box-fulfillment:'+id]);
 const {rows:[row]}=await db.query('SELECT c.user_id,c.claimed_at,s.category FROM sb78.box_claims c JOIN sb78.box_stock s ON s.id=c.stock_id WHERE c.stock_id=$1 AND ($2::varchar IS NULL OR c.user_id=$2)',[id,uid]);
 const notFound=actor==='admin'?'ADMIN_INVALID_INPUT':'SOCIAL_REWARD_NOT_FOUND',conflict=actor==='admin'?'ADMIN_REWARD_CONFLICT':'SOCIAL_BOX_FULFILLMENT_CONFLICT';
 if(!row||row.category==='premium')throw fail(notFound,404);
 const {rows:[last]}=await db.query('SELECT * FROM sb78.box_fulfillment_events WHERE stock_id=$1 ORDER BY revision DESC LIMIT 1',[id]);
 const current=last?.revision??0,status=eventStatus(last?.action);
 // A retry after a lost response must not append another event.
 if(last&&current===revision+1&&last.action===action&&last.actor===actor&&last.reason===reason&&last.message===message)return {id,fulfillment:eventView(row,last),changed:false};
 if(current!==revision)throw fail(conflict,409);
 if(action==='reported'&&status==='needs_help'||action==='received'&&status==='received'||action==='resolved'&&status!=='needs_help')throw fail(conflict,409);
 const {rows:[next]}=await db.query('INSERT INTO sb78.box_fulfillment_events(stock_id,revision,action,actor,reason,message,created_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[id,current+1,action,actor,reason,message,at]);
 await insertBoxNotice(db,{stockId:id,uid:row.user_id,kind:action==='resolved'?'support_answered':action==='received'?'received':'reported',revision:next.revision,at,pushUntil:actor==='admin'?new Date(at.getTime()+DAY):null});
 return {id,fulfillment:eventView(row,next),changed:true};
}
const promoView=r=>({code:r.code,days:r.days,source:r.source,title:r.title,createdAt:r.created_at,usedAt:r.redeemed_at});
const rewardView=r=>({id:r.stock_id,category:r.category,title:r.title,description:r.description,location:r.location,code:r.claim_code,dateEarned:new Date(r.claimed_at).toISOString(),fulfillment:fulfillmentView(r),...(r.benefit_summary?{benefit:{summary:r.benefit_summary,discountKind:r.discount_kind,discountValue:r.discount_value}}:{}),...(r.category!=="premium"?{usage:usageView(r)}:{}),...(r.quality_verified_at?{provider:r.provider,redemptionInstructions:r.redemption_instructions,validUntil:r.redeem_until?new Date(r.redeem_until).toISOString():undefined}:{}),...(r.promo_code?{promoCode:r.promo_code}:{})});
async function inventory(db,uid){
 const {rows}=await db.query('SELECT c.*,s.category,s.title,s.description,s.location,s.claim_code,s.quality_verified_at,s.provider,s.redemption_instructions,s.redeem_until,qr.benefit_summary,qr.discount_kind,qr.discount_value,p.redeemed_at AS promo_redeemed_at,'+eventColumns+','+usageColumns+' FROM sb78.box_claims c JOIN sb78.box_stock s ON s.id=c.stock_id LEFT JOIN sb78.premium_promos p ON p.code=c.promo_code '+latestJoin+' '+usageJoin+' '+reviewJoin+' WHERE c.user_id=$1 ORDER BY c.claimed_at DESC,c.tier',[uid]);
 return {claimedBoxTiers:rows.map(r=>r.tier),rewardItems:rows.map(rewardView)};
}
const analyticsDays=v=>[7,30,90].includes(v);
async function boxAnalytics(db,at,days,owner=null,partner=false){
 // Single-statement snapshot. Claim time selects the cohort; latest status is current.
 const {rows}=await db.query(`SELECT s.category,
  count(*) FILTER(WHERE ${available})::int AS available,
  count(c.stock_id)::int AS issued,
  count(c.stock_id) FILTER(WHERE e.action='received')::int AS received,
  count(c.stock_id) FILTER(WHERE e.action='received' AND u.confirmed)::int AS used,
  count(DISTINCT c.user_id)::int AS recipients,
  count(DISTINCT c.user_id) FILTER(WHERE NOT $4::boolean AND EXISTS(SELECT 1 FROM sb78.training_credits t WHERE t.user_id=c.user_id AND t.credited_at>c.claimed_at AND t.credited_at<=$2))::int AS trained,
  count(c.stock_id) FILTER(WHERE e.action='reported')::int AS needs_help,
  count(c.stock_id) FILTER(WHERE e.action IS DISTINCT FROM 'received' AND e.action IS DISTINCT FROM 'reported')::int AS awaiting,
  count(c.stock_id) FILTER(WHERE e.action IS DISTINCT FROM 'received' AND s.redeem_until<=$2)::int AS expired_pending,
  count(c.stock_id) FILTER(WHERE s.partner_owner_user_id IS NULL)::int AS unlinked_issued,
  count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='partner_refused')::int AS refused,
  count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='cannot_contact')::int AS unreachable,
  count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='terms_mismatch')::int AS mismatch,
  count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='other')::int AS other,
  COALESCE(sum(GREATEST(0,extract(epoch FROM e.created_at-c.claimed_at))) FILTER(WHERE e.action='received'),0)::float8 AS receipt_seconds
 FROM sb78.box_stock s
 LEFT JOIN sb78.box_claims c ON c.stock_id=s.id AND c.claimed_at BETWEEN $1 AND $2
 ${latestJoin} ${usageJoin}
 WHERE s.category<>'premium' AND ($3::varchar IS NULL OR s.partner_owner_user_id=$3)
 GROUP BY GROUPING SETS ((s.category),())`,[new Date(at-days*DAY),new Date(at),owner,partner]);
 const groups=categories.filter(category=>category!=='premium').map(category=>{
  const r=rows.find(x=>x.category===category)||{};
  return {category,available:r.available??0,issued:r.issued??0,received:r.received??0,usageConfirmed:partner?null:r.used??0,needsHelp:r.needs_help??0,awaiting:r.awaiting??0,expiredPending:r.expired_pending??0,unlinkedIssued:r.unlinked_issued??0,receiptSeconds:r.receipt_seconds??0,reasons:{partner_refused:r.refused??0,cannot_contact:r.unreachable??0,terms_mismatch:r.mismatch??0,other:r.other??0}};
 });
 const total=rows.find(x=>x.category===null)||{};
 // Partner use feedback is shown only in aggregate for sufficiently large cohorts.
 // Training-credit behavior is internal admin analytics; no IDs or activity histories are returned.
 return {days,asOf:new Date(at).toISOString(),groups,usageConfirmed:partner&&(total.recipients??0)<10?null:total.used??0,audience:partner?null:{recipients:total.recipients??0,trainedAfterClaim:total.trained??0}};
}
export function createRussianRewards({pool,sportId,now=Date.now,testPayments=false}={}){
 if(!pool||!sportId)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async notifications(uid){await user(pool,uid);return listBoxNotices(pool,uid,now());},
  async readNotification(uid,{notificationId}={}){await user(pool,uid);return readBoxNotice(pool,uid,notificationId,now());},
  async partnerAnalytics(uid,{days=30}={}){
   if(!analyticsDays(days))throw fail('SOCIAL_INVALID_INPUT');
   const u=await user(pool,uid);
   if(u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   // Owner identity comes exclusively from the authenticated session.
   return boxAnalytics(pool,now(),days,uid,true);
  },
  async promos(uid){
   await user(pool,uid);
   const {rows}=await pool.query('SELECT * FROM sb78.premium_promos WHERE owner_user_id=$1 ORDER BY created_at DESC LIMIT 100',[uid]);
   const medals=(await sportId.rewards(uid)).rewards.map(r=>({code:r.code,days:r.days,source:'streak',title:'Награда за цикл медалей',createdAt:r.createdAt,usedAt:r.redeemedAt}));
   return {promos:[...rows.map(promoView),...medals]};
  },
  async redeem(uid,input={}){
   const code=clean(input.code,40).toUpperCase(),at=now();
   if(at<BETA_END)throw fail('SOCIAL_REWARD_NOT_AVAILABLE',409);
   if(/^SB-[A-F0-9]{16}$/.test(code)){
    const r=await sportId.redeem(uid,{code});return {...r,title:'Награда за цикл медалей'};
   }
   if(!/^(BOX|SPB)-[A-F0-9]{24}$/.test(code))throw fail('SOCIAL_INVALID_INPUT');
   return tx(pool,async db=>{
    const u=await user(db,uid,true);
    if(u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
    const {rows:[p]}=await db.query('SELECT * FROM sb78.premium_promos WHERE code=$1 AND owner_user_id=$2 FOR UPDATE',[code,uid]);
    if(!p)throw fail('SOCIAL_REWARD_NOT_FOUND',404);
    if(p.redeemed_at)throw fail('SOCIAL_REWARD_ALREADY_REDEEMED',409);
    const until=new Date(Math.max(at,u.premium_until?new Date(u.premium_until).getTime():0)+p.days*DAY);
    await db.query('UPDATE sb78.premium_promos SET redeemed_at=$2 WHERE code=$1',[code,new Date(at)]);
    await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[uid,until]);
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload) VALUES($1,'premium_promo_redemption',$2,'premium',$2,0,$3,$4::jsonb)",['premium:promo:'+code,uid,new Date(at),JSON.stringify({days:p.days,source:p.source,premiumUntil:until.toISOString()})]);
    if(p.source==='box'){const {rows:[claim]}=await db.query('SELECT stock_id FROM sb78.box_claims WHERE promo_code=$1 AND user_id=$2',[code,uid]);if(claim)await insertBoxNotice(db,{stockId:claim.stock_id,uid,kind:'received',at:new Date(at)});}
    return {code,days:p.days,title:p.title,premiumUntil:until.toISOString()};
   });
  },
  async state(uid){
   const u=await user(pool,uid),at=now(),boxEnabled=await config(pool);
   const enabled=boxEnabled&&at>=BETA_END;
   const budget=enabled?await boxBudget(pool,at):null;
   const {rows}=budget?await pool.query('SELECT DISTINCT s.tier FROM sb78.box_stock s WHERE '+available.replaceAll('$2','$1')+' AND ('+unitCost+') <= $2 ORDER BY s.tier',[new Date(at),budget.remainingKopecks]):{rows:[]};
   return {...await inventory(pool,uid),...await boxProgress(pool,uid,u,at,testPayments),boxAsOf:new Date(at).toISOString(),boxEnabled:enabled,availableBoxTiers:rows.map(r=>r.tier),launchAt:new Date(BETA_END).toISOString(),premium:hasPremiumAccess({premiumUntil:u.premium_until},at)};
  },
  async fulfillment(uid,{id,revision,action,reason=null}={}){
   if(!uuid(id)||!revisionOk(revision)||!['reported','received'].includes(action)||(action==='reported'?!reasons.includes(reason):reason!==null))throw fail('SOCIAL_INVALID_INPUT');
   return tx(pool,async db=>{await user(db,uid,true);return applyFulfillment(db,{id,uid,revision,action,actor:'owner',reason,at:new Date(now())});});
  },
  async usage(uid,{id,fulfillmentRevision,revision,confirmed}={}){
   if(!uuid(id)||!revisionOk(fulfillmentRevision)||fulfillmentRevision===0||!revisionOk(revision)||typeof confirmed!=='boolean')throw fail('SOCIAL_INVALID_INPUT');
   return tx(pool,async db=>{
    const account=await user(db,uid,true);
    if(account.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['box-fulfillment:'+id]);
    const {rows:[row]}=await db.query('SELECT s.category,e.action,e.revision FROM sb78.box_claims c JOIN sb78.box_stock s ON s.id=c.stock_id '+latestJoin+' WHERE c.stock_id=$1 AND c.user_id=$2',[id,uid]);
    if(!row||row.category==='premium')throw fail('SOCIAL_REWARD_NOT_FOUND',404);
    if(row.action!=='received'||row.revision!==fulfillmentRevision)throw fail('SOCIAL_BOX_FULFILLMENT_CONFLICT',409);
    const {rows:[last]}=await db.query('SELECT confirmed,revision,created_at FROM sb78.box_usage_events WHERE stock_id=$1 AND fulfillment_revision=$2 ORDER BY revision DESC LIMIT 1',[id,fulfillmentRevision]);
    const current=last?.revision??0;
    const view=r=>({confirmed:r.confirmed,revision:r.revision,updatedAt:r.created_at.toISOString()});
    if(last&&current===revision+1&&last.confirmed===confirmed)return {id,fulfillmentRevision,usage:view(last),changed:false};
    if(current!==revision||(last?.confirmed??false)===confirmed)throw fail('SOCIAL_BOX_FULFILLMENT_CONFLICT',409);
    const {rows:[next]}=await db.query('INSERT INTO sb78.box_usage_events(stock_id,fulfillment_revision,revision,confirmed,created_at) VALUES($1,$2,$3,$4,$5) RETURNING confirmed,revision,created_at',[id,fulfillmentRevision,current+1,confirmed,new Date(now())]);
    return {id,fulfillmentRevision,usage:view(next),changed:true};
   });
  },
  async open(uid,{tierIndex}={}){
   if(!Number.isInteger(tierIndex)||!tiers[tierIndex])throw fail('SOCIAL_INVALID_INPUT');
   const tier=tiers[tierIndex];
   if(now()<BETA_END)throw fail('SOCIAL_BOX_NOT_AVAILABLE',403);
   return tx(pool,async db=>{
    const u=await user(db,uid,true);
    if(u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
    if(!await config(db,true))throw fail('SOCIAL_BOX_NOT_AVAILABLE',403);
    let at=now();
    const progress=await boxProgress(db,uid,u,at,testPayments);
    if(!progress.boxEligibleUntil)throw fail('SOCIAL_PREMIUM_REQUIRED',403);
    const old=await inventory(db,uid);
    if(old.claimedBoxTiers.includes(tier))throw fail('SOCIAL_BOX_ALREADY_CLAIMED',409);
    const workouts=progress.totalWorkouts;
    if(!Number.isSafeInteger(workouts)||workouts<progress.boxGoals[tierIndex])throw fail('SOCIAL_BOX_PROGRESS_REQUIRED',409);
    // Row locks serialize claims; SKIP LOCKED avoids double allocating a physical reward.
    const budget=await boxBudget(db,at);
    const {rows:[s]}=await db.query('SELECT s.*, '+unitCost+' AS award_cost FROM sb78.box_stock s WHERE s.tier=$1 AND '+available+' AND ('+unitCost+') <= $3 ORDER BY random() LIMIT 1 FOR UPDATE OF s SKIP LOCKED',[tier,new Date(at),budget.remainingKopecks]);
    if(!s)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    // The control row exists before linked stock can be issued. Hold a shared row
    // lock through commit, so a pause and an award cannot pass each other.
    if(s.partner_attributed){
     // Recheck partner standing under row locks; do not wait indefinitely in
     // inverse account lock order when two partners claim each other's stock.
     let control;
     try{({rows:[control]}=await db.query("SELECT pc.paused,u.status,u.raw_profile FROM sb78.box_partner_controls pc JOIN sb78.users u ON u.id=pc.owner_user_id WHERE pc.owner_user_id=$1 FOR SHARE OF pc,u NOWAIT",[s.partner_owner_user_id]));}
     catch(e){if(e.code==='55P03')throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);throw e;}
     if(!control||control.paused||control.status!=='active'||control.raw_profile?.isSuspended===true||control.raw_profile?.isDemo===true)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    }
    // Time and status can change while waiting for locks. Fail closed before consuming stock.
    if(!(await db.query('SELECT s.id FROM sb78.box_stock s WHERE s.id=$1 AND '+available,[s.id,new Date(now())])).rowCount)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    at=now();
    if(at>=Date.parse(progress.boxEligibleUntil))throw fail('SOCIAL_PREMIUM_REQUIRED',403);
    const finalBudget=await boxBudget(db,at);
    if(!Number.isInteger(s.award_cost)||s.award_cost>finalBudget.remainingKopecks)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    await db.query('INSERT INTO sb78.box_reservations(stock_id,policy_revision,kopecks) VALUES($1,$2,$3)',[s.id,finalBudget.revision,s.award_cost]);
    let promo=null;
    if(s.category==='premium'){
     const code=codeFor('BOX');
     const {rows:[p]}=await db.query("INSERT INTO sb78.premium_promos(code,owner_user_id,source,title,days,created_at) VALUES($1,$2,'box',$3,$4,$5) RETURNING *",[code,uid,s.title,s.premium_days,new Date(at)]);
     promo=promoView(p);
    }
    const consumed=await db.query('UPDATE sb78.box_stock SET consumed_at=$2 WHERE id=$1 AND consumed_at IS NULL',[s.id,new Date(at)]);
    if(consumed.rowCount!==1)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    await db.query('INSERT INTO sb78.box_claims(user_id,tier,stock_id,promo_code,claimed_at) VALUES($1,$2,$3,$4,$5)',[uid,tier,s.id,promo?.code??null,new Date(at)]);
    await scheduleBoxNotices(db,{stockId:s.id,uid,category:s.category,validUntil:s.redeem_until,at:new Date(at)});
    const inv=await inventory(db,uid),reward=inv.rewardItems.find(r=>r.id===s.id);
    if(!reward)throw fail('SOCIAL_NOT_CONFIGURED',503);
    return {...inv,reward,promo,alreadyClaimed:false};
   });
  }
 });
}
export function createRussianRewardsAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function audit(db,email,action,id,payload){await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,action,'rewards',id,JSON.stringify(payload)]);}
 const integrity=createTrainingIntegrityAdmin({pool,requireAdmin,now});
 return Object.freeze({
  async presentation(token){await authorize(token);return presentation(pool);},
  async publishPresentation(token,input){
   const email=await authorize(token),edit=presentationEdit(input);
   return tx(pool,async db=>{
    const item=await publishPresentation(db,edit);
    await audit(db,email,'presentation.publish',edit.slot,item);
    return {item};
   });
  },
  listTrainingIntegrity:integrity.list,
  reviewTrainingIntegrity:integrity.review,
  async analytics(token,{days=30,partnerOwnerId=null}={}){
   await authorize(token);
   if(!analyticsDays(days)||partnerOwnerId!==null&&!uidOk(partnerOwnerId))throw fail('ADMIN_INVALID_INPUT');
   return boxAnalytics(pool,now(),days,partnerOwnerId);
  },
  async listPartnerQuality(token,{filter='attention',cursor=null}={}){
   await authorize(token);
   if(!['all','attention','paused'].includes(filter)||cursor!==null&&!uidOk(cursor))throw fail('ADMIN_INVALID_INPUT');
   const at=new Date(now()),since=new Date(at.getTime()-30*DAY);
   // All open complaints/expired unconfirmed gifts, not just recent claims.
   // Counts are operational signals; they do not establish fault or sales.
   const {rows}=await pool.query(`WITH quality AS (
    SELECT p.*,min(s.provider) AS provider,
     count(c.stock_id) FILTER(WHERE c.claimed_at BETWEEN $4 AND $2)::int AS issued30,
     count(c.stock_id) FILTER(WHERE c.claimed_at BETWEEN $4 AND $2 AND e.action='received')::int AS received30,
     count(c.stock_id) FILTER(WHERE e.action='reported')::int AS open_reports,
     count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='partner_refused')::int AS refused,
     count(c.stock_id) FILTER(WHERE e.action='reported' AND e.reason='terms_mismatch')::int AS mismatch,
     count(c.stock_id) FILTER(WHERE e.action IS DISTINCT FROM 'received' AND s.redeem_until<=$2)::int AS expired_pending,
     count(s.id) FILTER(WHERE ${available})::int AS available,
     count(s.id) FILTER(WHERE ${baseAvailable} AND NOT ${partnerAllowed})::int AS held,
     count(s.id) FILTER(WHERE ${baseAvailable} AND NOT ${reviewFresh})::int AS recheck_due
    FROM sb78.box_partner_controls p JOIN sb78.box_stock s ON s.partner_owner_user_id=p.owner_user_id
    LEFT JOIN sb78.box_claims c ON c.stock_id=s.id ${latestJoin}
    WHERE ($1::varchar IS NULL OR p.owner_user_id COLLATE "C">$1 COLLATE "C")
    GROUP BY p.owner_user_id
   ) SELECT * FROM quality WHERE $3='all' OR ($3='paused' AND paused) OR ($3='attention' AND (paused OR held>0 OR open_reports>0 OR expired_pending>0 OR recheck_due>0))
   ORDER BY owner_user_id COLLATE "C" LIMIT 26`,[cursor,at,filter,since]);
   return {items:rows.slice(0,25).map(r=>({...controlView(r),provider:r.provider,issued30:r.issued30,received30:r.received30,openReports:r.open_reports,refused:r.refused,mismatch:r.mismatch,expiredPending:r.expired_pending,available:r.available,held:r.held,recheckDue:r.recheck_due})),nextCursor:rows.length>25?rows[24].owner_user_id:null};
  },
  async setPartnerControl(token,{partnerOwnerId,paused,revision,reason,confirmed=false}={}){
   const email=await authorize(token);reason=clean(reason,300);
   if(!uidOk(partnerOwnerId)||typeof paused!=='boolean'||!revisionOk(revision)||reason.length<5||confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[old]}=await db.query('SELECT * FROM sb78.box_partner_controls WHERE owner_user_id=$1 FOR UPDATE',[partnerOwnerId]);
    if(!old)throw fail('ADMIN_INVALID_INPUT',404);
    if(old.revision===revision+1&&old.paused===paused&&old.reason===reason)return {...controlView(old),changed:false};
    if(old.revision!==revision||old.paused===paused)throw fail('ADMIN_REWARD_CONFLICT',409);
    const {rows:[next]}=await db.query('UPDATE sb78.box_partner_controls SET paused=$2,revision=revision+1,reason=$3,changed_at=$4 WHERE owner_user_id=$1 RETURNING *',[partnerOwnerId,paused,reason,new Date(now())]);
    await audit(db,email,paused?'box.partner.pause':'box.partner.resume',partnerOwnerId,{paused,reason,revision:next.revision});
    return {...controlView(next),changed:true};
   });
  },
  async state(token){
   await authorize(token);
   const {rows}=await pool.query('SELECT s.tier,count(*)::int AS total,count(*) FILTER(WHERE '+available.replaceAll('$2','$1')+')::int AS available FROM sb78.box_stock s GROUP BY s.tier ORDER BY s.tier',[new Date(now())]);
   return {policy:await boxBudget(pool,now()),enabled:await config(pool),launchAt:new Date(BETA_END).toISOString(),stock:tiers.map(tier=>{const r=rows.find(x=>x.tier===tier);return {tier,total:r?.total??0,available:r?.available??0};})};
  },
  async savePolicy(token,input){
   const email=await authorize(token);
   if(!validBoxPolicy(input)||input.confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    await config(db,true);
    const at=now(),previous=await boxPolicy(db,at);
    if(input.revision!==previous.revision)throw fail('ADMIN_REWARD_CONFLICT',409);
    await db.query('INSERT INTO sb78.box_policy(revision,effective_at,trial_days,first_goal,second_goal,third_goal,monthly_kopecks) VALUES($1,$2,$3,$4,$5,$6,$7)',
     [previous.revision+1,new Date(at),input.trialDays,...input.goals,input.monthlyKopecks]);
    const policy=await boxBudget(db,at);
    await audit(db,email,'box.policy','main',{previous,policy});
    return {policy};
   });
  },
  async setEnabled(token,{enabled}={}){const email=await authorize(token);if(typeof enabled!=='boolean')throw fail('ADMIN_INVALID_INPUT');return tx(pool,async db=>{await db.query("UPDATE sb78.reward_settings SET box_enabled=$1 WHERE id='main'",[enabled]);await audit(db,email,'box.settings','main',{enabled});return {enabled};});},
  async listFulfillment(token,{status='needs_help',cursor=null,searchCode=null,partnerOwnerId=null}={}){
   await authorize(token);
   if(partnerOwnerId!==null&&!uidOk(partnerOwnerId)||!['all',...fulfillmentStatuses].includes(status)||cursor!==null&&!uuid(cursor)||searchCode!==null&&!/^CLAIM-[A-F0-9]{24}$/.test(searchCode))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(`WITH awards AS (
    SELECT c.stock_id,c.user_id,c.tier,c.claimed_at,s.category,s.title,s.provider,s.redeem_until,${eventColumns},
    CASE WHEN e.action='reported' THEN 'needs_help' WHEN e.action='received' THEN 'received' ELSE 'awaiting' END AS status
    FROM sb78.box_claims c JOIN sb78.box_stock s ON s.id=c.stock_id ${latestJoin}
    WHERE s.category<>'premium' AND ($1::uuid IS NULL OR c.stock_id>$1) AND ($2::varchar IS NULL OR s.claim_code=$2) AND ($4::varchar IS NULL OR s.partner_owner_user_id=$4)
   ) SELECT * FROM awards WHERE ($3='all' OR status=$3) ORDER BY stock_id LIMIT 26`,[cursor,searchCode,status,partnerOwnerId]);
   return {items:rows.slice(0,25).map(r=>({id:r.stock_id,userId:r.user_id,tier:r.tier,title:r.title,provider:r.provider,validUntil:r.redeem_until?.toISOString()??null,claimedAt:r.claimed_at.toISOString(),fulfillment:fulfillmentView(r)})),nextCursor:rows.length>25?rows[24].stock_id:null};
  },
  async updateFulfillment(token,{id,revision,action,message,confirmed=false}={}){
   const email=await authorize(token);message=clean(message,500);
   if(!uuid(id)||!revisionOk(revision)||!['received','resolved'].includes(action)||message.length<5||(action==='received'&&confirmed!==true))throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const result=await applyFulfillment(db,{id,revision,action,actor:'admin',message,at:new Date(now())});
    if(result.changed)await audit(db,email,'box.fulfillment.'+action,id,{revision:result.fulfillment.revision});
    return result;
   });
  },
  async listStock(token,{tier=null,status='all',cursor=null}={}){
   await authorize(token);
   if(tier!==null&&!tiers.includes(tier)||!['all','available','claimed','withdrawn','unreviewed','expired','partner_hold','recheck_due'].includes(status)||cursor!==null&&!uuid(cursor))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(`WITH inventory AS (
    SELECT s.id,s.tier,s.category,s.title,s.description,s.location,s.premium_days,s.provider,s.redemption_instructions,s.redeem_until,s.created_at,s.replaces_stock_id,s.partner_owner_user_id,s.partner_attributed,qr.revision,qr.benefit_summary,qr.discount_kind,qr.discount_value,qr.evidence_reference,qr.reviewed_at,qr.review_until,
    CASE WHEN s.consumed_at IS NOT NULL OR EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) THEN 'claimed'
    WHEN s.withdrawn_at IS NOT NULL THEN 'withdrawn' WHEN s.quality_verified_at IS NULL THEN 'unreviewed'
    WHEN s.category<>'premium' AND (s.redeem_until IS NULL OR s.redeem_until<=$1) THEN 'expired' WHEN NOT ${partnerAllowed} THEN 'partner_hold' WHEN NOT ${reviewFresh.replaceAll('$2','$1')} THEN 'recheck_due' ELSE 'available' END AS status
    FROM sb78.box_stock s ${reviewJoin} WHERE ($2::int IS NULL OR s.tier=$2) AND ($3::uuid IS NULL OR s.id>$3)
   ) SELECT * FROM inventory WHERE ($4='all' OR status=$4) ORDER BY id LIMIT 26`,[new Date(now()),tier,cursor,status]);
   return {items:rows.slice(0,25).map(r=>({id:r.id,tier:r.tier,category:r.category,title:r.title,description:r.description,location:r.location,premiumDays:r.premium_days,provider:r.provider,redemptionInstructions:r.redemption_instructions,validUntil:r.redeem_until?.toISOString()??null,createdAt:r.created_at.toISOString(),replacesStockId:r.replaces_stock_id,partnerOwnerId:r.partner_owner_user_id,partnerAttributed:r.partner_attributed,status:r.status,review:reviewView(r)})),nextCursor:rows.length>25?rows[24].id:null};
  },
  async reviewStock(token,{id,revision,review,confirmedAvailable,confirmedExistingCustomers,confirmedTerms}={}){
   const email=await authorize(token);
   if(!uuid(id)||!revisionOk(revision)||confirmedAvailable!==true||confirmedExistingCustomers!==true||confirmedTerms!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[s]}=await db.query('SELECT s.*,EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) AS claimed FROM sb78.box_stock s WHERE s.id=$1 FOR UPDATE',[id]);
    if(!s||s.category==='premium'||!s.quality_verified_at)throw fail('ADMIN_INVALID_INPUT',404);
    const v=reviewInput(s.category,review);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.box_stock_reviews WHERE stock_id=$1 ORDER BY revision DESC LIMIT 1',[id]);
    const current=old?.revision??0;
    if(old&&current===revision+1&&sameReview(old,v))return {id,review:reviewView(old),changed:false};
    const at=new Date(now());
    if(current!==revision||s.consumed_at||s.claimed||s.withdrawn_at||!s.redeem_until||s.redeem_until<=at||old&&!sameBenefit(old,v))throw fail('ADMIN_REWARD_CONFLICT',409);
    const next=await writeReview(db,id,current+1,v,at,s.redeem_until);
    await audit(db,email,'box.stock.review',id,{revision:next.revision,reviewUntil:next.reviewUntil,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true,benefitSummary:v.benefitSummary,discountKind:v.discountKind,discountValue:v.discountValue});
    return {id,review:next,changed:true};
   });
  },
  async withdrawStock(token,{id,reason}={}){
   const email=await authorize(token);reason=clean(reason,300);
   if(!uuid(id)||reason.length<3)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[old]}=await db.query('SELECT s.*,EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) AS claimed FROM sb78.box_stock s WHERE s.id=$1 FOR UPDATE',[id]);
    if(!old)throw fail('ADMIN_INVALID_INPUT',404);
    if(old.consumed_at||old.claimed)throw fail('ADMIN_REWARD_CONFLICT',409);
    if(old.withdrawn_at)return {id,changed:false};
    await db.query('UPDATE sb78.box_stock SET withdrawn_at=$2 WHERE id=$1',[id,new Date(now())]);
    await audit(db,email,'box.stock.withdraw',id,{reason});return {id,changed:true};
   });
  },
  async addStock(token,input={}){
   const email=await authorize(token),{id,tier,category,premiumDays,replaceId=null}=input;
   const title=clean(input.title,160),description=clean(input.description,600),location=clean(input.location,160);
   const provider=category==='premium'?'SportBuddy78':clean(input.provider,160);
   const instructions=category==='premium'?'Активируйте именной промокод в разделе «Промокоды и подарочные дни».':clean(input.redemptionInstructions,600);
   const validUntil=category==='premium'?null:isoDate(input.validUntil);
   const partnerOwnerId=input.partnerOwnerId??null;
   if(partnerOwnerId!==null&&(!uidOk(partnerOwnerId)||category==='premium'||input.confirmedPartnerOwner!==true))throw fail('ADMIN_INVALID_INPUT');
   if(!uuid(id)||(replaceId!==null&&(!uuid(replaceId)||replaceId===id))||!tiers.includes(tier)||!categories.includes(category)||!title||!description||!location||!provider||!instructions||(category==='premium'?(!Number.isInteger(premiumDays)||premiumDays<1||premiumDays>365||input.validUntil!=null):premiumDays!=null||!validUntil)||input.confirmedAvailable!==true||input.confirmedExistingCustomers!==true||input.confirmedTerms!==true)throw fail('ADMIN_INVALID_INPUT');
   const initialReview=reviewInput(category,input.review);
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['box-stock:'+id]);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.box_stock WHERE id=$1',[id]);
    if(old){if(old.partner_attributed!==(partnerOwnerId!==null)||old.partner_owner_user_id!==partnerOwnerId||old.replaces_stock_id!==replaceId||!old.quality_verified_at||old.tier!==tier||old.category!==category||old.title!==title||old.description!==description||old.location!==location||old.premium_days!==(premiumDays??null)||old.provider!==provider||old.redemption_instructions!==instructions||(old.redeem_until?.toISOString()??null)!==(validUntil?.toISOString()??null))throw fail('ADMIN_REWARD_CONFLICT',409);if(initialReview){const {rows:[first]}=await db.query('SELECT * FROM sb78.box_stock_reviews WHERE stock_id=$1 AND revision=1',[id]);if(!first||!sameReview(first,initialReview))throw fail('ADMIN_REWARD_CONFLICT',409);}return {id,created:false};}
    // Check expiry only on a new insertion; idempotent retries remain safe.
    const checkedAt=new Date(now());
    if(validUntil&&validUntil.getTime()<=Math.max(checkedAt.getTime(),BETA_END))throw fail('ADMIN_INVALID_INPUT');
    if(partnerOwnerId!==null){
     const {rows:[partner]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1 FOR SHARE',[partnerOwnerId]);
     if(partner?.status!=='active'||partner.raw_profile?.isSuspended===true||partner.raw_profile?.isDemo===true)throw fail('ADMIN_INVALID_INPUT');
     await db.query('INSERT INTO sb78.box_partner_controls(owner_user_id) VALUES($1) ON CONFLICT DO NOTHING',[partnerOwnerId]);
    }
    if(replaceId){
     const {rows:[prior]}=await db.query('SELECT s.*,EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) AS claimed FROM sb78.box_stock s WHERE s.id=$1 FOR UPDATE',[replaceId]);
     if(!prior||prior.consumed_at||prior.claimed||prior.withdrawn_at)throw fail('ADMIN_REWARD_CONFLICT',409);
     if(prior.partner_attributed&&partnerOwnerId===null)throw fail('ADMIN_INVALID_INPUT');
     await db.query('UPDATE sb78.box_stock SET withdrawn_at=$2 WHERE id=$1',[replaceId,checkedAt]);
    }
    await db.query('INSERT INTO sb78.box_stock(id,tier,category,title,description,location,premium_days,claim_code,created_at,quality_verified_at,provider,redemption_instructions,redeem_until,replaces_stock_id,partner_owner_user_id,partner_attributed) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13,$14,$15)',[id,tier,category,title,description,location,premiumDays??null,codeFor('CLAIM'),checkedAt,provider,instructions,validUntil,replaceId,partnerOwnerId,partnerOwnerId!==null]);
    if(initialReview)await writeReview(db,id,1,initialReview,checkedAt,validUntil);
    await audit(db,email,replaceId?'box.stock.replace':'box.stock.add',id,{replaceId,partnerOwnerId,tier,category,title,premiumDays:premiumDays??null,provider,redemptionInstructions:instructions,validUntil:validUntil?.toISOString()??null,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true});return {id,created:true};
   });
  },
  async issuePromo(token,input={}){
   const email=await authorize(token),{userId,days,requestId}=input,title=clean(input.title,160);
   if(!uidOk(userId)||!uuid(requestId)||!Number.isInteger(days)||days<1||days>365||!title)throw fail('ADMIN_INVALID_INPUT');
   // UUID-derived owner-specific code is unique, retry-safe and unguessable at issuance.
   const code='SPB-'+requestId.replace(/-/g,'').slice(0,24).toUpperCase();
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['promo:'+code]);
    const recipient=await user(db,userId,true);
    if(recipient.raw_profile?.isDemo===true)throw fail('ADMIN_INVALID_INPUT');
    const {rows:[old]}=await db.query('SELECT * FROM sb78.premium_promos WHERE code=$1',[code]);
    if(old){if(old.owner_user_id!==userId||old.days!==days||old.title!==title||old.source!=='partner')throw fail('ADMIN_REWARD_CONFLICT',409);return {...promoView(old),created:false};}
    const {rows:[p]}=await db.query("INSERT INTO sb78.premium_promos(code,owner_user_id,source,title,days,created_at) VALUES($1,$2,'partner',$3,$4,$5) RETURNING *",[code,userId,title,days,new Date(now())]);
    await audit(db,email,'promo.issue',requestId,{userId,days,title});return {...promoView(p),created:true};
   });
  }
 });
}
