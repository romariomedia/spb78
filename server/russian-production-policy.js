import {createHmac,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {publicApiRoute} from './russian-user-http-contract.js';

export const PRODUCTION_API_PORT=3021;
export const PRODUCTION_GATEWAY_PORT=3023;
export const PRODUCTION_ORIGIN='https://sportbuddy78.pro';
export const PRODUCTION_WEBVIEW_ORIGIN='https://localhost';
export const PRODUCTION_API_PREFIX='/api';

const internalKey=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function requireProductionKey(value){if(!internalKey(value))throw Error('PRODUCTION_KEY_REQUIRED');return value;}
export function separateProductionKeys(a,b){requireProductionKey(a);requireProductionKey(b);if(a===b)throw Error('PRODUCTION_KEYS_MUST_DIFFER');}
export function matchesProductionKey(supplied,expected){
 if(!internalKey(supplied)||!internalKey(expected))return false;
 return timingSafeEqual(Buffer.from(supplied,'hex'),Buffer.from(expected,'hex'));
}
/** Accept only a single literal socket address from the trusted local ingress.
 * IPv6 form is canonicalized; rate budgets share a /64 (mapped IPv4 shares
 * its IPv4 budget). The actual address is never stored in budget maps. */
export function productionClientAddress(value){
 if(typeof value!=='string'||value.length>64||value!==value.trim()||value.includes('%'))return null;
 const version=isIP(value);
 if(version===4)return value;
 if(version!==6)return null;
 try{
  const canonical=new URL('http://['+value+']/').hostname.slice(1,-1);
  const parts=canonical.split('::'),left=parts[0]?parts[0].split(':'):[],right=parts.length===2&&parts[1]?parts[1].split(':'):[];
  const expanded=parts.length===2?[...left,...Array(8-left.length-right.length).fill('0'),...right]:left;
  if(expanded.length!==8)return null;
  const words=expanded.map(x=>parseInt(x,16));
  if(words.slice(0,5).every(n=>n===0)&&words[5]===65535)return [words[6]>>8,words[6]&255,words[7]>>8,words[7]&255].join('.');
  return words.slice(0,4).map(n=>n.toString(16)).join(':')+'::/64';
 }catch{return null;}
}
const loopback=(req,port)=>req.socket.remoteAddress==='127.0.0.1'&&req.get('host')==='127.0.0.1:'+port;
const forwarded=req=>req.get('x-forwarded-for')||req.get('x-forwarded-host')||req.get('x-forwarded-proto')||req.get('x-real-ip')||req.get('forwarded');
export function trustedProductionIngress(req,{port,header,key}){
 if(!loopback(req,port)||forwarded(req)||req.get('x-sb78-stage-key')||req.get('x-sb78-admin-stage-key')||req.get('x-sb78-device-proxy-key')||!matchesProductionKey(req.get(header),key))return null;
 const address=req.get('x-sb78-client-ip');
 return productionClientAddress(address)?address:null;
}

const MINUTE=60000;
const rateError=retryAfter=>Object.assign(Error('PRODUCTION_RATE_LIMITED'),{code:'PRODUCTION_RATE_LIMITED',status:429,retryAfter});
/** Bounded, process-local fixed-window counters. These complement ingress and
 * provider limits; not a distributed limiter. No raw e-mail, IP or tokens in
 * the map. A full table refuses new keys rather than evicting live limits. */
export function createProductionBudget({secret,now=Date.now,maxKeys=16384}={}){
 requireProductionKey(secret);
 if(!Number.isSafeInteger(maxKeys)||maxKeys<1||maxKeys>100000)throw Error('PRODUCTION_BUDGET_CONFIG_INVALID');
 const rows=new Map();let nextSweep=0;
 const digest=(kind,id)=>createHmac('sha256',secret).update(kind+'\0'+id).digest('hex');
 function take(rules){
  const at=now();if(!Number.isSafeInteger(at)||at<0)throw Error('PRODUCTION_CLOCK_INVALID');
  if(at>=nextSweep){for(const [k,v] of rows)if(v.until<=at)rows.delete(k);nextSweep=at+MINUTE;}
  const pending=[];let newKeys=0,retry=0;
  for(const [kind,id,limit,window] of rules){
   const key=digest(kind,id);let row=rows.get(key);
   if(row&&row.until<=at){rows.delete(key);row=undefined;}
   if(row&&row.count>=limit){retry=Math.max(retry,Math.ceil((row.until-at)/1000));continue;}
   if(!row){row={count:0,until:at+window};newKeys++;}
   pending.push({key,row});
  }
  if(retry)throw rateError(Math.max(1,retry));
  if(rows.size+newKeys>maxKeys)throw rateError(60);
  for(const {key,row} of pending){row.count++;rows.set(key,row);}
 }
 return Object.freeze({
  request(ip,path){
   const client=productionClientAddress(ip);if(!client)throw Error('PRODUCTION_CLIENT_INVALID');
   const rules=[['request-ip',client,180,MINUTE],['request-global','all',1800,MINUTE]];
   if(path==='/auth/recover'||path==='/auth/reset'||path==='/auth/register'||path==='/auth/login'||path==='/auth/confirm')rules.push(['credentials-ip',client,16,MINUTE],['credentials-global','all',240,MINUTE]);
   if(path==='/checkout/start')rules.push(['checkout-ip',client,10,MINUTE],['checkout-global','all',120,MINUTE]);
   if(path==='/auth/refresh')rules.push(['refresh-ip',client,30,MINUTE]);
   take(rules);
  },
  credential(path,email){
   if(path==='/auth/recover'){
    take([['recovery-send',email,1,MINUTE],['recovery-window',email,4,15*MINUTE]]);
    return;
   }
   const max=path==='/auth/reset'?6:path==='/auth/register'?4:path==='/auth/confirm'?8:12;
   take([['credential:'+path,email,max,15*MINUTE]]);
  },
  identity(uid){take([['identity',uid,180,MINUTE]]);},
  // Useful only for test/diagnostic capacity; no keys or individual counters.
  size:()=>rows.size
 });
}
const normalizedEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
function validateEmail(value){
 const email=normalizedEmail(value);
 if(email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw Object.assign(Error('PRODUCTION_INVALID_EMAIL'),{code:'PRODUCTION_INVALID_EMAIL',status:400});
 return email;
}
/** Separate policy, no stage key/config/interface accepted. The only caller is
 * an authenticated loopback gateway. No public socket listener in this module. */
export function createProductionAccountPolicy({productionKey,now=Date.now}={}){
 requireProductionKey(productionKey);
 const budget=createProductionBudget({secret:productionKey,now});
 return Object.freeze({
  production:true,
  health:{status:'ok',scope:'russian-production-api-candidate',production:false,candidate:true},
  guard(req,res,next){
   res.set({'Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff'});
   const ip=trustedProductionIngress(req,{port:PRODUCTION_API_PORT,header:'x-sb78-production-key',key:productionKey});
   if(!ip||req.get('origin')||req.get('x-sb78-ingress-key'))return res.status(404).json({error:'NOT_FOUND'});
   const path=req.path,method=req.method;
   if(req.originalUrl!==path||(!publicApiRoute(path,method)&&!(path==='/health'&&method==='GET')))return res.status(404).json({error:'NOT_FOUND'});
   try{budget.request(ip,path);}catch(e){if(e?.code!=='PRODUCTION_RATE_LIMITED')return next(e);res.set('Retry-After',String(e.retryAfter));return res.status(429).json({error:e.code});}
   next();
  },
  allowEmail:validateEmail,
  credential(req,email){budget.credential(req.path,email);},
  verified(identity){budget.identity(identity.providerUserId);},
 });
}
