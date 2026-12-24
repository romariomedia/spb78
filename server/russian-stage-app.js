import {presentation} from './russian-presentation.js';
import {boxPolicy} from './russian-box-policy.js';
import express from 'express';
import {timingSafeEqual,createHash} from 'node:crypto';
import {createProductionAccountPolicy} from './russian-production-policy.js';
import {resolveRussianIdentity} from './russian-auth.js';
import {RUSSIAN_MEDIA_LIMITS} from './russian-media.js';
import {IMAGE_MAX_BYTES} from './russian-images.js';
import {EVIDENCE_MAX_BYTES} from './russian-sport-evidence.js';

const stageError=(code,status)=>Object.assign(new Error(code),{code,status});
const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
const tokenFrom=req=>{
 const match=/^Bearer ([^\s]{1,8192})$/.exec(req.get('authorization')||'');
 if(!match)throw stageError('STAGE_AUTH_REQUIRED',401);
 return match[1];
};
const allowedErrors=/^(FRESH_[A-Z_]+|LOCAL_AUTH_[A-Z_]+|STAGE_[A-Z_]+|SOCIAL_[A-Z_]+|CITY_DIRECTORY_[A-Z_]+|CITY_MEETING_[A-Z_]+|TRAINING_[A-Z_]+|STORY_[A-Z_]+|MEDIA_[A-Z_]+|RUN_[A-Z_]+|PAYMENT_[A-Z_]+|PRODUCTION_[A-Z_]+|REFERRAL_[A-Z_]+)$/;

/** Existing private stage; deliberately never accepts production mode or keys. */
export function createRussianStageApp(options={}){
 if(!options.pool||!options.auth||!options.registration||options.productionCandidate!==undefined||options.productionKey!==undefined)throw Error('STAGE_CONFIG_REQUIRED');
 const {stageKey,allowedEmail,now=Date.now}=options;
 if(typeof stageKey!=='string'||!(/^[a-f0-9]{64}$/i.test(stageKey))||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(allowedEmail)))throw Error('STAGE_CONFIG_REQUIRED');
 const mailbox=normalizeEmail(allowedEmail),key=Buffer.from(stageKey,'utf8');
 // Stage-only global budget; protect credentials separately. Never reuse this single-operator limiter in production.
 let windowStart=now(),attempts=0,credentialAttempts=0;
 const credentialPaths=new Set(['/auth/login','/auth/register','/auth/confirm','/auth/recover','/auth/reset']);
 const guard=(req,res,next)=>{
  res.set({'Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff'});
  const supplied=Buffer.from(req.get('x-sb78-stage-key')||'','utf8');
  if(supplied.length!==key.length||!timingSafeEqual(supplied,key))return res.status(404).json({error:'NOT_FOUND'});
  if(req.get('origin')||req.get('x-forwarded-for')||req.get('x-forwarded-host'))return res.status(403).json({error:'STAGE_LOCAL_ONLY'});
  if(now()-windowStart>=60000){windowStart=now();attempts=0;credentialAttempts=0;}
  if(++attempts>120||(req.method==='POST'&&credentialPaths.has(req.path)&&++credentialAttempts>12)){res.set('Retry-After',String(Math.max(1,Math.ceil((60000-(now()-windowStart))/1000))));return res.status(429).json({error:'STAGE_RATE_LIMITED'});}
  next();
 };
 const allowEmail=email=>{if(normalizeEmail(email)!==mailbox)throw stageError('STAGE_EMAIL_NOT_ALLOWED',403);return normalizeEmail(email);};

 return createRussianAccountApp(options,{production:false,guard,allowEmail,credential:()=>{},health:{status:'ok',stage:'russian-auth',production:false}});
}
/** Build a guarded production candidate, not an executable public service.
 * Test payment handlers and stage keys are explicitly incompatible. */
export function createRussianProductionApi(options={}){
 if(options.productionCandidate!==true||!options.pool||!options.auth||!options.registration||options.stageKey!==undefined||options.allowedEmail!==undefined||options.payments!==undefined||options.businessPayments!==undefined)throw Error('PRODUCTION_CANDIDATE_CONFIG_REQUIRED');
 return createRussianAccountApp(options,createProductionAccountPolicy({productionKey:options.productionKey,now:options.now}));
}
function createRussianAccountApp({pool,auth,registration,social,media,images,videos,trainings,friends,directChats,pushDevices,matches,sportId,evidence,trainer,trainerCatalog,trainerBookings,runs,premium,rewards,payments,checkout,business,businessLegal,businessPayments,businessCrm,partnerCards,partnerPhotos,partnerVideos,partnerAds,partnerOnboarding,places,catalogPhotos,cityDirectory,cityMeetings,feedPartners,stories,complaints,analytics,referrals},policy){
 const app=express();app.disable('x-powered-by');app.set('trust proxy',false);
 app.use(policy.guard);
 const allowEmail=policy.allowEmail;
 const verify=async token=>{const identity=await auth.verifyUserToken(token);allowEmail(identity.email);if(policy.production){if(identity.provider!=='supabase'||typeof identity.providerUserId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(identity.providerUserId))throw stageError('LOCAL_AUTH_INVALID_IDENTITY',401);policy.verified(identity);}return identity;};
 const resolveAccount=identity=>resolveRussianIdentity(pool,identity,{requireUnsuspended:policy.production});
 const account=async token=>resolveAccount(await verify(token));
 const verifyCreatedAccount=async(identity,result)=>{if(policy.production&&(await resolveAccount(identity)).uid!==result.uid)throw stageError('LOCAL_AUTH_INVALID_IDENTITY',401);};
 if(runs){
  // Authenticate before accepting the larger GPS payload; all other JSON routes retain 16 KiB.
  app.post('/run/personal',async(req,res,next)=>{res.locals.runUid=(await account(tokenFrom(req))).uid;next();},express.json({limit:'2mb',strict:true,inflate:false}),async(req,res)=>res.json(await runs.action(res.locals.runUid,req.body)));
  app.get('/run/courses',async(req,res)=>res.json(await runs.courses((await account(tokenFrom(req))).uid)));
 }
 if(catalogPhotos)app.get('/catalog/photos/:id',async(req,res)=>res.type('image/webp').send(await catalogPhotos.publicRead(req.params.id)));
 app.use(express.json({limit:'16kb',strict:true}));
 // Isolated and authenticated; the disabled response needs no schema or payment service.
 app.get('/referrals/state',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid;res.json(referrals?await referrals.state(uid):{enabled:false});});
 if(referrals){
  app.post('/referrals/code',async(req,res)=>res.json(await referrals.issueCode((await account(tokenFrom(req))).uid)));
  app.post('/referrals/recheck',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid;await referrals.qualify(uid);res.json(await referrals.state(uid));});
  app.post('/referrals/apply',async(req,res)=>res.json(await referrals.apply((await account(tokenFrom(req))).uid)));
 }
 // Core mutations are already committed. A referral error must not make a
 // successful profile/photo/medal action look failed; explicit recheck retries.
 const afterReferral=async uid=>{if(referrals)try{await referrals.qualify(uid);}catch{console.error('SB78_REFERRAL_QUALIFICATION_RETRY_REQUIRED');}};
 if(cityMeetings)for(const method of ['inbox','archive','list','create','attend','membership','cancel','history','read','send','report'])app.post('/city/meetings/'+method,async(req,res)=>res.json(await cityMeetings[method]((await account(tokenFrom(req))).uid,req.body)));
 if(feedPartners){
  app.get('/partners/feed',async(req,res)=>res.json(await feedPartners.list((await account(tokenFrom(req))).uid)));
  app.get('/partners/campaign-videos/:campaignId/:assetId',async(req,res)=>res.type('video/mp4').send(await feedPartners.readVideo((await account(tokenFrom(req))).uid,req.params.campaignId,req.params.assetId)));
  app.get('/partners/campaign-images/:campaignId/:assetId',async(req,res)=>res.type('image/webp').send(await feedPartners.readImage(req.params.campaignId,req.params.assetId)));
 }
 if(cityDirectory)app.post('/city/catalog',async(req,res)=>res.json(await cityDirectory.list((await account(tokenFrom(req))).uid,req.body)));
 if(partnerOnboarding){
  app.get('/business/applications',async(req,res)=>res.json(await partnerOnboarding.status((await account(tokenFrom(req))).uid)));
  app.post('/business/applications',async(req,res)=>res.json(await partnerOnboarding.submit((await account(tokenFrom(req))).uid,req.body)));
  // Read-only subscription discovery and public catalogue metrics remain
  // available to ordinary accounts. The working cabinet requires an owned
  // listing or verified trainer; all object-level checks still apply.
  app.use('/business',async(req,res,next)=>{
   if(['/state','/event','/applications'].includes(req.path))return next();
   await partnerOnboarding.requireCabinet((await account(tokenFrom(req))).uid);next();
  });
 }
 if(partnerAds){
  app.get('/business/ad-requests',async(req,res)=>res.json(await partnerAds.list((await account(tokenFrom(req))).uid)));
  app.post('/business/ad-requests/create',async(req,res)=>res.json(await partnerAds.create((await account(tokenFrom(req))).uid,req.body)));
 }
 if(partnerCards){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/business/cards',async(req,res)=>res.json({...await partnerCards.list(await subject(req)),photoLibraryEnabled:!!partnerPhotos,videoDraftsEnabled:!!partnerVideos}));
  app.post('/business/cards/save',async(req,res)=>res.json(await partnerCards.save(await subject(req),req.body)));
 }
 if(partnerVideos){
  app.get('/places/videos/read/:type/:id/:asset',async(req,res)=>{const file=await partnerVideos.readPublished((await account(tokenFrom(req))).uid,req.params.type,req.params.id,req.params.asset);res.type(file.mimeType).send(file.bytes);});
  app.get('/business/videos/list/:type/:id',async(req,res)=>res.json(await partnerVideos.list((await account(tokenFrom(req))).uid,req.params.type,req.params.id)));
  app.post('/business/videos/upload/:type/:id',async(req,res,next)=>{res.locals.partnerVideoUid=(await account(tokenFrom(req))).uid;next();},express.raw({type:'video/mp4',limit:RUSSIAN_MEDIA_LIMITS.video,inflate:false}),async(req,res)=>res.status(201).json(await partnerVideos.upload(res.locals.partnerVideoUid,req.params.type,req.params.id,req.body,req.get('content-type'))));
  app.get('/business/videos/preview/:type/:id/:asset',async(req,res)=>{const file=await partnerVideos.preview((await account(tokenFrom(req))).uid,req.params.type,req.params.id,req.params.asset);res.type(file.mimeType).send(file.bytes);});
 }
 if(partnerPhotos){
  app.get('/business/photos/list/:type/:id',async(req,res)=>res.json(await partnerPhotos.list((await account(tokenFrom(req))).uid,req.params.type,req.params.id)));
  app.post('/business/photos/upload/:type/:id',async(req,res,next)=>{res.locals.partnerUid=(await account(tokenFrom(req))).uid;next();},express.raw({type:['image/jpeg','image/png','image/webp'],limit:'10mb',inflate:false}),async(req,res)=>res.status(201).json(await partnerPhotos.upload(res.locals.partnerUid,req.params.type,req.params.id,req.body,req.get('content-type'))));
  app.get('/business/photos/preview/:type/:id/:asset',async(req,res)=>res.type('image/webp').send(await partnerPhotos.preview((await account(tokenFrom(req))).uid,req.params.type,req.params.id,req.params.asset)));
 }
 if(places)app.post('/places/list',async(req,res)=>res.json(await places.list((await account(tokenFrom(req))).uid,req.body)));
 if(businessCrm){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/business/event',async(req,res)=>res.json(await businessCrm.record(await subject(req),req.body)));
  app.post('/business/dashboard',async(req,res)=>res.json(await businessCrm.dashboard(await subject(req),req.body)));
 }
 if(businessPayments){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/business/checkout-test',async(req,res)=>res.json(await businessPayments.checkout(await subject(req),req.body)));
  app.post('/business/reconcile-test',async(req,res)=>res.json(await businessPayments.reconcile(await subject(req),req.body)));
 }
 if(businessLegal){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/business/legal-profile',async(req,res)=>res.json(await businessLegal.get(await subject(req))));
  app.post('/business/legal-profile',async(req,res)=>res.json(await businessLegal.save(await subject(req),req.body)));
  app.post('/business/contracts',async(req,res)=>res.json(await businessLegal.contracts(await subject(req),req.body)));
  app.post('/business/contracts/download',async(req,res)=>{
   const file=await businessLegal.download(await subject(req),req.body);
   res.set('Content-Disposition','attachment; filename="'+file.filename+'"');
   res.type('application/rtf').send(file.bytes);
  });
 }
 if(business)app.get('/business/state',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid;res.json(policy.production&&checkout?await checkout.businessState(uid):await business.state(uid));});
 if(payments){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/premium/checkout-test',async(req,res)=>res.json(await payments.checkout(await subject(req),req.body)));
  app.post('/premium/reconcile-test',async(req,res)=>res.json(await payments.reconcile(await subject(req),req.body)));
 }
 if(rewards){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/rewards/partner-analytics',async(req,res)=>res.json(await rewards.partnerAnalytics(await subject(req),req.body)));
  app.get('/rewards/state',async(req,res)=>res.json(await rewards.state(await subject(req))));
  app.get('/rewards/promos',async(req,res)=>res.json(await rewards.promos(await subject(req))));
  app.post('/rewards/redeem',async(req,res)=>res.json(await rewards.redeem(await subject(req),req.body)));
  app.post('/rewards/usage',async(req,res)=>res.json(await rewards.usage(await subject(req),req.body)));
  app.post('/rewards/fulfillment',async(req,res)=>res.json(await rewards.fulfillment(await subject(req),req.body)));
  app.post('/rewards/box',async(req,res)=>res.json(await rewards.open(await subject(req),req.body)));
 }
 if(premium)app.get('/premium/state',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid;res.json(policy.production&&checkout?await checkout.premiumState(uid):await premium.state(uid));});
 if(policy.production)app.post('/checkout/start',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid;if(!checkout)throw stageError('PAYMENT_CHECKOUT_UNAVAILABLE',503);res.json(await checkout.start(uid,req.body));});
 app.get('/health',async(req,res)=>{
  await pool.query('SELECT 1 FROM sb78.users LIMIT 1');
  await pool.query('SELECT 1 FROM sb78.registration_intents LIMIT 1');
  res.json(policy.health);
 });
 app.get('/presentation',async(_req,res)=>res.json(await presentation(pool)));
 app.get('/auth/offer',async(req,res)=>{
  const {trialDays,goals}=await boxPolicy(pool,Date.now());
  res.json({trialDays,goals});
 });
 app.post('/auth/recover',(req,res)=>{
  const email=allowEmail(req.body?.email);policy.credential(req,email);
  // Neither SMTP latency nor the provider's account-specific response is public.
  res.status(202).json({accepted:true});
  void Promise.resolve().then(()=>auth.requestRecovery(email)).catch(()=>{
   console.warn('[auth] Recovery delivery not confirmed');
  });
 });
 app.post('/auth/reset',async(req,res)=>{
  const email=allowEmail(req.body?.email);policy.credential(req,email);
  const {otp,password}=req.body||{};
  if(typeof otp!=='string'||!/^\d{6,10}$/.test(otp))throw stageError('LOCAL_AUTH_INVALID_OTP',400);
  await auth.resetPassword(email,otp,password,async identity=>{
   if(normalizeEmail(identity.email)!==email)throw stageError('LOCAL_AUTH_INVALID_IDENTITY',401);
   if(policy.production)policy.verified(identity);
   await resolveAccount(identity);
  });
  res.json({changed:true});
 });
 app.post('/auth/register',async(req,res)=>{
  const email=allowEmail(req.body?.email);policy.credential(req,email);
  res.status(202).json(await registration.begin(req.body));
 });
 app.post('/auth/confirm',async(req,res)=>{
  const {email,otp,tokenHash,intentId}=req.body||{};const normalized=allowEmail(email);policy.credential(req,normalized);
  if(policy.production&&(Object.hasOwn(req.body||{},'tokenHash')||typeof otp!=='string'||!/^\d{6,10}$/.test(otp)))throw stageError('PRODUCTION_OTP_ONLY',400);
  if((typeof otp==='string')===(typeof tokenHash==='string'))throw stageError('STAGE_CONFIRMATION_REQUIRED',400);
  await registration.checkPendingIntent({intentId,email});
  // TokenHash is an operator-only bridge for the default self-hosted template.
  // The actual production UX will use an OTP template, not a public gateway.
  const session=typeof otp==='string'?await auth.verifyEmailOtp(email,otp):await auth.verifyEmailTokenHash(tokenHash);
  const verified=await verify(session.accessToken);if(policy.production&&normalizeEmail(verified.email)!==normalized)throw stageError('LOCAL_AUTH_INVALID_IDENTITY',401);
  const result=await registration.complete({intentId,accessToken:session.accessToken});
  await verifyCreatedAccount(verified,result);
  res.json({...session,uid:result.uid});
 });
 app.post('/auth/login',async(req,res)=>{
  const {email,password,intentId}=req.body||{};const normalized=allowEmail(email);policy.credential(req,normalized);
  const session=await auth.signIn(email,password);
  const identity=await verify(session.accessToken);if(policy.production&&normalizeEmail(identity.email)!==normalized)throw stageError('LOCAL_AUTH_INVALID_IDENTITY',401);
  // A confirmation succeeded but profile creation may have been interrupted.
  // An explicit intent is necessary to recover; no linking by email alone.
  const result=intentId?await registration.complete({intentId,accessToken:session.accessToken}):await resolveAccount(identity);
  if(intentId)await verifyCreatedAccount(identity,result);
  res.json({...session,uid:result.uid});
 });
 app.post('/auth/refresh',async(req,res)=>{
  const session=await auth.refresh(req.body?.refreshToken);
  const {uid}=await account(session.accessToken);
  res.json({...session,uid});
 });
 if(policy.production)app.post('/auth/logout',async(req,res)=>{
  // Do not accept a session identifier, refresh token or scope from the body.
  const access=tokenFrom(req);
  await auth.signOutCurrent(access);
  res.json({signedOut:true});
 });
 app.get('/auth/me',async(req,res)=>{
  const {uid}=await account(tokenFrom(req));
  const {rows}=await pool.query('SELECT id,display_name,location_name FROM sb78.users WHERE id=$1 AND status=\'active\'',[uid]);
  if(rows.length!==1)throw stageError('STAGE_ACCOUNT_NOT_FOUND',404);
  res.json({uid:rows[0].id,name:rows[0].display_name,city:rows[0].location_name});
 });
 if(stories){
  app.get('/stories/list',async(req,res)=>res.json(await stories.list((await account(tokenFrom(req))).uid)));
  app.post('/stories/create',async(req,res)=>res.json(await stories.create((await account(tokenFrom(req))).uid,req.body)));
  app.post('/stories/remove',async(req,res)=>res.json(await stories.remove((await account(tokenFrom(req))).uid,req.body)));
 }
 if(social){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/profile/me',async(req,res)=>res.json(await social.profile(await subject(req))));
  app.post('/profile/update',async(req,res)=>{const uid=await subject(req),result=await social.updateProfile(uid,req.body?.updates);await afterReferral(uid);res.json(result);});
  app.get('/notifications/settings',async(req,res)=>res.json(await social.notificationSettings(await subject(req))));
  app.post('/notifications/settings',async(req,res)=>res.json(await social.updateNotificationSettings(await subject(req),req.body?.patch)));
  app.post('/profile/consent',async(req,res)=>res.json(await social.consent(await subject(req),req.body)));
  app.post('/profiles/related',async(req,res)=>res.json(await social.relatedProfiles(await subject(req),req.body?.ids)));
  app.post('/profiles/nearby',async(req,res)=>res.json(await social.nearby(await subject(req))));
  app.post('/profiles/discover',async(req,res)=>res.json(await social.discover(await subject(req),req.body?.city)));
  app.post('/feed/list',async(req,res)=>res.json(await social.listFeed(await subject(req),req.body?.cursor,req.body?.summary??false)));
  app.post('/feed/comments',async(req,res)=>res.json(await social.listComments(await subject(req),req.body)));
  app.post('/feed/create',async(req,res)=>res.json(await social.createPost(await subject(req),req.body)));
  app.post('/feed/mutate',async(req,res)=>res.json(await social.mutateFeed(await subject(req),req.body)));
 }
 if(trainerBookings){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/sport-id/trainer/bookings/list',async(req,res)=>res.json(await trainerBookings.list(await subject(req),req.body)));
  app.post('/sport-id/trainer/bookings/mutate',async(req,res)=>res.json(await trainerBookings.mutate(await subject(req),req.body?.operation,req.body)));
  app.get('/sport-id/trainer/bookings/notifications',async(req,res)=>res.json(await trainerBookings.notifications(await subject(req))));
  app.post('/sport-id/trainer/bookings/notifications/read',async(req,res)=>res.json(await trainerBookings.readNotification(await subject(req),req.body)));
 }
 if(trainerCatalog)app.post('/sport-id/trainers',async(req,res)=>res.json(await trainerCatalog.list((await account(tokenFrom(req))).uid,req.body)));
 if(trainer){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/sport-id/trainer',async(req,res)=>res.json(await trainer.read(await subject(req))));
  app.post('/sport-id/trainer/save',async(req,res)=>res.json(await trainer.save(await subject(req),req.body)));
  app.post('/sport-id/trainer/submit',async(req,res)=>res.json(await trainer.submit(await subject(req),req.body)));
  app.post('/sport-id/trainer/cancel',async(req,res)=>res.json(await trainer.cancel(await subject(req))));
  app.post('/sport-id/trainer/services',async(req,res)=>res.json(await trainer.services(await subject(req),req.body)));
 }
 if(evidence&&sportId){
  app.post('/sport-id/verification/evidence',async(req,res,next)=>{await account(tokenFrom(req));next();},express.raw({type:['image/jpeg','image/png','image/webp'],limit:EVIDENCE_MAX_BYTES}),async(req,res)=>{
   const {uid}=await account(tokenFrom(req));
   res.status(201).json(await evidence.upload(uid,req.body,req.get('content-type')));
  });
 }
 if(sportId){
  app.get('/sport-id/verification/requests',async(req,res)=>res.json(await sportId.verificationRequests((await account(tokenFrom(req))).uid)));
  app.post('/sport-id/verification/request',async(req,res)=>res.json(await sportId.requestVerification((await account(tokenFrom(req))).uid,req.body)));
  app.post('/sport-id/publication',async(req,res)=>res.json(await sportId.publication((await account(tokenFrom(req))).uid,req.body)));
  app.get('/sport-id/public/:slug',async(req,res)=>{res.setHeader('Cache-Control','no-store');res.json(await sportId.publicPassport(req.params.slug));});
  app.get('/sport-id/state',async(req,res)=>res.json(await sportId.state((await account(tokenFrom(req))).uid)));
  app.post('/sport-id/profile',async(req,res)=>res.json(await sportId.updatePassport((await account(tokenFrom(req))).uid,req.body)));
  app.get('/sport-id/rewards',async(req,res)=>res.json(await sportId.rewards((await account(tokenFrom(req))).uid)));
  app.post('/sport-id/redeem',async(req,res)=>res.json(await sportId.redeem((await account(tokenFrom(req))).uid,req.body)));
  app.post('/sport-id/claim',async(req,res)=>{const uid=(await account(tokenFrom(req))).uid,result=await sportId.claim(uid);await afterReferral(uid);res.json(result);});
  app.post('/sport-id/ascent/claim',async(req,res)=>res.json(await sportId.ascentClaim((await account(tokenFrom(req))).uid,req.body)));
 }
 if(matches){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/matches/state',async(req,res)=>res.json(await matches.list(await subject(req))));
  app.post('/matches/mutate',async(req,res)=>res.json(await matches.mutate(await subject(req),req.body)));
  app.get('/matches/invitations',async(req,res)=>res.json(await matches.invitations(await subject(req))));
  app.post('/matches/invitations',async(req,res)=>res.json(await matches.invitation(await subject(req),req.body)));
  app.get('/matches/meetings',async(req,res)=>res.json(await matches.meetings(await subject(req))));
  app.post('/matches/meetings',async(req,res)=>res.json(await matches.meeting(await subject(req),req.body)));
 }
 if(pushDevices){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/notifications/devices/register',async(req,res)=>res.json(await pushDevices.register(await subject(req),req.body)));
  app.post('/notifications/devices/revoke',async(req,res)=>res.json(await pushDevices.revoke(await subject(req),req.body)));
 }
 if(analytics)app.post('/analytics/pulse',async(req,res)=>res.json(await analytics.pulse((await account(tokenFrom(req))).uid,req.body)));
 if(complaints)app.post('/complaints',async(req,res)=>res.json(await complaints.submit((await account(tokenFrom(req))).uid,req.body)));
 if(directChats){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.post('/chats/direct/typing',async(req,res)=>res.json(await directChats.typing(await subject(req),req.body)));
  app.post('/chats/direct/typing-status',async(req,res)=>res.json(await directChats.typingStatus(await subject(req),req.body)));
  app.get('/chats/direct/list',async(req,res)=>res.json(await directChats.list(await subject(req))));
  app.post('/chats/direct/remove',async(req,res)=>res.json(await directChats.remove(await subject(req),req.body)));
  app.post('/chats/direct/send',async(req,res)=>res.json(await directChats.send(await subject(req),req.body)));
  app.post('/chats/direct/read',async(req,res)=>res.json(await directChats.read(await subject(req),req.body)));
  app.post('/chats/direct/unread',async(req,res)=>res.json(await directChats.unread(await subject(req),req.body)));
  app.post('/chats/direct/history',async(req,res)=>res.json(await directChats.history(await subject(req),req.body)));
 }
 if(friends){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/notifications/list',async(req,res)=>{const uid=await subject(req),social=await friends.notifications(uid);const box=rewards?await rewards.notifications(uid):[];res.json({notifications:[...social.notifications,...box].sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()||b.id.localeCompare(a.id)).slice(0,100)});});
  app.post('/notifications/read',async(req,res)=>{const uid=await subject(req);res.json(await (rewards&&typeof req.body?.notificationId==='string'&&req.body.notificationId.startsWith('boxn_')?rewards.readNotification(uid,req.body):friends.readNotification(uid,req.body)));});
  app.get('/friends/list',async(req,res)=>res.json(await friends.list(await subject(req))));
  app.post('/friends/mutate',async(req,res)=>res.json(await friends.mutate(await subject(req),req.body)));
 }
 if(trainings){
  const subject=async req=>(await account(tokenFrom(req))).uid;
  app.get('/trainings/weekly-credits',async(req,res)=>res.json(await trainings.weeklyCredits(await subject(req))));
  app.post('/trainings/home',async(req,res)=>res.json(await trainings.home(await subject(req),req.body)));
  app.post('/trainings/list',async(req,res)=>res.json(await trainings.list(await subject(req),req.body)));
  app.post('/trainings/create',async(req,res)=>res.status(201).json(await trainings.create(await subject(req),req.body)));
  app.post('/trainings/membership',async(req,res)=>res.json(await trainings.membership(await subject(req),req.body)));
  app.post('/trainings/update',async(req,res)=>res.json(await trainings.update(await subject(req),req.body)));
  // Bind to the exact bearer credential only AFTER server-side authentication.
  // Refresh during the 90-second flow requires a new challenge; never trust a body session ID.
  const checkinSubject=async req=>{const token=tokenFrom(req);const {uid}=await account(token);return {uid,sessionDigest:createHash('sha256').update(token).digest('hex')};};
  app.post('/trainings/checkin-challenge',async(req,res)=>{const a=await checkinSubject(req);res.json(await trainings.checkinChallenge(a.uid,req.body,a.sessionDigest));});
  app.post('/trainings/checkin',async(req,res)=>{const a=await checkinSubject(req);res.json(await trainings.checkin(a.uid,req.body,a.sessionDigest));});
  app.post('/trainings/complete',async(req,res)=>res.json(await trainings.complete(await subject(req),req.body)));
  app.post('/trainings/credit',async(req,res)=>res.json(await trainings.credit(await subject(req),req.body)));
  app.post('/trainings/rate',async(req,res)=>res.json(await trainings.rate(await subject(req),req.body)));
  app.post('/trainings/inbox',async(req,res)=>res.json(await trainings.inbox(await subject(req),req.body)));
  app.post('/trainings/report',async(req,res)=>res.json(await trainings.report(await subject(req),req.body)));
  app.post('/trainings/read',async(req,res)=>res.json(await trainings.read(await subject(req),req.body)));
  app.post('/trainings/messages',async(req,res)=>res.json(await trainings.messages(await subject(req),req.body)));
  app.post('/trainings/send-message',async(req,res)=>res.json(await trainings.sendMessage(await subject(req),req.body)));
  app.post('/trainings/cancel',async(req,res)=>res.json(await trainings.cancel(await subject(req),req.body)));
 }
 if(videos){
  const owner=async req=>(await account(tokenFrom(req))).uid;
  app.post('/videos/upload',async(req,res,next)=>{res.locals.videoUid=await owner(req);next();},express.raw({type:'video/mp4',limit:RUSSIAN_MEDIA_LIMITS.video,inflate:false}),async(req,res)=>res.status(201).json(await videos.upload(res.locals.videoUid,req.body,req.get('content-type'))));
  app.post('/videos/story-upload',async(req,res,next)=>{res.locals.videoUid=await owner(req);next();},express.raw({type:'video/mp4',limit:RUSSIAN_MEDIA_LIMITS.video,inflate:false}),async(req,res)=>res.status(201).json(await videos.upload(res.locals.videoUid,req.body,req.get('content-type'),'story-video')));
  app.get('/videos/read/:id',async(req,res)=>{const file=await videos.read(await owner(req),req.params.id);res.type(file.mimeType).send(file.bytes);});
 }
 if(images){
  const owner=async req=>(await account(tokenFrom(req))).uid;
  app.post('/images/upload/:purpose',async(req,res,next)=>{res.locals.imageUid=await owner(req);next();},express.raw({type:['image/jpeg','image/png','image/webp'],limit:IMAGE_MAX_BYTES,inflate:false}),async(req,res)=>res.status(201).json(await images.upload(res.locals.imageUid,req.body,req.get('content-type'),req.params.purpose)));
  app.get('/images/profile',async(req,res)=>res.json(await images.profile(await owner(req))));
  app.post('/images/profile',async(req,res)=>{const uid=await owner(req),result=await images.setProfile(uid,req.body);await afterReferral(uid);res.json(result);});
  app.get('/images/read/:id',async(req,res)=>{const file=await images.read(await owner(req),req.params.id);res.type(file.mimeType).send(file.bytes);});
 }
 if(media&&!policy.production){
  // Private, operator-only test path. Never expose through nginx or PM2.
  const binary=express.raw({type:'*/*',limit:RUSSIAN_MEDIA_LIMITS.video});
  const owner=async req=>(await account(tokenFrom(req))).uid;
  app.post('/media/upload',async(req,res,next)=>{res.locals.mediaUid=await owner(req);next();},binary,async(req,res)=>{
   const uid=res.locals.mediaUid;
   res.status(201).json(await media.upload(uid,req.body,req.get('content-type')));
  });
  app.get('/media/:id',async(req,res)=>{
   const uid=await owner(req);
   const item=await media.read(uid,req.params.id);
   res.type(item.mimeType).send(item.bytes);
  });
 }
 app.use((req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 app.use((error,req,res,next)=>{
  if(res.headersSent)return next(error);
  if(error?.type==='entity.too.large')return res.status(413).json({error:req.path==='/run/personal'?'RUN_BODY_LIMIT':'MEDIA_TOO_LARGE'});
  if(error?.type==='entity.parse.failed')return res.status(400).json({error:'STAGE_INVALID_JSON'});
  if(error?.code==='PRODUCTION_RATE_LIMITED'&&Number.isSafeInteger(error.retryAfter))res.set('Retry-After',String(error.retryAfter));
  const known=allowedErrors.test(error?.code||'')&&[400,401,403,404,409,410,413,415,422,428,429,503].includes(error.status);
  res.status(known?error.status:503).json({error:known?error.code:'STAGE_UNAVAILABLE'});
 });
 return app;
}
