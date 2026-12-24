import express from 'express';
import {resolve} from 'node:path';
const host='127.0.0.1:3014',origin='http://'+host,upstream='http://127.0.0.1:3012';
const gets=new Set(['/checkout/settings','/app-limits','/app-sports','/app-home','/app-controls','/presentation','/auth/session','/analytics/dashboard','/storage/dashboard','/diagnostics/dashboard','/business/settings','/rewards/state','/premium/prices','/referrals/settings','/referrals/simulations','/ascent/state']);
const posts=new Set(['/checkout/settings','/app-limits','/app-sports','/app-home','/app-controls','/presentation',
 '/auth/request-otp','/auth/verify-otp','/auth/revoke',
 '/verification/list','/verification/review','/verification/evidence',
 '/reports/list','/reports/detail','/reports/moderate-message','/reports/review',
 '/official-trainings/list','/official-trainings/create','/official-trainings/update','/official-trainings/action',
 '/moderation/users','/moderation/suspension','/moderation/posts','/moderation/post-visibility',
 '/partners/list','/partners/applications/list','/partners/applications/review','/partners/ad-requests/list','/partners/ad-requests/review','/partners/media-inventory','/partners/draft-media/summary','/partners/draft-media/list','/partners/campaign-media/retirement-history',
 '/partners/campaign-images/list','/partners/campaign-images/cover','/partners/campaign-images/archive-status','/partners/campaign-images/confirm-archive','/partners/campaign-images/retirement-history','/partners/campaign-images/summary','/partners/campaign-images/preview',
 '/partners/campaign-videos/list','/partners/campaign-videos/select','/partners/campaign-videos/archive-status','/partners/campaign-videos/confirm-archive','/partners/campaign-videos/summary','/partners/campaign-videos/preview',
 '/places/list','/places/mutate','/events/list','/events/mutate','/catalog/photos/preview','/business/crm','/business/settings','/business/prices','/business/register','/business/mutate',
 '/ascent/list','/ascent/settings','/ascent/merch',
 '/rewards/integrity/list','/rewards/integrity/review','/rewards/partner-quality/list','/rewards/partner-quality/update','/rewards/analytics','/rewards/settings','/rewards/policy','/rewards/stock','/rewards/stock/list','/rewards/stock/withdraw','/rewards/stock/review','/rewards/fulfillment/list','/rewards/fulfillment/update','/rewards/promo','/premium/prices','/referrals/settings','/referrals/applications','/referrals/review','/referrals/simulations','/referrals/simulation-refund','/premium/grant','/finance/dashboard','/finance/reviews','/finance/costs','/finance/costs/record','/finance/npd/list','/finance/npd/record'
]);
const login=new Set(['/auth/request-otp','/auth/verify-otp']);
const photoUpload=/^\/partners\/campaign-images\/upload\/[A-Za-z0-9_-]{1,180}$/;
const videoUpload=/^\/partners\/campaign-videos\/upload\/[A-Za-z0-9_-]{1,180}$/;
const previewTypes=new Map([['/verification/evidence','image/jpeg'],['/catalog/photos/preview','image/webp'],['/partners/campaign-images/preview','image/webp'],['/partners/campaign-videos/preview','video/mp4']]);
const forwarded=['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto','x-forwarded-port','x-real-ip'];
export function createRussianAdminUiGateway({stageKey,dist,catalogDist,fetchImpl=fetch}={}){
 if(typeof stageKey!=='string'||!/^[a-f0-9]{64}$/.test(stageKey))throw Error('ADMIN_UI_KEY_REQUIRED');
 const app=express();app.disable('x-powered-by');app.disable('etag');app.set('trust proxy',false);
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; media-src blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
  if(req.get('host')!==host||forwarded.some(h=>req.get(h)!==undefined)||(req.get('origin')!==undefined&&req.get('origin')!==origin)||req.get('sec-fetch-site')==='cross-site')return res.status(403).json({error:'ADMIN_UI_LOCAL_ONLY'});
  next();
 });
 app.get('/health',(req,res)=>res.json({status:'ok',stage:'russian-admin-ui',production:false}));
 let uploading=false,active=0;
 app.use('/admin-stage-api',async(req,res)=>{
  const path=req.path,method=req.method,mime=req.get('content-type')||'';
  if(req.get('x-sb78-admin-ui')!=='1'||req.originalUrl.includes('?')||req.get('x-sb78-admin-stage-key')!==undefined||req.get('x-sb78-stage-key')!==undefined)return res.status(403).json({error:'ADMIN_UI_LOCAL_ONLY'});
  const video=method==='POST'&&videoUpload.test(path),photo=method==='POST'&&(photoUpload.test(path)||(path==='/catalog/photos/upload'||path==='/events/poster/upload')),binary=video||photo;
  if(!(method==='GET'&&gets.has(path)||method==='POST'&&(posts.has(path)||binary)))return res.status(404).json({error:'NOT_FOUND'});
  const bearer=req.get('authorization')||'';
  if(!login.has(path)&&!/^Bearer [a-f0-9]{64}$/.test(bearer))return res.status(401).json({error:'ADMIN_ACCESS_DENIED'});
  if(login.has(path)&&bearer)return res.status(400).json({error:'ADMIN_INVALID_INPUT'});
  if(method==='POST'&&(video?mime!=='video/mp4':photo?!['image/jpeg','image/png','image/webp'].includes(mime):mime!=='application/json'))return res.status(415).json({error:'ADMIN_INVALID_INPUT'});
  if(active>=4||binary&&uploading)return res.status(429).json({error:'ADMIN_STAGE_RATE_LIMITED'});
  active++;if(binary)uploading=true;
  const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(()=>{abort();if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'ADMIN_UI_UNAVAILABLE'});},video?140000:35000);res.once('close',abort);
  try{
   if(method==='POST')await new Promise((ok,bad)=>express.raw({type:()=>true,limit:video?25*1024*1024:photo?10*1024*1024:16*1024,inflate:false})(req,res,e=>e?bad(e):ok()));
   if(controller.signal.aborted)return;
   const headers={'X-SB78-Admin-Stage-Key':stageKey,...(bearer?{Authorization:bearer}:{}),...(method==='POST'?{'Content-Type':mime}:{})};
   const response=await fetchImpl(upstream+path,{method,headers,...(method==='POST'?{body:req.body}:{}),signal:controller.signal,redirect:'error'});
   const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),expected=response.ok?(previewTypes.get(path)||'application/json'):'application/json';
   if(type!==expected||!response.body){abort();return res.status(502).json({error:'ADMIN_UI_UPSTREAM_INVALID'});}
   const maximum=type==='video/mp4'?8388608:type==='image/webp'?524288:type==='image/jpeg'?10*1024*1024:2*1024*1024;
   const declared=response.headers.get('content-length');if(declared!==null&&Number(declared)>maximum){abort();return res.status(502).json({error:'ADMIN_UI_UPSTREAM_INVALID'});}
   let size=0;const chunks=[];for await(const part of response.body){size+=part.byteLength;if(size>maximum){abort();throw Error('RESPONSE_TOO_LARGE');}chunks.push(Buffer.from(part));}
   if(!controller.signal.aborted)res.status(response.status).type(type).send(Buffer.concat(chunks,size));
  }catch(e){if(!res.headersSent&&!res.destroyed)res.status(e?.status===413?413:503).json({error:e?.status===413?'ADMIN_STAGE_PAYLOAD_TOO_LARGE':'ADMIN_UI_UNAVAILABLE'});}
  finally{clearTimeout(timer);res.removeListener('close',abort);if(binary)uploading=false;active--;}
 });
 // Reuse only public catalogue artwork from the separately built user stage.
 // Never serve its HTML, JS, private asset routes or arbitrary directories.
 if(catalogDist)for(const directory of ['venues','venue-covers','catalog-photos','leisure','media/massage']){
  app.use('/'+directory,(req,res,next)=>{
   if(!/\.(?:webp|jpg|jpeg|png|svg)$/i.test(req.path))return res.status(404).end();
   next();
  },express.static(resolve(catalogDist,directory),{index:false,dotfiles:'deny',redirect:false,fallthrough:false,cacheControl:false}));
 }
 if(dist)app.use(express.static(dist,{index:'index.html',dotfiles:'deny',redirect:false,fallthrough:false,cacheControl:false}));
 app.use((_req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 return app;
}
