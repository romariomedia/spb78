import {randomUUID} from 'node:crypto';
const DAY=86400000,fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const asCount=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw fail('ADMIN_FINANCE_INVALID_TOTAL',503);return n;};
const costView=r=>({revision:r?.revision??0,funding:r?.funding??'unknown',costKopecks:r?.cost_kopecks??null,reason:r?.reason??null,recordedAt:r?.recorded_at?.toISOString()??null});
const latestCost="LEFT JOIN LATERAL (SELECT revision,funding,cost_kopecks,reason,recorded_at FROM sb78.box_cost_events WHERE stock_id=s.id ORDER BY revision DESC LIMIT 1) k ON true";
const latestCostAt=latestCost.replace("WHERE stock_id=s.id","WHERE stock_id=s.id AND recorded_at<=$1");
// Only provider-verified, explicitly test-mode ledger entries contribute.
// Cumulative refund amounts are counted once per payment, not summed across events.
const paymentFacts=`SELECT p.*,l.captured,l.refunded,l.latest_at,l.reason
 FROM sb78.premium_payment_intents p
 LEFT JOIN LATERAL (
  SELECT bool_or(b.event_type IN ('premium_test_payment','premium_test_manual_review') AND b.amount_rub=p.amount_rub) AS captured,
  max(CASE WHEN jsonb_typeof(b.payload->'refundedKopecks')='number' AND (b.payload->>'refundedKopecks')~'^[0-9]{1,8}$'
    THEN CASE WHEN (b.payload->>'refundedKopecks')::integer<=p.amount_rub*100 THEN (b.payload->>'refundedKopecks')::integer END END) AS refunded,
  max(b.created_at) AS latest_at,
  max(CASE WHEN b.event_type='premium_test_manual_review' AND b.payload->>'reason' IN ('refund_before_fulfillment','account_unavailable') THEN b.payload->>'reason' END) AS reason
  FROM sb78.billing_ledger b WHERE b.payment_id=p.provider_payment_id AND b.currency='RUB' AND b.payload->'test'='true'::jsonb
  AND b.payload->>'intentId'=p.id AND b.event_type IN ('premium_test_payment','premium_test_manual_review','premium_test_refund_review') AND b.created_at<=$1
 ) l ON true WHERE p.test_mode AND p.created_at<=$1`;
const countFields=(r,keys)=>Object.fromEntries(keys.map(k=>[k,asCount(r[k])]));
async function tx(pool,fn,readOnly=false){
 const db=await pool.connect();try{await db.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
export function createRussianFinanceAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async dashboard(token,{days=30}={}){
   await authorize(token);if(![7,30,90].includes(days))throw fail('ADMIN_INVALID_INPUT');
   const at=new Date(now()),since=new Date(at.getTime()-days*DAY);
   return tx(pool,async db=>{
    const {rows:[p]}=await db.query(`WITH facts AS (${paymentFacts}) SELECT
     count(*) FILTER(WHERE created_at>=$2) AS "intents",
     count(*) FILTER(WHERE created_at>=$2 AND state IN ('intent','pending')) AS "pending",
     count(*) FILTER(WHERE created_at>=$2 AND state='cancelled') AS "cancelled",
     count(*) FILTER(WHERE created_at>=$2 AND state='fulfilled') AS "fulfilled",
     count(*) FILTER(WHERE created_at>=$2 AND state='manual_review') AS "manualReview",
     count(*) FILTER(WHERE state='manual_review' OR refunded>0) AS "reviewCases",
     count(*) FILTER(WHERE processed_at BETWEEN $2 AND $1 AND captured) AS "capturedCount",
     count(*) FILTER(WHERE processed_at BETWEEN $2 AND $1 AND captured AND refunded IS NULL) AS "refundUnknown",
     COALESCE(sum(amount_rub::bigint*100) FILTER(WHERE processed_at BETWEEN $2 AND $1 AND captured),0) AS "testCapturedKopecks",
     COALESCE(sum(refunded) FILTER(WHERE processed_at BETWEEN $2 AND $1 AND captured),0) AS "observedRefundKopecks"
     FROM facts`,[at,since]);
    const {rows:[b]}=await db.query(`SELECT
     count(*) FILTER(WHERE s.consumed_at BETWEEN $2 AND $1 AND s.category<>'premium') AS "externalIssued",
     count(*) FILTER(WHERE s.consumed_at BETWEEN $2 AND $1 AND s.category='premium') AS "premiumIssued",
     COALESCE(sum(s.premium_days) FILTER(WHERE s.consumed_at BETWEEN $2 AND $1 AND s.category='premium'),0) AS "boxPremiumDays",
     count(*) FILTER(WHERE s.consumed_at BETWEEN $2 AND $1 AND s.category<>'premium' AND k.cost_kopecks IS NOT NULL) AS "knownCostCount",
     COALESCE(sum(k.cost_kopecks) FILTER(WHERE s.consumed_at BETWEEN $2 AND $1 AND s.category<>'premium'),0) AS "knownCostKopecks",
     count(*) FILTER(WHERE s.category<>'premium' AND c.stock_id IS NOT NULL AND e.action='reported') AS "openReports",
     count(*) FILTER(WHERE s.category<>'premium' AND c.stock_id IS NOT NULL AND e.action IS DISTINCT FROM 'received') AS "outstanding",
     count(*) FILTER(WHERE s.category<>'premium' AND c.stock_id IS NOT NULL AND e.action IS DISTINCT FROM 'received' AND s.partner_attributed) AS "partnerOutstanding",
     count(*) FILTER(WHERE s.category<>'premium' AND s.consumed_at BETWEEN $2 AND $1 AND c.stock_id IS NULL) AS "anonymizedIssued"
     FROM sb78.box_stock s LEFT JOIN sb78.box_claims c ON c.stock_id=s.id
     LEFT JOIN LATERAL (SELECT action FROM sb78.box_fulfillment_events WHERE stock_id=c.stock_id AND created_at<=$1 ORDER BY revision DESC LIMIT 1) e ON true
     ${latestCostAt} WHERE s.created_at<=$1`,[at,since]);
    const {rows:[g]}=await db.query(`SELECT
     COALESCE((SELECT sum(premium_days) FROM sb78.medal_rewards WHERE created_at BETWEEN $2 AND $1),0) AS "medalDaysIssued",
     COALESCE((SELECT sum(premium_days) FROM sb78.medal_rewards WHERE redeemed_at BETWEEN $2 AND $1),0) AS "medalDaysRedeemed",
     COALESCE((SELECT sum(days) FROM sb78.premium_promos WHERE source='partner' AND created_at BETWEEN $2 AND $1),0) AS "partnerDaysIssued",
     COALESCE((SELECT sum(days) FROM sb78.premium_promos WHERE source='partner' AND redeemed_at BETWEEN $2 AND $1),0) AS "partnerDaysRedeemed",
     COALESCE((SELECT sum(days) FROM sb78.premium_promos WHERE source='box' AND redeemed_at BETWEEN $2 AND $1),0) AS "boxDaysRedeemed"`,[at,since]);
    const payments=countFields(p,['intents','pending','cancelled','fulfilled','manualReview','reviewCases','capturedCount','refundUnknown','testCapturedKopecks','observedRefundKopecks']);
    const box=countFields(b,['externalIssued','premiumIssued','boxPremiumDays','knownCostCount','knownCostKopecks','openReports','outstanding','partnerOutstanding','anonymizedIssued']);
    return {days,asOf:at.toISOString(),since:since.toISOString(),realRevenueKopecks:null,payments,box:{...box,unknownCostCount:box.externalIssued-box.knownCostCount},gifts:countFields(g,['medalDaysIssued','medalDaysRedeemed','partnerDaysIssued','partnerDaysRedeemed','boxDaysRedeemed'])};
   },true);
  },
  async listReviews(token,{cursor=null}={}){
   await authorize(token);if(cursor!==null&&(typeof cursor!=='string'||!/^[a-f0-9]{64}$/.test(cursor)))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(`WITH facts AS (${paymentFacts}) SELECT id,owner_user_id,plan,amount_rub,state,refunded,latest_at,reason,processed_at FROM facts
    WHERE (state='manual_review' OR refunded>0) AND ($2::text IS NULL OR id::text>$2) ORDER BY id LIMIT 26`,[new Date(now()),cursor]);
   return {items:rows.slice(0,25).map(r=>({intentId:r.id,userId:r.owner_user_id,plan:r.plan,state:r.state,amountKopecks:r.amount_rub*100,refundedKopecks:r.refunded,reason:r.state==='fulfilled'?'refund_after_fulfillment':r.reason??'unknown',observedAt:(r.latest_at??r.processed_at)?.toISOString()??null})),nextCursor:rows.length>25?rows[24].id:null};
  },
  async listCosts(token,{cursor=null,filter='all'}={}){
   await authorize(token);if(cursor!==null&&!uuid(cursor)||!['all','unknown','issued'].includes(filter))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(`SELECT s.id,s.title,s.category,s.provider,s.consumed_at,k.* FROM sb78.box_stock s ${latestCost}
    WHERE s.category<>'premium' AND ($1::uuid IS NULL OR s.id>$1) AND ($2='all' OR $2='unknown' AND k.cost_kopecks IS NULL OR $2='issued' AND s.consumed_at IS NOT NULL)
    ORDER BY s.id LIMIT 26`,[cursor,filter]);
   return {items:rows.slice(0,25).map(r=>({id:r.id,title:r.title,category:r.category,provider:r.provider,issuedAt:r.consumed_at?.toISOString()??null,...costView(r)})),nextCursor:rows.length>25?rows[24].id:null};
  },
  async recordCost(token,{id,revision,funding,costKopecks,reason,confirmed=false}={}){
   const email=await authorize(token);reason=typeof reason==='string'?reason.trim():'';
   if(!uuid(id)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||!['platform','partner','unknown'].includes(funding)||reason.length<5||reason.length>300||confirmed!==true||
    (funding==='unknown'?costKopecks!==null:!Number.isSafeInteger(costKopecks)||costKopecks<0||costKopecks>100000000||funding==='partner'&&costKopecks!==0))throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    await db.query("SELECT id FROM sb78.reward_settings WHERE id='main' FOR SHARE");
    const {rows:[s]}=await db.query("SELECT category FROM sb78.box_stock WHERE id=$1 FOR UPDATE",[id]);
    if(!s||s.category==='premium')throw fail('ADMIN_INVALID_INPUT',404);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.box_cost_events WHERE stock_id=$1 ORDER BY revision DESC LIMIT 1',[id]);
    if(old?.revision===revision+1&&old.funding===funding&&old.cost_kopecks===costKopecks&&old.reason===reason)return {id,...costView(old),changed:false};
    if((old?.revision??0)!==revision)throw fail('ADMIN_REWARD_CONFLICT',409);
    const {rows:[next]}=await db.query('INSERT INTO sb78.box_cost_events(stock_id,revision,funding,cost_kopecks,reason,recorded_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[id,revision+1,funding,costKopecks,reason,new Date(now())]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'box.cost.record','rewards',id,JSON.stringify({revision:next.revision,funding,costKopecks,reason})]);
    return {id,...costView(next),changed:true};
   });
  }
 });
}
