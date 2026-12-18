import {randomUUID,randomBytes} from 'node:crypto';
import {BETA_END,hasPremiumAccess} from '../shared/access-policy.js';
const DAY=86400000,tiers=[7,14,28],categories=['ticket','gear','coupon','premium','certificate'];
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
// New stock is eligible only after a recorded quality review and while claimable.
const available="s.consumed_at IS NULL AND s.withdrawn_at IS NULL AND s.quality_verified_at IS NOT NULL AND (s.category='premium' OR s.redeem_until>$2) AND NOT EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id)";
const isoDate=v=>{if(typeof v!=='string')return null;const t=Date.parse(v);return Number.isFinite(t)&&new Date(t).toISOString()===v?new Date(t):null;};
const codeFor=prefix=>prefix+'-'+randomBytes(12).toString('hex').toUpperCase();
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
async function user(db,uid,lock=false){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile,premium_until FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
 if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
 return u;
}
async function config(db,lock=false){
 const {rows:[r]}=await db.query("SELECT box_enabled FROM sb78.reward_settings WHERE id='main'"+(lock?' FOR SHARE':''));
 if(!r)throw fail('SOCIAL_NOT_CONFIGURED',503);return r.box_enabled;
}
const promoView=r=>({code:r.code,days:r.days,source:r.source,title:r.title,createdAt:r.created_at,usedAt:r.redeemed_at});
const rewardView=r=>({id:r.stock_id,category:r.category,title:r.title,description:r.description,location:r.location,code:r.claim_code,dateEarned:new Date(r.claimed_at).toISOString(),...(r.quality_verified_at?{provider:r.provider,redemptionInstructions:r.redemption_instructions,validUntil:r.redeem_until?new Date(r.redeem_until).toISOString():undefined}:{}),...(r.promo_code?{promoCode:r.promo_code}:{})});
async function inventory(db,uid){
 const {rows}=await db.query('SELECT c.*,s.category,s.title,s.description,s.location,s.claim_code,s.quality_verified_at,s.provider,s.redemption_instructions,s.redeem_until FROM sb78.box_claims c JOIN sb78.box_stock s ON s.id=c.stock_id WHERE c.user_id=$1 ORDER BY c.claimed_at DESC,c.tier',[uid]);
 return {claimedBoxTiers:rows.map(r=>r.tier),rewardItems:rows.map(rewardView)};
}
export function createRussianRewards({pool,sportId,now=Date.now}={}){
 if(!pool||!sportId)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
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
    const {rows:[p]}=await db.query('SELECT * FROM sb78.premium_promos WHERE code=$1 AND owner_user_id=$2 FOR UPDATE',[code,uid]);
    if(!p)throw fail('SOCIAL_REWARD_NOT_FOUND',404);
    if(p.redeemed_at)throw fail('SOCIAL_REWARD_ALREADY_REDEEMED',409);
    const until=new Date(Math.max(at,u.premium_until?new Date(u.premium_until).getTime():0)+p.days*DAY);
    await db.query('UPDATE sb78.premium_promos SET redeemed_at=$2 WHERE code=$1',[code,new Date(at)]);
    await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[uid,until]);
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload) VALUES($1,'premium_promo_redemption',$2,'premium',$2,0,$3,$4::jsonb)",['premium:promo:'+code,uid,new Date(at),JSON.stringify({days:p.days,source:p.source,premiumUntil:until.toISOString()})]);
    return {code,days:p.days,title:p.title,premiumUntil:until.toISOString()};
   });
  },
  async state(uid){
   const u=await user(pool,uid),at=now(),boxEnabled=await config(pool);
   const enabled=boxEnabled&&at>=BETA_END;
   const {rows}=enabled?await pool.query('SELECT DISTINCT s.tier FROM sb78.box_stock s WHERE '+available.replace('$2','$1')+' ORDER BY s.tier',[new Date(at)]):{rows:[]};
   return {...await inventory(pool,uid),totalWorkouts:Number(u.raw_profile?.totalWorkouts||0),boxEnabled:enabled,availableBoxTiers:rows.map(r=>r.tier),launchAt:new Date(BETA_END).toISOString(),premium:hasPremiumAccess({premiumUntil:u.premium_until},at)};
  },
  async open(uid,{tierIndex}={}){
   if(!Number.isInteger(tierIndex)||!tiers[tierIndex])throw fail('SOCIAL_INVALID_INPUT');
   const tier=tiers[tierIndex],at=now();
   if(at<BETA_END)throw fail('SOCIAL_BOX_NOT_AVAILABLE',403);
   return tx(pool,async db=>{
    const u=await user(db,uid,true);
    if(!await config(db,true))throw fail('SOCIAL_BOX_NOT_AVAILABLE',403);
    if(!hasPremiumAccess({premiumUntil:u.premium_until},at))throw fail('SOCIAL_PREMIUM_REQUIRED',403);
    const old=await inventory(db,uid);
    if(old.claimedBoxTiers.includes(tier))throw fail('SOCIAL_BOX_ALREADY_CLAIMED',409);
    const workouts=Number(u.raw_profile?.totalWorkouts||0);
    if(!Number.isSafeInteger(workouts)||workouts<tier)throw fail('SOCIAL_BOX_PROGRESS_REQUIRED',409);
    // Row locks serialize claims; SKIP LOCKED avoids double allocating a physical reward.
    const {rows:[s]}=await db.query('SELECT s.* FROM sb78.box_stock s WHERE s.tier=$1 AND '+available+' ORDER BY random() LIMIT 1 FOR UPDATE OF s SKIP LOCKED',[tier,new Date(now())]);
    if(!s)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    let promo=null;
    if(s.category==='premium'){
     const code=codeFor('BOX');
     const {rows:[p]}=await db.query("INSERT INTO sb78.premium_promos(code,owner_user_id,source,title,days,created_at) VALUES($1,$2,'box',$3,$4,$5) RETURNING *",[code,uid,s.title,s.premium_days,new Date(at)]);
     promo=promoView(p);
    }
    const consumed=await db.query('UPDATE sb78.box_stock SET consumed_at=$2 WHERE id=$1 AND consumed_at IS NULL',[s.id,new Date(at)]);
    if(consumed.rowCount!==1)throw fail('SOCIAL_BOX_OUT_OF_STOCK',409);
    await db.query('INSERT INTO sb78.box_claims(user_id,tier,stock_id,promo_code,claimed_at) VALUES($1,$2,$3,$4,$5)',[uid,tier,s.id,promo?.code??null,new Date(at)]);
    const reward=rewardView({...s,stock_id:s.id,claimed_at:new Date(at),promo_code:promo?.code});
    return {...await inventory(db,uid),reward,promo,alreadyClaimed:false};
   });
  }
 });
}
export function createRussianRewardsAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function audit(db,email,action,id,payload){await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,action,'rewards',id,JSON.stringify(payload)]);}
 return Object.freeze({
  async state(token){
   await authorize(token);
   const {rows}=await pool.query('SELECT s.tier,count(*)::int AS total,count(*) FILTER(WHERE '+available.replace('$2','$1')+')::int AS available FROM sb78.box_stock s GROUP BY s.tier ORDER BY s.tier',[new Date(now())]);
   return {enabled:await config(pool),launchAt:new Date(BETA_END).toISOString(),stock:tiers.map(tier=>{const r=rows.find(x=>x.tier===tier);return {tier,total:r?.total??0,available:r?.available??0};})};
  },
  async setEnabled(token,{enabled}={}){const email=await authorize(token);if(typeof enabled!=='boolean')throw fail('ADMIN_INVALID_INPUT');return tx(pool,async db=>{await db.query("UPDATE sb78.reward_settings SET box_enabled=$1 WHERE id='main'",[enabled]);await audit(db,email,'box.settings','main',{enabled});return {enabled};});},
  async listStock(token,{tier=null,status='all',cursor=null}={}){
   await authorize(token);
   if(tier!==null&&!tiers.includes(tier)||!['all','available','claimed','withdrawn','unreviewed','expired'].includes(status)||cursor!==null&&!uuid(cursor))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(`WITH inventory AS (
    SELECT s.id,s.tier,s.category,s.title,s.description,s.location,s.premium_days,s.provider,s.redemption_instructions,s.redeem_until,s.created_at,s.replaces_stock_id,
    CASE WHEN s.consumed_at IS NOT NULL OR EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) THEN 'claimed'
    WHEN s.withdrawn_at IS NOT NULL THEN 'withdrawn' WHEN s.quality_verified_at IS NULL THEN 'unreviewed'
    WHEN s.category<>'premium' AND (s.redeem_until IS NULL OR s.redeem_until<=$1) THEN 'expired' ELSE 'available' END AS status
    FROM sb78.box_stock s WHERE ($2::int IS NULL OR s.tier=$2) AND ($3::uuid IS NULL OR s.id>$3)
   ) SELECT * FROM inventory WHERE ($4='all' OR status=$4) ORDER BY id LIMIT 26`,[new Date(now()),tier,cursor,status]);
   return {items:rows.slice(0,25).map(r=>({id:r.id,tier:r.tier,category:r.category,title:r.title,description:r.description,location:r.location,premiumDays:r.premium_days,provider:r.provider,redemptionInstructions:r.redemption_instructions,validUntil:r.redeem_until?.toISOString()??null,createdAt:r.created_at.toISOString(),replacesStockId:r.replaces_stock_id,status:r.status})),nextCursor:rows.length>25?rows[24].id:null};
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
   if(!uuid(id)||(replaceId!==null&&(!uuid(replaceId)||replaceId===id))||!tiers.includes(tier)||!categories.includes(category)||!title||!description||!location||!provider||!instructions||(category==='premium'?(!Number.isInteger(premiumDays)||premiumDays<1||premiumDays>365||input.validUntil!=null):premiumDays!=null||!validUntil)||input.confirmedAvailable!==true||input.confirmedExistingCustomers!==true||input.confirmedTerms!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['box-stock:'+id]);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.box_stock WHERE id=$1',[id]);
    if(old){if(old.replaces_stock_id!==replaceId||!old.quality_verified_at||old.tier!==tier||old.category!==category||old.title!==title||old.description!==description||old.location!==location||old.premium_days!==(premiumDays??null)||old.provider!==provider||old.redemption_instructions!==instructions||(old.redeem_until?.toISOString()??null)!==(validUntil?.toISOString()??null))throw fail('ADMIN_REWARD_CONFLICT',409);return {id,created:false};}
    // Check expiry only on a new insertion; idempotent retries remain safe.
    const checkedAt=new Date(now());
    if(validUntil&&validUntil.getTime()<=Math.max(checkedAt.getTime(),BETA_END))throw fail('ADMIN_INVALID_INPUT');
    if(replaceId){
     const {rows:[prior]}=await db.query('SELECT s.*,EXISTS(SELECT 1 FROM sb78.box_claims c WHERE c.stock_id=s.id) AS claimed FROM sb78.box_stock s WHERE s.id=$1 FOR UPDATE',[replaceId]);
     if(!prior||prior.consumed_at||prior.claimed||prior.withdrawn_at)throw fail('ADMIN_REWARD_CONFLICT',409);
     await db.query('UPDATE sb78.box_stock SET withdrawn_at=$2 WHERE id=$1',[replaceId,checkedAt]);
    }
    await db.query('INSERT INTO sb78.box_stock(id,tier,category,title,description,location,premium_days,claim_code,created_at,quality_verified_at,provider,redemption_instructions,redeem_until,replaces_stock_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12,$13)',[id,tier,category,title,description,location,premiumDays??null,codeFor('CLAIM'),checkedAt,provider,instructions,validUntil,replaceId]);
    await audit(db,email,replaceId?'box.stock.replace':'box.stock.add',id,{replaceId,tier,category,title,premiumDays:premiumDays??null,provider,redemptionInstructions:instructions,validUntil:validUntil?.toISOString()??null,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true});return {id,created:true};
   });
  },
  async issuePromo(token,input={}){
   const email=await authorize(token),{userId,days,requestId}=input,title=clean(input.title,160);
   if(!uidOk(userId)||!uuid(requestId)||!Number.isInteger(days)||days<1||days>365||!title)throw fail('ADMIN_INVALID_INPUT');
   // UUID-derived owner-specific code is unique, retry-safe and unguessable at issuance.
   const code='SPB-'+requestId.replace(/-/g,'').slice(0,24).toUpperCase();
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['promo:'+code]);
    await user(db,userId,true);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.premium_promos WHERE code=$1',[code]);
    if(old){if(old.owner_user_id!==userId||old.days!==days||old.title!==title||old.source!=='partner')throw fail('ADMIN_REWARD_CONFLICT',409);return {...promoView(old),created:false};}
    const {rows:[p]}=await db.query("INSERT INTO sb78.premium_promos(code,owner_user_id,source,title,days,created_at) VALUES($1,$2,'partner',$3,$4,$5) RETURNING *",[code,userId,title,days,new Date(now())]);
    await audit(db,email,'promo.issue',requestId,{userId,days,title});return {...promoView(p),created:true};
   });
  }
 });
}
