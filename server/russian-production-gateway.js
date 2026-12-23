import express from 'express';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {allowedMethod,anonymousUserRoute,publicAssetUpstream,userBodyKind} from './russian-user-http-contract.js';
import {PRODUCTION_API_PORT,PRODUCTION_GATEWAY_PORT,PRODUCTION_ORIGIN,PRODUCTION_WEBVIEW_ORIGIN,PRODUCTION_API_PREFIX,separateProductionKeys,trustedProductionIngress,productionClientAddress,createProductionBudget} from './russian-production-policy.js';
import {parseReferralLink} from '../shared/referral-links.js';

const upstream='http://127.0.0.1:'+PRODUCTION_API_PORT;
const MiB=1024*1024;
const authPattern=/^Bearer [^\s]{1,8192}$/;
const CSP="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: https://tile.openstreetmap.org; media-src blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const error=(res,status,code)=>res.status(status).json({error:code});
function deadline(res,ms){
 const ctrl=new AbortController(),abort=()=>ctrl.abort(),timer=setTimeout(()=>{abort();if(!res.headersSent&&!res.destroyed)error(res,503,'PRODUCTION_UNAVAILABLE');},ms);
 res.once('close',abort);
 return {ctrl,close(){clearTimeout(timer);res.removeListener('close',abort);}};
}
async function boundedBody(response,limit,ctrl){
 if(!response.body)throw Error('MISSING_RESPONSE');
 const len=response.headers.get('content-length');if(len&&(!/^\d+$/.test(len)||Number(len)>limit)){await response.body.cancel().catch(()=>{});throw Error('RESPONSE_TOO_LARGE');}
 const chunks=[];let size=0;
 const reader=response.body.getReader();
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){ctrl.abort();throw Error('RESPONSE_TOO_LARGE');}chunks.push(Buffer.from(value));}
  return Buffer.concat(chunks,size);
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
function cors(res,origin){
 if(origin===PRODUCTION_WEBVIEW_ORIGIN){res.set({'Access-Control-Allow-Origin':PRODUCTION_WEBVIEW_ORIGIN,'Vary':'Origin'});}
}
function canonicalUiDist(dist){
 if(dist===undefined)return null;
 if(typeof dist!=='string'||!dist)throw Error('PRODUCTION_UI_DIST_REQUIRED');
 const root=resolve(dist),index=readFileSync(resolve(root,'index.html'),'utf8');
 // A legacy or isolated-stage build may never be attached to this gateway.
 if(!index.includes('<meta name="sb78-build-scope" content="migrated-production">')||/migration-android-|private stage/i.test(index))throw Error('PRODUCTION_UI_SCOPE_MISMATCH');
 return root;
}
/** Candidate only. This module never listens, changes DNS or authorizes a
 * deployment. A future reverse proxy must overwrite the two ingress headers;
 * browser-supplied forwarding, key and origin headers are never forwarded. */
export function createRussianProductionGateway(options={}){
 const {productionCandidate,ingressKey,productionKey,dist,fetchImpl=fetch,now=Date.now}=options;
 if(productionCandidate!==true||options.stageKey!==undefined||options.deviceProxyKey!==undefined)throw Error('PRODUCTION_CANDIDATE_CONFIG_REQUIRED');
 separateProductionKeys(ingressKey,productionKey);
 const root=canonicalUiDist(dist);
 const app=express();app.disable('x-powered-by');app.disable('etag');app.set('trust proxy',false);
 const budget=createProductionBudget({secret:ingressKey,now});
 let active=0,large=0,smallImages=0;const clients=new Map();
 function reserve(req,res,isLarge=false,isSmallImage=false){
  const ip=productionClientAddress(res.locals.clientIP),n=clients.get(ip)||0;
  if(active>=24||n>=8||isLarge&&large>=2||isSmallImage&&smallImages>=12){res.set('Retry-After','5');error(res,429,'PRODUCTION_BUSY');return false;}
  active++;if(isLarge)large++;if(isSmallImage)smallImages++;clients.set(ip,n+1);
  let done=false;const release=()=>{if(done)return;done=true;active--;if(isLarge)large--;if(isSmallImage)smallImages--;const left=(clients.get(ip)||1)-1;if(left)clients.set(ip,left);else clients.delete(ip);};
  res.once('finish',release);res.once('close',release);return true;
 }
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':CSP});
  const ip=trustedProductionIngress(req,{port:PRODUCTION_GATEWAY_PORT,header:'x-sb78-ingress-key',key:ingressKey});
  if(!ip||req.get('x-sb78-production-key'))return error(res,404,'NOT_FOUND');
  const origin=req.get('origin');
  const navigation=req.method==='GET'&&(req.path==='/'||req.path==='/invite')&&!origin&&req.get('sec-fetch-mode')==='navigate'&&req.get('sec-fetch-dest')==='document';
  if(origin&&origin!==PRODUCTION_ORIGIN&&origin!==PRODUCTION_WEBVIEW_ORIGIN||req.get('sec-fetch-site')==='cross-site'&&origin!==PRODUCTION_WEBVIEW_ORIGIN&&!publicAssetUpstream(req.path)&&!navigation)return error(res,403,'PRODUCTION_ORIGIN_DENIED');
  res.locals.clientIP=ip;
  next();
 });
 function proxyHeaders(res,extra={}){return {'X-SB78-Production-Key':productionKey,'X-SB78-Client-IP':res.locals.clientIP,...extra};}
 function payBudget(res,path){try{budget.request(res.locals.clientIP,path);return true;}catch(e){if(e?.code!=='PRODUCTION_RATE_LIMITED'){error(res,503,'PRODUCTION_UNAVAILABLE');return false;}res.set('Retry-After',String(e.retryAfter));error(res,429,e.code);return false;}}
 // Only the two reviewed public catalogue/campaign image families can be
 // delivered without an account. No other /media, file or storage proxy.
 app.use(async(req,res,next)=>{
  const path=publicAssetUpstream(req.path);if(!path)return next();
  if(req.method!=='GET'||req.originalUrl!==req.path)return error(res,404,'NOT_FOUND');
  // Public WebP assets are independently capped at 512 KiB, unlike uploads/video.
  // Allow a normal six-image browser burst while retaining global/per-IP budgets.
  if(!payBudget(res,path)||!reserve(req,res,false,true))return;
  res.set('Cross-Origin-Resource-Policy','cross-origin');cors(res,req.get('origin'));
  const d=deadline(res,10000);
  try{
   const r=await fetchImpl(upstream+path,{method:'GET',headers:proxyHeaders(res),signal:d.ctrl.signal,redirect:'error'});
   if(!r.ok||!/^image\/webp(?:;|$)/i.test(r.headers.get('content-type')||'')){await r.body?.cancel().catch(()=>{});return error(res,404,'NOT_FOUND');}
   const bytes=await boundedBody(r,524288,d.ctrl);
   if(!res.destroyed&&!d.ctrl.signal.aborted)res.type('image/webp').send(bytes);
  }catch{if(!res.headersSent&&!res.destroyed)error(res,503,'PRODUCTION_UNAVAILABLE');}
  finally{d.close();}
 });
 app.use(PRODUCTION_API_PREFIX,async(req,res)=>{
  const path=req.path,origin=req.get('origin'),method=req.method;
  if(req.originalUrl!==PRODUCTION_API_PREFIX+path)return error(res,404,'NOT_FOUND');
  cors(res,origin);
  if(method==='OPTIONS'){
   if(origin!==PRODUCTION_WEBVIEW_ORIGIN)return error(res,403,'PRODUCTION_ORIGIN_DENIED');
   const wanted=req.get('access-control-request-method'),headers=(req.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
   if(!allowedMethod(path,wanted)||headers.some(x=>!['authorization','content-type','x-sb78-ui'].includes(x)))return error(res,403,'PRODUCTION_PREFLIGHT_DENIED');
   if(!payBudget(res,'preflight'))return;
   res.set({'Access-Control-Allow-Methods':wanted,'Access-Control-Allow-Headers':'Authorization, Content-Type, X-SB78-UI','Access-Control-Max-Age':'60'});return res.status(204).end();
  }
  if(!allowedMethod(path,method))return error(res,404,'NOT_FOUND');
  if(req.get('x-sb78-ui')!=='1'||method==='POST'&&origin!==PRODUCTION_ORIGIN&&origin!==PRODUCTION_WEBVIEW_ORIGIN)return error(res,403,'PRODUCTION_ORIGIN_DENIED');
  if(!payBudget(res,path))return;
  const authorization=req.get('authorization')||'',mime=req.get('content-type')||'',kind=userBodyKind(path,method);
  if(!anonymousUserRoute(path)&&!authPattern.test(authorization)||authorization&&!authPattern.test(authorization))return error(res,401,'STAGE_AUTH_REQUIRED');
  if(kind&&(kind==='video'?mime!=='video/mp4':kind==='image'?!['image/jpeg','image/png','image/webp'].includes(mime):mime!=='application/json'))return error(res,415,'MEDIA_UNSUPPORTED_TYPE');
  // Treat private video reads and large request bodies as expensive too.
  const isLarge=kind==='video'||kind==='image'||kind==='track'||path.includes('/videos/')||path.includes('/campaign-videos/');
  if(!reserve(req,res,isLarge))return;
  const d=deadline(res,isLarge?140000:35000);
  try{
   if(kind)await new Promise((ok,bad)=>express.raw({type:()=>true,limit:kind==='video'?25*MiB:kind==='image'?10*MiB:kind==='track'?2*MiB:16*1024,inflate:false})(req,res,e=>e?bad(e):ok()));
   if(d.ctrl.signal.aborted||res.destroyed)return;
   const headers=proxyHeaders(res,{...(authorization?{Authorization:authorization}:{}),...(kind?{'Content-Type':mime}:{})});
   const r=await fetchImpl(upstream+path,{method,headers,...(kind?{body:req.body}:{}),signal:d.ctrl.signal,redirect:'error'});
   if(r.status>=300&&r.status<400){await r.body?.cancel().catch(()=>{});return error(res,502,'PRODUCTION_UPSTREAM_INVALID');}
   const type=r.headers.get('content-type')||'',rtf=path==='/business/contracts/download'&&method==='POST'&&r.ok&&/^application\/rtf(?:;|$)/i.test(type);
   if(!(rtf||/^(application\/json|image\/jpeg|image\/webp|video\/mp4)(?:;|$)/i.test(type))){await r.body?.cancel().catch(()=>{});return error(res,502,'PRODUCTION_UPSTREAM_INVALID');}
   const maximum=rtf?MiB:type.startsWith('application/json')?8*MiB:type.startsWith('video/mp4')?25*MiB:10*MiB;
   const bytes=await boundedBody(r,maximum,d.ctrl);
   if(!d.ctrl.signal.aborted&&!res.destroyed){
    const retry=r.headers.get('retry-after');if(r.status===429&&retry&&/^\d{1,5}$/.test(retry))res.set('Retry-After',retry);
    if(rtf)res.set('Content-Disposition','attachment; filename="sportbuddy-contract.rtf"');
    res.status(r.status).type(type).send(bytes);
   }
  }catch(e){if(!res.headersSent&&!res.destroyed)error(res,e?.status===413?413:e?.status===415?415:503,e?.status===413?'MEDIA_TOO_LARGE':e?.status===415?'MEDIA_UNSUPPORTED_TYPE':'PRODUCTION_UNAVAILABLE');}
  finally{d.close();}
 });
 // Health is deliberately not exposed through the public HTTP contract.
 if(root){
  app.get(/^\/invite$/,(req,res)=>{
   if(req.originalUrl!=='/invite'&&!parseReferralLink(PRODUCTION_ORIGIN+req.originalUrl,{scope:'public'}))return error(res,404,'NOT_FOUND');
   res.sendFile(resolve(root,'index.html'));
  });
  // Express static only exposes files from the verified separate UI build.
  app.use(express.static(root,{index:'index.html',dotfiles:'deny',redirect:false,fallthrough:false,cacheControl:false}));
 }
 app.use((_req,res)=>error(res,404,'NOT_FOUND'));
 app.use((e,_req,res,next)=>{if(res.headersSent)return next(e);error(res,e?.status===404?404:503,e?.status===404?'NOT_FOUND':'PRODUCTION_UNAVAILABLE');});
 return app;
}
