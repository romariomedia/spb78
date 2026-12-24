import express from 'express';
import {timingSafeEqual} from 'node:crypto';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const tokenFrom=req=>{
 const match=/^Bearer ([a-f0-9]{64})$/.exec(req.get('authorization')||'');
 if(!match)throw fail('ADMIN_ACCESS_DENIED',401);
 return match[1];
};
const errors=new Set([400,401,403,404,409,410,413,429,503]);
/** Separate loopback-only administrator stage. Never mount on the user API. */
export function createRussianAdminStageApp({auth,verification,evidence,premium,rewards,finance,npd,business,businessCrm,partners,partnerAds,partnerOnboarding,partnerMedia,partnerDraftInventory,campaignImages,campaignVideos,campaignMediaHistory,places,events,catalogPhotos,officialTrainings,uiControls,appHome,sportsCatalog,appLimits,checkoutAdmin,moderation,complaints,analytics,storageMonitoring,systemDiagnostics,referrals,ascent,stageKey,now=Date.now}={}){
 if(!auth||!verification||typeof stageKey!=='string'||!/^[a-f0-9]{64}$/.test(stageKey))throw fail('ADMIN_STAGE_CONFIG_REQUIRED',503);
 const key=Buffer.from(stageKey),app=express();
 app.disable('x-powered-by');app.set('trust proxy',false);
 let windowStart=now(),attempts=0;
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff'});
  const supplied=Buffer.from(req.get('x-sb78-admin-stage-key')||'');
  if(supplied.length!==key.length||!timingSafeEqual(supplied,key))return res.status(404).json({error:'NOT_FOUND'});
  if(req.get('origin')||req.get('forwarded')||req.get('x-forwarded-for')||req.get('x-forwarded-host')||req.get('x-forwarded-proto'))return res.status(403).json({error:'ADMIN_STAGE_LOCAL_ONLY'});
  if(now()-windowStart>=60000){windowStart=now();attempts=0;}
  if(++attempts>60)return res.status(429).json({error:'ADMIN_STAGE_RATE_LIMITED'});
  next();
 });
 if(catalogPhotos){
  let uploading=false;
  app.post(['/catalog/photos/upload','/events/poster/upload'],async(req,res,next)=>{await auth.requireAdmin(tokenFrom(req));if(req.path==='/events/poster/upload'&&!events)throw fail('ADMIN_STAGE_UNAVAILABLE',503);if(!['image/jpeg','image/png','image/webp'].includes(req.get('content-type')))throw fail('ADMIN_INVALID_INPUT',400);if(uploading)throw fail('ADMIN_STAGE_RATE_LIMITED',429);uploading=true;let done=false;const release=()=>{if(!done){done=true;uploading=false;}};res.once('finish',release);res.once('close',release);next();},express.raw({type:()=>true,limit:'10mb',inflate:false}),async(req,res)=>res.json(await catalogPhotos.upload(tokenFrom(req),req.body,req.get('content-type'),{eventPoster:req.path==='/events/poster/upload'})));
 }
 if(campaignImages){
  let uploadingCampaignImage=false;
  app.post('/partners/campaign-images/upload/:id',async(req,res,next)=>{
   await auth.requireAdmin(tokenFrom(req));
   if(!['image/jpeg','image/png','image/webp'].includes(req.get('content-type')))throw fail('ADMIN_INVALID_INPUT',400);
   if(uploadingCampaignImage)throw fail('ADMIN_STAGE_RATE_LIMITED',429);uploadingCampaignImage=true;
   let released=false;const release=()=>{if(!released){released=true;uploadingCampaignImage=false;}};res.once('finish',release);res.once('close',release);next();
  },express.raw({type:()=>true,limit:'10mb',inflate:false}),async(req,res)=>res.status(201).json(await campaignImages.upload(tokenFrom(req),req.params.id,req.body,req.get('content-type'))));
 }
 if(campaignVideos){
  let uploadingCampaignVideo=false;
  app.post('/partners/campaign-videos/upload/:id',async(req,res,next)=>{
   await auth.requireAdmin(tokenFrom(req));if(req.get('content-type')!=='video/mp4')throw fail('ADMIN_INVALID_INPUT',400);
   if(uploadingCampaignVideo)throw fail('ADMIN_STAGE_RATE_LIMITED',429);uploadingCampaignVideo=true;
   const release=()=>{uploadingCampaignVideo=false;res.removeListener('finish',release);res.removeListener('close',release);};res.once('finish',release);res.once('close',release);next();
  },express.raw({type:()=>true,limit:'25mb',inflate:false}),async(req,res)=>res.status(201).json(await campaignVideos.upload(tokenFrom(req),req.params.id,req.body,req.get('content-type'))));
 }
 app.use(express.json({limit:'16kb',strict:true}));
 if(campaignVideos){
  app.post('/partners/campaign-videos/list',async(req,res)=>res.json(await campaignVideos.list(tokenFrom(req),req.body?.campaignId)));
  app.post('/partners/campaign-videos/select',async(req,res)=>res.json(await campaignVideos.select(tokenFrom(req),req.body?.campaignId,req.body?.id)));
  app.post('/partners/campaign-videos/archive-status',async(req,res)=>res.json(await campaignVideos.archiveStatus(tokenFrom(req),req.body?.campaignId)));
  app.post('/partners/campaign-videos/confirm-archive',async(req,res)=>res.json(await campaignVideos.confirmArchive(tokenFrom(req),req.body)));
  app.post('/partners/campaign-videos/summary',async(req,res)=>res.json(await campaignVideos.summary(tokenFrom(req))));
  app.post('/partners/campaign-videos/preview',async(req,res)=>res.type('video/mp4').send(await campaignVideos.preview(tokenFrom(req),req.body?.campaignId,req.body?.id)));
 }
 if(campaignMediaHistory)app.post('/partners/campaign-media/retirement-history',async(req,res)=>res.json(await campaignMediaHistory.list(tokenFrom(req),req.body)));
 if(campaignImages){
  app.post('/partners/campaign-images/list',async(req,res)=>res.json(await campaignImages.list(tokenFrom(req),req.body?.campaignId)));
  app.post('/partners/campaign-images/cover',async(req,res)=>res.json(await campaignImages.selectCover(tokenFrom(req),req.body?.campaignId,req.body?.id)));
  app.post('/partners/campaign-images/archive-status',async(req,res)=>res.json(await campaignImages.archiveStatus(tokenFrom(req),req.body?.campaignId)));
  app.post('/partners/campaign-images/confirm-archive',async(req,res)=>res.json(await campaignImages.confirmArchive(tokenFrom(req),req.body)));
  app.post('/partners/campaign-images/retirement-history',async(req,res)=>res.json(await campaignImages.retirementHistory(tokenFrom(req),req.body)));
  app.post('/partners/campaign-images/summary',async(req,res)=>res.json(await campaignImages.summary(tokenFrom(req))));
  app.post('/partners/campaign-images/preview',async(req,res)=>res.type('image/webp').send(await campaignImages.preview(tokenFrom(req),req.body?.campaignId,req.body?.id)));
 }
 if(catalogPhotos)app.post('/catalog/photos/preview',async(req,res)=>res.type('image/webp').send(await catalogPhotos.preview(tokenFrom(req),req.body?.id)));
 app.get('/health',(req,res)=>res.json({status:'ok',stage:'russian-admin',production:false}));
 app.post('/auth/request-otp',async(req,res)=>{
  const result=await auth.requestOtp(req.body);
  res.status(result.status).json(result.status===200?{expiresAt:result.payload.expiresAt,retryAfterSeconds:result.payload.retryAfterSeconds}:{error:result.payload.error});
 });
 app.post('/auth/verify-otp',async(req,res)=>{
  const result=await auth.verifyOtp(req.body);
  res.status(result.status).json(result.status===200?{sessionId:result.payload.sessionId,expiresAt:result.payload.expiresAt}:{error:result.payload.error});
 });
 app.get('/auth/session',async(req,res)=>{
  const session=await auth.requireAdmin(tokenFrom(req));
  res.json({authorized:true,email:session.email,expiresAt:session.expiresAt});
 });
 app.post('/auth/revoke',async(req,res)=>res.json(await auth.revoke(tokenFrom(req))));
 app.post('/verification/list',async(req,res)=>res.json(await verification.list(tokenFrom(req),req.body)));
 app.post('/verification/review',async(req,res)=>res.json(await verification.review(tokenFrom(req),req.body)));
 if(evidence)app.post('/verification/evidence',async(req,res)=>{
  const item=await evidence.readForAdmin(tokenFrom(req),req.body);
  res.set('Content-Disposition','attachment; filename="sport-verification.jpg"');
  res.type(item.mimeType).send(item.bytes);
 });
 if(systemDiagnostics)app.get('/diagnostics/dashboard',async(req,res)=>res.json(await systemDiagnostics.dashboard(tokenFrom(req))));
 if(storageMonitoring)app.get('/storage/dashboard',async(req,res)=>res.json(await storageMonitoring.dashboard(tokenFrom(req))));
 if(checkoutAdmin){
  app.get('/checkout/settings',async(req,res)=>res.json(await checkoutAdmin.get(tokenFrom(req))));
  app.post('/checkout/settings',async(req,res)=>res.json(await checkoutAdmin.save(tokenFrom(req),req.body)));
 }
 if(appLimits){
  app.get('/app-limits',async(req,res)=>res.json(await appLimits.get(tokenFrom(req))));
  app.post('/app-limits',async(req,res)=>res.json(await appLimits.save(tokenFrom(req),req.body)));
 }
 if(sportsCatalog){
  app.get('/app-sports',async(req,res)=>res.json(await sportsCatalog.get(tokenFrom(req))));
  app.post('/app-sports',async(req,res)=>res.json(await sportsCatalog.save(tokenFrom(req),req.body)));
 }
 if(appHome){
  app.get('/app-home',async(req,res)=>res.json(await appHome.get(tokenFrom(req))));
  app.post('/app-home',async(req,res)=>res.json(await appHome.save(tokenFrom(req),req.body)));
 }
 if(uiControls){
  app.get('/app-controls',async(req,res)=>res.json(await uiControls.get(tokenFrom(req))));
  app.post('/app-controls',async(req,res)=>res.json(await uiControls.save(tokenFrom(req),req.body)));
 }
 if(officialTrainings){
  app.post('/official-trainings/list',async(req,res)=>res.json(await officialTrainings.list(tokenFrom(req),req.body)));
  app.post('/official-trainings/create',async(req,res)=>res.json(await officialTrainings.create(tokenFrom(req),req.body)));
  app.post('/official-trainings/update',async(req,res)=>res.json(await officialTrainings.update(tokenFrom(req),req.body)));
  app.post('/official-trainings/action',async(req,res)=>res.json(await officialTrainings.action(tokenFrom(req),req.body)));
 }
 if(analytics)app.get('/analytics/dashboard',async(req,res)=>res.json(await analytics.dashboard(tokenFrom(req))));
 if(complaints){
  app.post('/reports/list',async(req,res)=>res.json(await complaints.list(tokenFrom(req),req.body)));
  app.post('/reports/detail',async(req,res)=>res.json(await complaints.detail(tokenFrom(req),req.body)));
  app.post('/reports/moderate-message',async(req,res)=>res.json(await complaints.moderateMessage(tokenFrom(req),req.body)));
  app.post('/reports/review',async(req,res)=>res.json(await complaints.review(tokenFrom(req),req.body)));
 }
 if(moderation){
  app.post('/moderation/users',async(req,res)=>res.json(await moderation.users(tokenFrom(req),req.body)));
  app.post('/moderation/suspension',async(req,res)=>res.json(await moderation.setSuspension(tokenFrom(req),req.body)));
  app.post('/moderation/posts',async(req,res)=>res.json(await moderation.posts(tokenFrom(req),req.body)));
  app.post('/moderation/post-visibility',async(req,res)=>res.json(await moderation.setPostHidden(tokenFrom(req),req.body)));
 }
 if(partnerOnboarding){
  app.post('/partners/applications/list',async(req,res)=>res.json(await partnerOnboarding.list(tokenFrom(req),req.body)));
  app.post('/partners/applications/review',async(req,res)=>res.json(await partnerOnboarding.review(tokenFrom(req),req.body)));
 }
 if(partnerAds){
  app.post('/partners/ad-requests/list',async(req,res)=>res.json(await partnerAds.list(tokenFrom(req),req.body)));
  app.post('/partners/ad-requests/review',async(req,res)=>res.json(await partnerAds.review(tokenFrom(req),req.body)));
 }
 if(partnerDraftInventory){app.post('/partners/draft-media/summary',async(req,res)=>res.json(await partnerDraftInventory.summary(tokenFrom(req))));app.post('/partners/draft-media/list',async(req,res)=>res.json(await partnerDraftInventory.list(tokenFrom(req),req.body)));}
 if(partnerMedia)app.post('/partners/media-inventory',async(req,res)=>res.json(await partnerMedia.list(tokenFrom(req),req.body)));
 if(partners)app.post('/partners/list',async(req,res)=>res.json(await partners.list(tokenFrom(req),req.body)));
 if(events){
  app.post('/events/list',async(req,res)=>res.json(await events.list(tokenFrom(req),req.body)));
  app.post('/events/mutate',async(req,res)=>res.json(await events.mutate(tokenFrom(req),req.body)));
 }
 if(places){
  app.post('/places/list',async(req,res)=>res.json(await places.list(tokenFrom(req),req.body)));
  app.post('/places/mutate',async(req,res)=>res.json(await places.mutate(tokenFrom(req),req.body)));
 }
 if(businessCrm)app.post('/business/crm',async(req,res)=>res.json(await businessCrm.list(tokenFrom(req),req.body)));
 if(business){
  app.get('/business/settings',async(req,res)=>res.json(await business.settings(tokenFrom(req))));
  app.post('/business/settings',async(req,res)=>res.json(await business.setEnabled(tokenFrom(req),req.body)));
  app.post('/business/prices',async(req,res)=>res.json(await business.prices(tokenFrom(req),req.body)));
  app.post('/business/register',async(req,res)=>res.json(await business.register(tokenFrom(req),req.body)));
  app.post('/business/mutate',async(req,res)=>res.json(await business.mutate(tokenFrom(req),req.body)));
 }
 if(ascent){
  app.get('/ascent/state',async(req,res)=>res.json(await ascent.state(tokenFrom(req))));
  app.post('/ascent/list',async(req,res)=>res.json(await ascent.list(tokenFrom(req),req.body)));
  app.post('/ascent/settings',async(req,res)=>res.json(await ascent.setEnabled(tokenFrom(req),req.body)));
  app.post('/ascent/merch',async(req,res)=>res.json(await ascent.setMerch(tokenFrom(req),req.body)));
 }
 if(rewards){
  app.get('/presentation',async(req,res)=>res.json(await rewards.presentation(tokenFrom(req))));
  app.post('/presentation',async(req,res)=>res.json(await rewards.publishPresentation(tokenFrom(req),req.body)));
  app.post('/rewards/integrity/list',async(req,res)=>res.json(await rewards.listTrainingIntegrity(tokenFrom(req),req.body)));
  app.post('/rewards/integrity/review',async(req,res)=>res.json(await rewards.reviewTrainingIntegrity(tokenFrom(req),req.body)));
  app.post('/rewards/partner-quality/list',async(req,res)=>res.json(await rewards.listPartnerQuality(tokenFrom(req),req.body)));
  app.post('/rewards/partner-quality/update',async(req,res)=>res.json(await rewards.setPartnerControl(tokenFrom(req),req.body)));
  app.post('/rewards/analytics',async(req,res)=>res.json(await rewards.analytics(tokenFrom(req),req.body)));
  app.get('/rewards/state',async(req,res)=>res.json(await rewards.state(tokenFrom(req))));
  app.post('/rewards/policy',async(req,res)=>res.json(await rewards.savePolicy(tokenFrom(req),req.body)));
  app.post('/rewards/settings',async(req,res)=>res.json(await rewards.setEnabled(tokenFrom(req),req.body)));
  app.post('/rewards/fulfillment/list',async(req,res)=>res.json(await rewards.listFulfillment(tokenFrom(req),req.body)));
  app.post('/rewards/fulfillment/update',async(req,res)=>res.json(await rewards.updateFulfillment(tokenFrom(req),req.body)));
  app.post('/rewards/stock/list',async(req,res)=>res.json(await rewards.listStock(tokenFrom(req),req.body)));
  app.post('/rewards/stock/review',async(req,res)=>res.json(await rewards.reviewStock(tokenFrom(req),req.body)));
  app.post('/rewards/stock/withdraw',async(req,res)=>res.json(await rewards.withdrawStock(tokenFrom(req),req.body)));
  app.post('/rewards/stock',async(req,res)=>res.json(await rewards.addStock(tokenFrom(req),req.body)));
  app.post('/rewards/promo',async(req,res)=>res.json(await rewards.issuePromo(tokenFrom(req),req.body)));
 }
 if(npd){
  app.post('/finance/npd/list',async(req,res)=>res.json(await npd.list(tokenFrom(req),req.body)));
  app.post('/finance/npd/record',async(req,res)=>res.json(await npd.record(tokenFrom(req),req.body)));
 }
 if(finance){
  app.post('/finance/dashboard',async(req,res)=>res.json(await finance.dashboard(tokenFrom(req),req.body)));
  app.post('/finance/reviews',async(req,res)=>res.json(await finance.listReviews(tokenFrom(req),req.body)));
  app.post('/finance/costs',async(req,res)=>res.json(await finance.listCosts(tokenFrom(req),req.body)));
  app.post('/finance/costs/record',async(req,res)=>res.json(await finance.recordCost(tokenFrom(req),req.body)));
 }
 if(referrals){
  app.get('/referrals/settings',async(req,res)=>res.json(await referrals.dashboard(tokenFrom(req))));
  app.post('/referrals/settings',async(req,res)=>res.json(await referrals.update(tokenFrom(req),req.body)));
  app.post('/referrals/applications',async(req,res)=>res.json(await referrals.applications(tokenFrom(req),req.body)));
  app.post('/referrals/review',async(req,res)=>res.json(await referrals.review(tokenFrom(req),req.body)));
  app.get('/referrals/simulations',async(req,res)=>res.json(await referrals.simulations(tokenFrom(req))));
  app.post('/referrals/simulations',async(req,res)=>res.json(await referrals.simulate(tokenFrom(req),req.body)));
  app.post('/referrals/simulation-refund',async(req,res)=>res.json(await referrals.simulateRefund(tokenFrom(req),req.body)));
 }
 if(premium){
  app.get('/premium/prices',async(req,res)=>res.json(await premium.prices(tokenFrom(req))));
  app.post('/premium/prices',async(req,res)=>res.json(await premium.updatePrices(tokenFrom(req),req.body)));
  app.post('/premium/grant',async(req,res)=>res.json(await premium.grant(tokenFrom(req),req.body)));
 }
 app.use((req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  if(err?.type==='entity.too.large')return res.status(413).json({error:'ADMIN_STAGE_PAYLOAD_TOO_LARGE'});
  if(err?.type==='entity.parse.failed')return res.status(400).json({error:'ADMIN_STAGE_INVALID_JSON'});
  const known=typeof err?.code==='string'&&/^ADMIN_[A-Z_]+$/.test(err.code)&&errors.has(err.status);
  res.status(known?err.status:503).json({error:known?err.code:'ADMIN_STAGE_UNAVAILABLE'});
 });
 return app;
}
