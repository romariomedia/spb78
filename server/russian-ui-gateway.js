import {resolve} from 'node:path';
import express from 'express';
import {timingSafeEqual} from 'node:crypto';
import {DEVICE_WEBVIEW_ORIGIN,DEVICE_TEST_PROXY_PORT,devicePublicImagePath} from '../shared/russian-device-test.js';
const port=3013,host='127.0.0.1:'+port,origin='http://'+host;
const upstream='http://127.0.0.1:3011';
import {allowedMethod,anonymousUserRoute,partnerVideoUpload,partnerUpload,uploads} from './russian-user-http-contract.js';
const nativeDenied=new Set(['/notifications/devices/register','/notifications/devices/revoke']);
export function createRussianUiGateway({stageKey,dist,fetchImpl=fetch,deviceProxyKey}={}){
 const native=deviceProxyKey!==undefined;
 if(native&&(typeof deviceProxyKey!=='string'||!/^[a-f0-9]{64}$/i.test(deviceProxyKey)||typeof stageKey!=='string'||deviceProxyKey.toLowerCase()===stageKey.toLowerCase()||dist))throw Error('DEVICE_PROXY_CONFIG_INVALID');
 const proxyKey=native?Buffer.from(deviceProxyKey):null;let activeNative=0;
 if(typeof stageKey!=='string'||!/^[a-f0-9]{64}$/i.test(stageKey))throw Error('STAGE_UI_KEY_REQUIRED');
 const app=express();app.disable('x-powered-by');app.disable('etag');app.set('trust proxy',false);
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: https://tile.openstreetmap.org; media-src blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
  if(native){
   const supplied=Buffer.from(req.get('x-sb78-device-proxy-key')||'');
   if(req.socket.remoteAddress!=='127.0.0.1'||req.get('host')!=='127.0.0.1:'+DEVICE_TEST_PROXY_PORT||supplied.length!==proxyKey.length||!timingSafeEqual(supplied,proxyKey)||req.get('x-forwarded-for')||req.get('x-forwarded-host')||req.get('forwarded')||req.get('x-sb78-stage-key')||req.originalUrl.includes('?')||req.originalUrl!==req.path)return res.status(403).json({error:'DEVICE_TEST_PRIVATE_ONLY'});
   const publicImage=devicePublicImagePath(req.path)&&req.method==='GET';
   const api=req.path.startsWith('/stage-api/'),path=api?req.path.slice('/stage-api'.length):'';
   if(!publicImage&&!api)return res.status(404).json({error:'NOT_FOUND'});
   const callerOrigin=req.get('origin');
   if(publicImage){if(callerOrigin&&callerOrigin!==DEVICE_WEBVIEW_ORIGIN)return res.status(403).end();res.set('Cross-Origin-Resource-Policy','cross-origin');}
   else if(callerOrigin!==DEVICE_WEBVIEW_ORIGIN)return res.status(403).json({error:'DEVICE_ORIGIN_DENIED'});
   if(callerOrigin===DEVICE_WEBVIEW_ORIGIN)res.set({'Access-Control-Allow-Origin':DEVICE_WEBVIEW_ORIGIN,'Vary':'Origin'});
   if(api){
    const method=req.method==='OPTIONS'?req.get('access-control-request-method'):req.method;
    if(nativeDenied.has(path)||!allowedMethod(path,method))return res.status(404).json({error:'NOT_FOUND'});
    if(req.method==='OPTIONS'){
     const requested=(req.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
     if(requested.some(x=>!['authorization','content-type','x-sb78-ui'].includes(x)))return res.status(403).end();
     res.set({'Access-Control-Allow-Methods':method,'Access-Control-Allow-Headers':'Authorization, Content-Type, X-SB78-UI','Access-Control-Max-Age':'60'});return res.status(204).end();
    }
   }
   if(activeNative>=4)return res.status(429).json({error:'DEVICE_TEST_BUSY'});
   activeNative++;let done=false;const release=()=>{if(!done){done=true;activeNative--;}};res.once('finish',release);res.once('close',release);
   return next();
  }
  if(req.get('host')!==host||req.get('x-forwarded-for')||req.get('x-forwarded-host')||req.get('forwarded')||(req.get('origin')&&req.get('origin')!==origin)||req.get('sec-fetch-site')==='cross-site')return res.status(403).json({error:'STAGE_UI_LOCAL_ONLY'});
  next();
 });
 app.get('/health',(req,res)=>res.json({status:'ok',stage:'russian-user-ui',production:false}));
 app.get(/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/,async(req,res)=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000),abort=()=>ctrl.abort();res.once('close',abort);
  try{const r=await fetchImpl(upstream+'/catalog/photos/'+req.params[0],{headers:{'X-SB78-Stage-Key':stageKey},signal:ctrl.signal,redirect:'error'});
   if(!r.ok||!/^image\/webp(?:;|$)/i.test(r.headers.get('content-type')||'')||!r.body)return res.status(404).end();
   let size=0;const chunks=[];for await(const part of r.body){size+=part.byteLength;if(size>524288){ctrl.abort();return res.status(502).end();}chunks.push(Buffer.from(part));}
   if(!ctrl.signal.aborted)res.type('image/webp').send(Buffer.concat(chunks,size));
  }catch{if(!res.headersSent&&!res.destroyed)res.status(503).end();}finally{clearTimeout(timer);res.removeListener('close',abort);}
 });
 app.get(/^\/campaign-images\/([A-Za-z0-9_-]{1,180})\/([a-f0-9]{64})\.webp$/,async(req,res)=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000),abort=()=>ctrl.abort();res.once('close',abort);
  try{const r=await fetchImpl(upstream+'/partners/campaign-images/'+req.params[0]+'/'+req.params[1],{headers:{'X-SB78-Stage-Key':stageKey},signal:ctrl.signal,redirect:'error'});
   if(!r.ok||!/^image\/webp(?:;|$)/i.test(r.headers.get('content-type')||'')||!r.body)return res.status(404).end();
   let size=0;const chunks=[];for await(const part of r.body){size+=part.byteLength;if(size>524288){ctrl.abort();return res.status(502).end();}chunks.push(Buffer.from(part));}
   if(!ctrl.signal.aborted)res.type('image/webp').send(Buffer.concat(chunks,size));
  }catch{if(!res.headersSent&&!res.destroyed)res.status(503).end();}finally{clearTimeout(timer);res.removeListener('close',abort);}
 });
 let uploading=false;
 app.use('/stage-api',async(req,res)=>{
  const path=req.path,method=req.method,mime=req.get('content-type')||'';
  if(req.get('x-sb78-ui')!=='1'||req.originalUrl.includes('?')||req.get('x-sb78-stage-key'))return res.status(403).json({error:'STAGE_UI_LOCAL_ONLY'});
  const video=method==='POST'&&(path==='/videos/upload'||path==='/videos/story-upload'||partnerVideoUpload.test(path)),image=method==='POST'&&(uploads.test(path)||partnerUpload.test(path)||path==='/sport-id/verification/evidence'),binary=video||image;
  if(!allowedMethod(path,method))return res.status(404).json({error:'NOT_FOUND'});
  const authorization=req.get('authorization')||'';
  if(!anonymousUserRoute(path)&&!/^Bearer [^\s]{1,8192}$/.test(authorization))return res.status(401).json({error:'STAGE_AUTH_REQUIRED'});
  if(method==='POST'&&(video?mime!=='video/mp4':image?!['image/jpeg','image/png','image/webp'].includes(mime):mime!=='application/json'))return res.status(415).json({error:'MEDIA_UNSUPPORTED_TYPE'});
  if(binary&&uploading)return res.status(429).json({error:'MEDIA_UPLOAD_BUSY'});
  if(binary)uploading=true;
  const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(()=>{abort();if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'STAGE_UI_UNAVAILABLE'});},video?140000:35000);
  res.once('close',abort);
  try{
   if(method==='POST')await new Promise((ok,bad)=>express.raw({type:()=>true,limit:video?25*1024*1024:image?10*1024*1024:path==='/run/personal'?2*1024*1024:16*1024,inflate:false})(req,res,e=>e?bad(e):ok()));
   if(controller.signal.aborted)return;
   const headers={'X-SB78-Stage-Key':stageKey,...(authorization?{Authorization:authorization}:{}),...(method==='POST'?{'Content-Type':mime}:{})};
   const response=await fetchImpl(upstream+path,{method,headers,...(method==='POST'?{body:req.body}:{}),redirect:'error',signal:controller.signal});
   const type=response.headers.get('content-type')||'';
   const rtf=path==='/business/contracts/download'&&method==='POST'&&response.ok&&/^application\/rtf(?:;|$)/i.test(type);
   if(!(rtf||/^(application\/json|image\/jpeg|image\/webp|video\/mp4)(?:;|$)/i.test(type))||!response.body)return res.status(502).json({error:'STAGE_UI_UPSTREAM_INVALID'});
   const maximum=rtf?1024*1024:type.startsWith('application/json')?8*1024*1024:10*1024*1024;
   let size=0;const chunks=[];
   for await(const part of response.body){size+=part.byteLength;if(size>maximum){abort();throw Error('RESPONSE_TOO_LARGE');}chunks.push(Buffer.from(part));}
   if(!controller.signal.aborted){if(rtf)res.set('Content-Disposition','attachment; filename="sportbuddy-contract.rtf"');res.status(response.status).type(type).send(Buffer.concat(chunks,size));}
  }catch(e){if(!res.headersSent&&!res.destroyed)res.status(e?.status===413?413:503).json({error:e?.status===413?'MEDIA_TOO_LARGE':'STAGE_UI_UNAVAILABLE'});}
  finally{clearTimeout(timer);res.removeListener('close',abort);if(binary)uploading=false;}
 });
 // Closed local stage only: exact invitation path uses the same isolated entry.
 if(dist)app.get(/^\/invite$/,(req,res)=>res.sendFile(resolve(dist,'index.html')));
 if(dist)app.use(express.static(dist,{index:'index.html',dotfiles:'deny',redirect:false,fallthrough:false,cacheControl:false}));
 app.use((_req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 return app;
}
