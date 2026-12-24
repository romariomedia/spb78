import {REFERRAL_SETTING_BOUNDS,validReferralSettings} from '../shared/referral-settings.js';
import {createRussianAmbassadorSimulations} from './russian-ambassador-simulations.js';
import {randomBytes,randomUUID} from 'node:crypto';
import {REFERRAL_DAY,normalizeReferralCode,referralProfileReady,remainingReferralBonus,yearReferralTopUp,referralPremiumUntil} from '../shared/referral-policy.js';

const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=/^[a-f0-9]{64}$/;
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true&&u.raw_profile?.isDemo!==true;
const termsFrom=s=>({revision:s.revision,bonusDays:s.bonus_days,inviterCapDays:s.inviter_cap_days,qualificationDays:s.qualification_days,windowDays:s.window_days,minPortfolio:s.min_portfolio,milestoneCount:s.milestone_count,milestoneDays:s.milestone_days,b2cBps:s.b2c_bps,b2bBps:s.b2b_bps,commissionMonths:s.commission_months});
async function config(db){const {rows:[s]}=await db.query("SELECT * FROM sb78.referral_settings WHERE id='main'");if(!s)throw fail('REFERRAL_UNAVAILABLE',503);return s;}
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function readUser(db,uid){const {rows:[u]}=await db.query("SELECT id,status,email_normalized,display_name,bio,raw_profile,premium_until FROM sb78.users WHERE id=$1",[uid]);return u;}
async function user(db,uid){const u=await readUser(db,uid);if(!active(u))throw fail('REFERRAL_ACCESS_DENIED',403);return u;}
async function visits(db,ref,at){
 const {rows:[r]}=await db.query("SELECT count(*)::int AS n FROM sb78.daily_medal_claims WHERE user_id=$1 AND created_at >= $2 AND created_at <= $3",[ref.invitee_user_id,ref.attributed_at,new Date(Math.min(at,Date.parse(ref.expires_at)))]);
 return r.n;
}
async function portfolio(db,u){
 const ids=u.raw_profile?.portfolioAssetIds;
 if(!Array.isArray(ids)||ids.length>5||!ids.every(x=>typeof x==='string'&&uuid.test(x)))return [];
 const {rows}=await db.query("SELECT sha256 FROM sb78.media_assets WHERE id=ANY($1::uuid[]) AND owner_user_id=$2 AND cleanup_state='live' AND provider='supabase_storage' AND public_url='' AND media_type='image' AND mime_type='image/jpeg' AND metadata->>'purpose'='portfolio' AND metadata->>'visibility'='private' FOR SHARE",[ids,u.id]);
 return [...new Set(rows.map(r=>r.sha256).filter(v=>typeof v==='string'&&hash.test(v)))].sort();
}
async function availableHashes(db,hashes){
 if(!hashes.length)return [];
 const {rows}=await db.query('SELECT sha256 FROM sb78.referral_photo_claims WHERE sha256=ANY($1::varchar[])',[hashes]);const used=new Set(rows.map(r=>r.sha256));
 return hashes.filter(h=>!used.has(h));
}
async function countQualified(db,uid){
 const {rows:[r]}=await db.query('SELECT count(*)::int AS n FROM sb78.referral_attributions WHERE inviter_user_id=$1 AND qualified_at IS NOT NULL',[uid]);return r.n;
}
async function grant(db,u,days,id,event,at){
 if(days<=0)return;
 const until=referralPremiumUntil(u.premium_until,at,days);
 await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[u.id,until]);
 await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,created_at,payload) VALUES($1,$2,$3,'premium',$3,0,'RUB',$4,$5::jsonb)",[id,event,u.id,new Date(at),JSON.stringify({days,premiumUntil:until.toISOString()})]);
 u.premium_until=until;
}
/** Private by default; only the guarded production runtime may authorize public links. Never derives compensation from a payment, client callback or supplied UID. */
export function createRussianReferralService({pool,now=Date.now,linkMode='private'}={}){
 if(!['private','public'].includes(linkMode))throw Error('REFERRAL_LINK_MODE_INVALID');
 async function checkCode(value){
  const code=normalizeReferralCode(value);
  if(!code)throw fail('FRESH_REFERRAL_INVALID');
  if(!(await config(pool)).enabled)throw fail('FRESH_REFERRAL_DISABLED',409);
  const {rows}=await pool.query("SELECT 1 FROM sb78.referral_codes c JOIN sb78.users u ON u.id=c.user_id WHERE c.code=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND u.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb",[code]);
  if(!rows.length)throw fail('FRESH_REFERRAL_INVALID');
  return code;
 }
 async function attach(db,uid,code,at){
  // Only from the verified fresh-registration transaction, not a public attach API.
  if(!code)return;
  const s=await config(db);if(!s.enabled)return;
  const {rows:[owner]}=await db.query("SELECT c.user_id FROM sb78.referral_codes c JOIN sb78.users u ON u.id=c.user_id WHERE c.code=$1 AND c.user_id<>$2 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND u.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb",[code,uid]);
  if(!owner)return;
  await db.query('INSERT INTO sb78.referral_attributions(invitee_user_id,inviter_user_id,attributed_at,expires_at,terms) VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(invitee_user_id) DO NOTHING',[uid,owner.user_id,new Date(at),new Date(at+s.window_days*REFERRAL_DAY),JSON.stringify(termsFrom(s))]);
 }
 async function state(uid){
  await user(pool,uid);const s=await config(pool);if(!s.enabled)return {enabled:false,terms:termsFrom(s)};
  const {rows:[r]}=await pool.query('SELECT code FROM sb78.referral_codes WHERE user_id=$1',[uid]);
  const at=now();
  const {rows:[stat]}=await pool.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE qualified_at IS NOT NULL)::int AS qualified,count(*) FILTER(WHERE qualified_at IS NULL AND expires_at >= $2)::int AS pending,count(*) FILTER(WHERE qualified_at IS NULL AND expires_at < $2)::int AS expired,COALESCE(sum(inviter_days),0)::int AS days FROM sb78.referral_attributions WHERE inviter_user_id=$1",[uid,new Date(at)]);
  const {rows:[year]}=await pool.query('SELECT days,milestone_count FROM sb78.referral_year_grants WHERE user_id=$1',[uid]);
  const {rows:[application]}=await pool.query('SELECT review_state AS status FROM sb78.ambassador_applications WHERE user_id=$1',[uid]);
  const {rows:[incoming]}=await pool.query('SELECT attributed_at,expires_at,qualified_at,terms FROM sb78.referral_attributions WHERE invitee_user_id=$1',[uid]);
  return {enabled:true,code:r?.code??null,total:stat.total,qualified:stat.qualified,pending:stat.pending,expired:stat.expired,yearGrant:year?{days:year.days,milestoneCount:year.milestone_count}:null,earnedDays:stat.days+(year?.days??0),yearGranted:!!year,canApply:!!year,applicationStatus:application?.status??null,incomingStatus:!incoming?'none':incoming.qualified_at?'qualified':Date.parse(incoming.expires_at)<at?'expired':'pending',terms:termsFrom(s),incoming:incoming?{revision:incoming.terms.revision,bonusDays:incoming.terms.bonusDays,minPortfolio:incoming.terms.minPortfolio,qualificationDays:incoming.terms.qualificationDays,expiresAt:new Date(incoming.expires_at).toISOString()}:null,linkMode,payoutsAvailable:false};
 }
 async function issueCode(uid){
  await user(pool,uid);
  if(!(await config(pool)).enabled)throw fail('REFERRAL_DISABLED',409);
  // One random direct-attribution code, stable across devices/sessions.
  await pool.query('INSERT INTO sb78.referral_codes(user_id,code) VALUES($1,$2) ON CONFLICT(user_id) DO NOTHING',[uid,'SB78R-'+randomBytes(10).toString('hex').toUpperCase()]);
  return state(uid);
 }
 async function qualify(uid){
  // Fast path: no referral/no pending candidate => no settlement lock.
  const at=now(),s=await config(pool);if(!s.enabled)return false;
  const {rows:[candidate]}=await pool.query('SELECT * FROM sb78.referral_attributions WHERE invitee_user_id=$1 AND qualified_at IS NULL AND expires_at >= $2',[uid,new Date(at)]);
  if(!candidate)return false;
  const before=await readUser(pool,uid);
  if(!referralProfileReady(before)||!Array.isArray(before.raw_profile.portfolioAssetIds)||before.raw_profile.portfolioAssetIds.length<candidate.terms.minPortfolio||await visits(pool,candidate,at)<candidate.terms.qualificationDays)return false;
  return tx(pool,async db=>{
   // Serialise rare qualifying settlements including exact-photo evidence,
   // not ordinary feed, message, login or profile requests.
   await db.query("SELECT pg_advisory_xact_lock(hashtext('sb78:referral-qualification:v1'))");
   const current=await config(db);if(!current.enabled)return false;
   const {rows:[ref]}=await db.query('SELECT * FROM sb78.referral_attributions WHERE invitee_user_id=$1 FOR UPDATE',[uid]);
   const settledAt=now();if(!ref||ref.qualified_at||Date.parse(ref.expires_at)<settledAt)return false;
   const {rows:accounts}=await db.query('SELECT id,status,email_normalized,display_name,bio,raw_profile,premium_until FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',[[uid,ref.inviter_user_id]]);
   const invited=accounts.find(a=>a.id===uid),inviter=accounts.find(a=>a.id===ref.inviter_user_id);
   if(!referralProfileReady(invited)||!active(inviter))return false;
   // Proof is the verified Supabase registration plus actual authenticated
   // daily medal records, not client-reported activity or claimed identity.
   const verified=await db.query("SELECT 1 FROM sb78.user_identities WHERE user_id=$1 AND provider='supabase' AND email_normalized=$2",[uid,invited.email_normalized]);
   const t=ref.terms;if(!verified.rowCount||await visits(db,ref,settledAt)<t.qualificationDays)return false;
   const hashes=await availableHashes(db,await portfolio(db,invited));if(hashes.length<t.minPortfolio)return false;
   for(const h of hashes.slice(0,t.minPortfolio))await db.query('INSERT INTO sb78.referral_photo_claims(sha256,invitee_user_id) VALUES($1,$2)',[h,uid]);
   const {rows:[cap]}=await db.query('SELECT COALESCE(sum(inviter_days),0)::int AS n FROM sb78.referral_attributions WHERE inviter_user_id=$1 AND qualified_at>$2',[inviter.id,new Date(settledAt-30*REFERRAL_DAY)]);
   const inviterDays=remainingReferralBonus(t.inviterCapDays,cap.n,t.bonusDays),inviteeDays=t.bonusDays;
   await grant(db,invited,inviteeDays,'referral:invitee:'+uid,'referral_invitee_bonus',settledAt);
   await grant(db,inviter,inviterDays,'referral:inviter:'+uid,'referral_inviter_bonus',settledAt);
   await db.query('UPDATE sb78.referral_attributions SET qualified_at=$2,inviter_days=$3,invitee_days=$4 WHERE invitee_user_id=$1',[uid,new Date(settledAt),inviterDays,inviteeDays]);
   if(await countQualified(db,inviter.id)>=t.milestoneCount){
    const {rows:[earned]}=await db.query('SELECT COALESCE(sum(inviter_days),0)::int AS n FROM sb78.referral_attributions WHERE inviter_user_id=$1 AND qualified_at IS NOT NULL',[inviter.id]);
    const days=yearReferralTopUp(t.milestoneDays,earned.n);
    const inserted=await db.query('INSERT INTO sb78.referral_year_grants(user_id,days,milestone_count,created_at) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO NOTHING RETURNING user_id',[inviter.id,days,t.milestoneCount,new Date(settledAt)]);
    if(inserted.rowCount)await grant(db,inviter,days,'referral:year:'+inviter.id,'referral_year_grant',settledAt);
   }
   return true;
  });
 }
 async function apply(uid){
  await user(pool,uid);
  if(!(await config(pool)).enabled)throw fail('REFERRAL_DISABLED',409);
  const inserted=await pool.query("INSERT INTO sb78.ambassador_applications(user_id,status,submitted_at) SELECT user_id,'pending',$2::timestamptz FROM sb78.referral_year_grants WHERE user_id=$1 ON CONFLICT(user_id) DO NOTHING",[uid,new Date(now())]);
  if(!inserted.rowCount&&!(await pool.query('SELECT 1 FROM sb78.ambassador_applications WHERE user_id=$1',[uid])).rowCount)throw fail('REFERRAL_THRESHOLD_REQUIRED',409);
  return state(uid);
 }
 return Object.freeze({checkCode,attach,state,issueCode,qualify,apply});
}

/** Non-monetary test settings and application queue, only on the separate admin stage. */
export function createRussianReferralAdmin({pool,requireAdmin,now=Date.now}={}){
 const simulations=createRussianAmbassadorSimulations({pool,now});
 const bounds=REFERRAL_SETTING_BOUNDS;
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||typeof s.email!=='string'||!s.email||s.email.length>320)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 const snapshot=s=>({enabled:s.enabled,...termsFrom(s)});
 async function dashboard(db){const settings=snapshot(await config(db));
  const {rows:[counts]}=await db.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE qualified_at IS NOT NULL)::int AS qualified FROM sb78.referral_attributions");
  const {rows:[awards]}=await db.query('SELECT count(*)::int AS years FROM sb78.referral_year_grants');
  const {rows:[pending]}=await db.query('SELECT count(*)::int AS applications FROM sb78.ambassador_applications');
  return {settings,...counts,...awards,...pending,payoutsAvailable:false};
 }
 return Object.freeze({
  async dashboard(token){await authorize(token);return dashboard(pool);},
  async applications(token,input={}){
   await authorize(token);
   if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['status','after'].includes(k))||!['pending','prechecked','declined'].includes(input.status)||input.after!=null&&(typeof input.after!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(input.after)))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query("SELECT a.user_id,u.display_name,u.status AS account_status,u.raw_profile->'isSuspended' AS suspended,u.raw_profile->'isDemo' AS demo,a.submitted_at,a.review_state,a.review_revision,a.reviewed_at,y.milestone_count,(SELECT count(*)::int FROM sb78.referral_attributions r JOIN sb78.users i ON i.id=r.invitee_user_id WHERE r.inviter_user_id=a.user_id AND r.qualified_at IS NOT NULL AND i.status='active' AND i.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND i.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb) AS qualified,(SELECT count(*)::int FROM sb78.referral_business_attributions b WHERE b.inviter_user_id=a.user_id AND b.owner_user_id IS NOT NULL) AS business_count FROM sb78.ambassador_applications a JOIN sb78.users u ON u.id=a.user_id JOIN sb78.referral_year_grants y ON y.user_id=a.user_id WHERE a.review_state=$1 AND ($2::varchar IS NULL OR a.user_id>$2::varchar) ORDER BY a.user_id LIMIT 51",[input.status,input.after??null]);
   const items=rows.slice(0,50).map(r=>({userId:r.user_id,name:r.display_name??'',accountActive:r.account_status==='active'&&r.suspended!==true&&r.demo!==true,status:r.review_state,revision:r.review_revision,submittedAt:new Date(r.submitted_at).toISOString(),reviewedAt:r.reviewed_at?new Date(r.reviewed_at).toISOString():null,qualified:r.qualified,required:r.milestone_count,businesses:r.business_count}));
   return {items,nextCursor:rows.length>50?items.at(-1).userId:null,payoutsAvailable:false};
  },
  async review(token,input){
   const email=await authorize(token);
   if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).some(k=>!['userId','revision','decision','reason'].includes(k))||typeof input.userId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(input.userId)||!Number.isSafeInteger(input.revision)||input.revision<1||!['prechecked','declined','pending'].includes(input.decision)||typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.trim().length>300)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    await db.query("SELECT pg_advisory_xact_lock(hashtext('sb78:referral-qualification:v1'))");
    const {rows:[a]}=await db.query('SELECT review_state,review_revision FROM sb78.ambassador_applications WHERE user_id=$1 FOR UPDATE',[input.userId]);
    if(!a)throw fail('ADMIN_REFERRAL_APPLICATION_NOT_FOUND',404);
    if(a.review_revision!==input.revision)throw fail('ADMIN_REFERRAL_STALE',409);
    if(a.review_state===input.decision)throw fail('ADMIN_INVALID_INPUT');
    if(input.decision==='prechecked'){
     const u=await readUser(db,input.userId);
     const {rows:[r]}=await db.query("SELECT y.milestone_count,(SELECT count(*)::int FROM sb78.referral_attributions a JOIN sb78.users i ON i.id=a.invitee_user_id WHERE a.inviter_user_id=y.user_id AND a.qualified_at IS NOT NULL AND i.status='active' AND i.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND i.raw_profile->'isDemo' IS DISTINCT FROM 'true'::jsonb) AS qualified FROM sb78.referral_year_grants y WHERE y.user_id=$1",[input.userId]);
     if(!active(u)||!r||r.qualified<r.milestone_count)throw fail('ADMIN_REFERRAL_APPLICATION_INELIGIBLE',409);
    }
    const at=new Date(now()),next=a.review_revision+1;
    await db.query('UPDATE sb78.ambassador_applications SET review_state=$2,review_revision=$3,reviewed_at=$4 WHERE user_id=$1',[input.userId,input.decision,next,at]);
    await db.query("INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,'ambassador.preliminary_review','ambassadorApplication',$3,$4::jsonb,$5::jsonb)",[randomUUID(),email,input.userId,JSON.stringify({status:a.review_state,revision:a.review_revision}),JSON.stringify({status:input.decision,revision:next,reason:input.reason.trim(),moneyEnabled:false})]);
    return {userId:input.userId,status:input.decision,revision:next,payoutsAvailable:false};
   });
  },
  async simulations(token){await authorize(token);return simulations.list();},
  async simulate(token,input){await authorize(token);return simulations.create(input);},
  async simulateRefund(token,input){await authorize(token);return simulations.refund(input);},
  async update(token,input){
   const email=await authorize(token),keys=Object.keys(bounds);
   if(!validReferralSettings(input))throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    // Same lock as qualification, so a disable cannot interleave with settlement.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('sb78:referral-qualification:v1'))");
    const {rows:[row]}=await db.query("SELECT * FROM sb78.referral_settings WHERE id='main' FOR UPDATE");
    const before=snapshot(row);if(before.revision!==input.revision)throw fail('ADMIN_REFERRAL_STALE',409);
    const changed=['enabled',...keys].some(k=>before[k]!==input[k]);if(!changed)return dashboard(db);
    const {rows:[next]}=await db.query("UPDATE sb78.referral_settings SET enabled=$1,bonus_days=$2,inviter_cap_days=$3,qualification_days=$4,window_days=$5,min_portfolio=$6,milestone_count=$7,milestone_days=$8,b2c_bps=$9,b2b_bps=$10,commission_months=$11,revision=revision+1,updated_at=now() WHERE id='main' RETURNING *",[input.enabled,...keys.map(k=>input[k])]);
    await db.query("INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,'referral.settings.update','referralSettings','main',$3::jsonb,$4::jsonb)",[randomUUID(),email,JSON.stringify(before),JSON.stringify(snapshot(next))]);
    return dashboard(db);
   });
  }
 });
}
