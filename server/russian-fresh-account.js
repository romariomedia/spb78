import {boxPolicy} from './russian-box-policy.js';
import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
import {USER_LEGAL_VERSION} from '../shared/legal-version.js';
import {isUsablePersonName,normalizePersonName} from '../shared/identity-policy.js';
import {CITIES} from '../shared/cities.js';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DAY=24*60*60*1000;
const err=(code,status=400)=>Object.assign(new Error(code),{code,status});
const emailOf=value=>{
 const email=typeof value==='string'?value.trim().toLowerCase():'';
 if(email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw err('FRESH_INVALID_EMAIL');
 return email;
};
function validate(input={}){
 const email=emailOf(input.email);
 const name=normalizePersonName(input.name);
 if(!isUsablePersonName(name,email))throw err('FRESH_INVALID_NAME');
 if(!['male','female'].includes(input.gender)||!Object.hasOwn(CITIES,input.city))throw err('FRESH_INVALID_PROFILE');
 if(input.adultConfirmed!==true)throw err('FRESH_ADULT_CONFIRMATION_REQUIRED');
 if(input.termsAccepted!==true||input.personalDataAccepted!==true||input.legalVersion!==USER_LEGAL_VERSION){
  throw err('FRESH_LEGAL_ACCEPTANCE_REQUIRED',409);
 }
 if(typeof input.password!=='string'||input.password.length<6||Buffer.byteLength(input.password,'utf8')>72||
    !/[a-zA-Zа-яА-ЯёЁ]/.test(input.password)||!/[0-9]/.test(input.password))throw err('FRESH_INVALID_PASSWORD');
 return {email,name,gender:input.gender,city:input.city,password:input.password};
}
function digest(secret,email){
 return createHmac('sha256',secret).update('sb78:fresh-email:v1\0'+email,'utf8').digest('hex');
}
function sameDigest(a,b){
 return /^[a-f0-9]{64}$/i.test(a||'')&&/^[a-f0-9]{64}$/i.test(b||'')&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
}
// Only for the welcome BOX key. Never rewrite login, consent, or recovery addresses.
export function welcomeMailbox(verifiedEmail){
 const [local,domain]=emailOf(verifiedEmail).split('@');
 const base=local.replace(/\+.*/,'')||local;
 if(domain==='gmail.com')return (base.replaceAll('.','')||base)+'@gmail.com';
 if(domain==='ya.ru'||domain==='yandex.ru')return base.replaceAll('.','-')+'@yandex.ru';
 return base+'@'+domain;
}
function initialProfile({id,name,gender,city,now,trialDays}){
 const date=new Date(now).toISOString(),trial=new Date(now+trialDays*DAY).toISOString();
 return {
  id,name,gender,genderSet:true,adultConfirmed:true,districtId:'',locationName:CITIES[city].name,cityId:city,
  avatar:'',bio:'',sports:[],hasRealPhoto:false,photoPortfolio:[],isVerified:false,hasUsedGeolocation:false,
  activeLooking:true,rating:0,ratingSum:0,ratingCount:0,totalWorkouts:0,totalDailyMedals:0,dailyMedalStreak:0,
  medalTier:'bronze',likedUserIds:[],matchIds:[],matchHistory:[],friendIds:[],friendRequestsSent:[],friendRequestsReceived:[],
  claimedBoxTiers:[],rewardItems:[],redeemedPromoCodes:[],subscriptionPlan:'premium',premiumUntil:trial,
  trialPremiumEndsAt:trial,rewardPremiumEndsAt:trial,welcomeTrialGrantedAt:date,registeredAt:date,provider:'email'
 };
}
/**
 * Clean-start staging implementation. No Firebase lookups, no old-account
 * linking by email, no profile before actual verified Supabase identity.
 * Not exposed by the production API. Intents are short lived; a cleanup job
 * and legal retention review are required before a public rollout.
 */
export function createFreshRegistrationService({pool,auth,secret,referrals,now=Date.now}={}){
 if(typeof secret!=='string'||Buffer.byteLength(secret,'utf8')<32)throw err('FRESH_INTENT_SECRET_REQUIRED',503);
 if(!pool||!auth)throw err('FRESH_REGISTRATION_NOT_CONFIGURED',503);
 return Object.freeze({
  async begin(input){
   const form=validate(input);
   let referralCode=null;
   if(input?.referralCode!==undefined&&input.referralCode!==''){if(!referrals)throw err('FRESH_REFERRAL_DISABLED',409);referralCode=await referrals.checkCode(input.referralCode);}
   const id=randomUUID(),acceptedAt=new Date(now()).toISOString(),expiresAt=new Date(Date.parse(acceptedAt)+DAY).toISOString();
   // Record explicit consent evidence locally BEFORE sending email/password
   // to the self-hosted Auth service. Never store the password or raw email.
   await pool.query(
    referralCode?'INSERT INTO sb78.registration_intents(id,email_digest,display_name,gender,city_id,legal_version,accepted_at,expires_at,referral_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)':'INSERT INTO sb78.registration_intents(id,email_digest,display_name,gender,city_id,legal_version,accepted_at,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [id,digest(secret,form.email),form.name,form.gender,form.city,USER_LEGAL_VERSION,acceptedAt,expiresAt,...(referralCode?[referralCode]:[])]);
   await auth.signUpEmail(form.email,form.password);
   return {status:'confirmation_required',intentId:id};
  },
  async checkPendingIntent({intentId,email}={}){
   if(!UUID.test(intentId||''))throw err('FRESH_INVALID_INTENT');
   const result=await pool.query('SELECT email_digest,legal_version,expires_at,consumed_at FROM sb78.registration_intents WHERE id=$1',[intentId]);
   const intent=result.rows[0];
   if(!intent||intent.consumed_at||!sameDigest(intent.email_digest,digest(secret,emailOf(email))))throw err('FRESH_INTENT_NOT_AVAILABLE',403);
   if(intent.legal_version!==USER_LEGAL_VERSION)throw err('FRESH_LEGAL_ACCEPTANCE_REQUIRED',409);
   if(!Number.isFinite(Date.parse(intent.expires_at))||Date.parse(intent.expires_at)<=now())throw err('FRESH_INTENT_EXPIRED',409);
  },
  async complete({intentId,accessToken}={}){
   if(!UUID.test(intentId||''))throw err('FRESH_INVALID_INTENT');
   const identity=await auth.verifyUserToken(accessToken);
   if(identity?.provider!=='supabase'||!UUID.test(identity.providerUserId||''))throw err('FRESH_INVALID_IDENTITY',401);
   const email=emailOf(identity.email),providerId=identity.providerUserId;
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    // Serialize distinct intents for the same verified identity.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['sb78-fresh:'+providerId]);
    const result=await client.query('SELECT * FROM sb78.registration_intents WHERE id=$1 FOR UPDATE',[intentId]);
    const intent=result.rows[0];
    if(!intent||!sameDigest(intent.email_digest,digest(secret,email)))throw err('FRESH_INTENT_NOT_AVAILABLE',403);
    if(intent.legal_version!==USER_LEGAL_VERSION)throw err('FRESH_LEGAL_ACCEPTANCE_REQUIRED',409);
    const linked=await client.query(`SELECT u.id,u.status FROM sb78.user_identities i JOIN sb78.users u ON u.id=i.user_id
      WHERE i.provider='supabase' AND i.provider_user_id=$1`,[providerId]);
    if(intent.consumed_at){
     if(linked.rows.length!==1||linked.rows[0].status!=='active'||intent.consumed_user_id!==linked.rows[0].id)throw err('FRESH_INTENT_NOT_AVAILABLE',403);
     await client.query('COMMIT');
     return {uid:linked.rows[0].id,created:false};
    }
    if(!Number.isFinite(Date.parse(intent.expires_at))||Date.parse(intent.expires_at)<=now())throw err('FRESH_INTENT_EXPIRED',409);
    if(linked.rows.length){
     // New registrations never rename or merge an already existing account.
     if(linked.rows.length!==1||linked.rows[0].status!=='active')throw err('FRESH_ACCOUNT_CONFLICT',409);
     const uid=linked.rows[0].id;
     await client.query('UPDATE sb78.registration_intents SET consumed_user_id=$1,consumed_at=$2 WHERE id=$3',[uid,new Date(now()).toISOString(),intentId]);
     await client.query('COMMIT');
     return {uid,created:false};
    }
    const clash=await client.query('SELECT 1 FROM sb78.users WHERE id=$1 OR email_normalized=$2 LIMIT 1',[providerId,email]);
    if(clash.rows.length)throw err('FRESH_ACCOUNT_CONFLICT',409);
    await client.query("SELECT id FROM sb78.reward_settings WHERE id='main' FOR SHARE");
    const registered=now(),policy=await boxPolicy(client,registered);
    const profile=initialProfile({id:providerId,name:intent.display_name,gender:intent.gender,city:intent.city_id,now:registered,trialDays:policy.trialDays});
    await client.query(`INSERT INTO sb78.users(id,email_normalized,display_name,gender,location_name,
      subscription_plan,premium_until,created_at,raw_profile) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [providerId,email,profile.name,profile.gender,profile.locationName,profile.subscriptionPlan,profile.premiumUntil,profile.registeredAt,JSON.stringify(profile)]);
    await client.query('INSERT INTO sb78.user_identities(user_id,provider,provider_user_id,email_normalized) VALUES($1,$2,$3,$4)',
      [providerId,'supabase',providerId,email]);
    // Only the first verified registration can create this non-renewable
    // grant. The ledger key survives account deletion (owner becomes NULL).
    // Keep the address out of the billing ledger and collapse plus aliases.
    const welcomeAddress=welcomeMailbox(email);
    const grantId='welcome-box:v1:'+createHmac('sha256',secret).update('sb78:welcome-box:v1\0'+welcomeAddress).digest('hex');
    await client.query(`INSERT INTO sb78.billing_ledger
     (id,event_type,owner_user_id,subject_type,amount_rub,created_at)
     VALUES($1,'welcome_box_30d',$2,'premium',0,$3) ON CONFLICT(id) DO NOTHING`,
     [grantId,providerId,profile.registeredAt]);
    for(const kind of ['terms','personal_data']){
     await client.query(`INSERT INTO sb78.legal_acceptances(user_id,kind,version,accepted_at,source,auth_provider,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
       [providerId,kind,USER_LEGAL_VERSION,intent.accepted_at,'registration','supabase-email',JSON.stringify({intentId,adultConfirmed:true})]);
    }
    if(referrals&&intent.referral_code)await referrals.attach(client,providerId,intent.referral_code,now());
    await client.query('UPDATE sb78.registration_intents SET consumed_user_id=$1,consumed_at=$2 WHERE id=$3',
     [providerId,new Date(now()).toISOString(),intentId]);
    await client.query('COMMIT');
    return {uid:providerId,created:true,profile};
   }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    if(error?.code==='23505')throw err('FRESH_ACCOUNT_CONFLICT',409);
    throw error;
   }finally{client.release();}
  }
 });
}
