import {createHmac,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
export const PUBLIC_SITE='https://sportbuddy78.pro/';
export const HEARTBEAT_PATH='/sb78-heartbeat/v1';
export const EXTERNAL_STATE_DIR='/var/lib/sportbuddy78-external-monitor';
const keyOk=k=>typeof k==='string'&&/^[a-f0-9]{64}$/i.test(k);
const timestampOk=n=>Number.isSafeInteger(n)&&n>=1000000000000&&n<=9999999999999;
export function heartbeatSignature(key,at){
 if(!keyOk(key)||!timestampOk(at))throw Error('HEARTBEAT_CONFIG_INVALID');
 return createHmac('sha256',Buffer.from(key,'hex')).update('sb78-heartbeat-v1\n'+at).digest('hex');
}
export function heartbeatUrl(value){
 let u;try{u=new URL(value);}catch{throw Error('HEARTBEAT_CONFIG_INVALID');}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||u.pathname!==HEARTBEAT_PATH||isIP(u.hostname)||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)||u.hostname==='sportbuddy78.pro'||u.hostname.endsWith('.sportbuddy78.pro'))throw Error('HEARTBEAT_CONFIG_INVALID');
 return u.href;
}
export async function sendHeartbeat({url,key,now=Date.now(),fetchImpl=fetch}={}){
 const target=heartbeatUrl(url),signature=heartbeatSignature(key,now);
 const r=await fetchImpl(target,{method:'POST',headers:{'Content-Type':'text/plain','X-SB78-Heartbeat-Signature':signature},body:String(now),redirect:'error',signal:AbortSignal.timeout(5000),cache:'no-store'});
 await r.body?.cancel().catch(()=>{});
 if(r.status!==204)throw Error('HEARTBEAT_NOT_ACCEPTED');
}
export function parseHeartbeatReceipt(raw){
 if(raw===null)return null;
 if(!raw||Object.keys(raw).length!==2||!timestampOk(raw.sentAt)||!timestampOk(raw.receivedAt)||raw.sentAt>raw.receivedAt+30000||raw.receivedAt-raw.sentAt>300000)throw Error('HEARTBEAT_STATE_INVALID');
 return {sentAt:raw.sentAt,receivedAt:raw.receivedAt};
}
export function verifyHeartbeat({body,signature,key,now=Date.now(),previous=null}={}){
 if(typeof body!=='string'||!/^\d{13}$/.test(body)||!keyOk(key)||!keyOk(signature)||!timestampOk(now))return null;
 const at=Number(body);if(!timestampOk(at)||at<now-300000||at>now+30000)return null;
 if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(heartbeatSignature(key,at),'hex')))return null;
 const old=parseHeartbeatReceipt(previous);if(old&&at<=old.sentAt)return null;
 return {sentAt:at,receivedAt:now};
}
export async function probePublicSite(fetchImpl=fetch){
 try{
  const r=await fetchImpl(PUBLIC_SITE,{method:'GET',redirect:'error',signal:AbortSignal.timeout(7000),cache:'no-store',headers:{Accept:'text/html'}});
  const ok=r.ok&&/^text\/html(?:;|$)/i.test(r.headers.get('content-type')||'');
  await r.body?.cancel().catch(()=>{});return ok?'good':'bad';
 }catch{return 'bad';}
}
export function heartbeatObservation(raw,{required=false,now=Date.now()}={}){
 if(!required)return 'unknown';
 const r=parseHeartbeatReceipt(raw);
 // Timestamp is signed; replaying a recent request cannot extend freshness.
 return r&&r.sentAt<=now+30000&&now-r.sentAt<=15*60000?'good':'bad';
}
