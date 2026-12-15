import os from 'node:os';
import {readFile,statfs} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {BACKUP_TYPES,readBackupReceipt} from './russian-backup-status.js';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const safeInt=n=>Number.isSafeInteger(n)&&n>=0;
const serviceDefs=Object.freeze([
 {id:'user_api',url:'http://127.0.0.1:3011/health',stage:'russian-auth',key:'user'},
 {id:'admin_api',url:'http://127.0.0.1:3012/health',stage:'russian-admin',key:'admin'},
 {id:'user_ui',url:'http://127.0.0.1:3013/health',stage:'russian-user-ui'},
 {id:'admin_ui',url:'http://127.0.0.1:3014/health',stage:'russian-admin-ui'}
]);
const keyOk=k=>typeof k==='string'&&/^[a-f0-9]{64}$/i.test(k);
const rounded=n=>Math.round(n*10)/10;
export function cpuCounters(cpus){
 if(!Array.isArray(cpus)||!cpus.length)return null;
 let total=0,idle=0;for(const c of cpus){const t=c.times;if(!t||!['user','nice','sys','idle','irq'].every(k=>safeInt(t[k])))return null;idle+=t.idle;total+=t.user+t.nice+t.sys+t.idle+t.irq;}
 return {total,idle,cores:cpus.length};
}
export function cpuPercent(a,b){
 if(!a||!b||a.cores!==b.cores||b.total<=a.total||b.idle<a.idle||b.idle-a.idle>b.total-a.total)return null;
 return rounded(100*(1-(b.idle-a.idle)/(b.total-a.total)));
}
export function availableMemory(raw,total){
 const match=/^MemAvailable:\s+(\d+)\s+kB$/m.exec(raw);
 if(!match)return null;const value=Number(match[1])*1024;return safeInt(value)&&value<=total?value:null;
}
export async function collectResources(){
 const [cpu,memory,disk]=await Promise.all([
  (async()=>{try{const a=cpuCounters(os.cpus());await delay(200);const b=cpuCounters(os.cpus());return {cores:a?.cores??null,usagePercent:cpuPercent(a,b)};}catch{return {cores:null,usagePercent:null};}})(),
  (async()=>{try{const total=os.totalmem();if(!safeInt(total)||!total)return null;let available=null;try{available=availableMemory(await readFile('/proc/meminfo','utf8'),total);}catch{}return {totalBytes:total,availableBytes:available};}catch{return null;}})(),
  (async()=>{try{const d=await statfs('/',{bigint:true});const total=Number(d.blocks*d.bsize),available=Number(d.bavail*d.bsize);return safeInt(total)&&total>0&&safeInt(available)&&available<=total?{totalBytes:total,availableBytes:available}:null;}catch{return null;}})()
 ]);
 return {cpu,memory,disk};
}
async function limitedJson(response){
 if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('application/json')){await response.body?.cancel().catch(()=>{});throw Error('HEALTH_INVALID');}
 const reader=response.body.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>2048)throw Error('HEALTH_INVALID');parts.push(Buffer.from(value));}return JSON.parse(Buffer.concat(parts,n).toString('utf8'));}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
async function probe(def,keys,fetchImpl){
 const key=def.key?keys[def.key]:undefined;if(def.key&&!keyOk(key))return {id:def.id,status:'unknown',latencyMs:null};
 const start=performance.now();
 try{
  const headers=def.key==='user'?{'X-SB78-Stage-Key':key}:def.key==='admin'?{'X-SB78-Admin-Stage-Key':key}:{};
  const response=await fetchImpl(def.url,{headers,signal:AbortSignal.timeout(2000),redirect:'error',cache:'no-store'});
  const data=await limitedJson(response);
  if(data?.status!=='ok'||data.stage!==def.stage||data.production!==false)throw Error('HEALTH_INVALID');
  return {id:def.id,status:'ok',latencyMs:Math.round(performance.now()-start)};
 }catch{return {id:def.id,status:'unavailable',latencyMs:null};}
}
async function database(pool){
 const start=performance.now();try{await pool.query('SELECT 1 FROM sb78.users LIMIT 1');return {id:'database',status:'ok',latencyMs:Math.round(performance.now()-start)};}catch{return {id:'database',status:'unavailable',latencyMs:null};}
}
// Authentication on every request, coalesced fixed local probes, no commands,
// hostnames, env values, process list, paths or arbitrary destinations.
export async function collectSystemSnapshot({pool,userStageKey,adminStageKey,fetchImpl=fetch,now=Date.now,resources=collectResources,backupReader=readBackupReceipt}={}){
  const at=now();
  const [resource,db,services,backups]=await Promise.all([
   resources(),database(pool),Promise.all(serviceDefs.map(d=>probe(d,{user:userStageKey,admin:adminStageKey},fetchImpl))),
   Promise.all(BACKUP_TYPES.map(async kind=>{const b=await backupReader(kind,{now:at}).catch(()=>null);return b?{kind,completedAt:b.completedAt,bytes:b.bytes}:{kind,completedAt:null,bytes:null};}))
  ]);
  return {asOf:new Date(now()).toISOString(),mode:'read_only',scope:'runtime_host',resources:resource,services:[db,...services],backups};
}
export function createRussianSystemDiagnostics({requireAdmin,now=Date.now,...options}={}){
 let cached=null,pending=null;
 const snapshot=()=>collectSystemSnapshot({...options,now});
 return Object.freeze({async dashboard(token){
  const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);
  if(cached&&now()-Date.parse(cached.asOf)>=0&&now()-Date.parse(cached.asOf)<15000)return cached;
  if(!pending)pending=snapshot().then(v=>{cached=v;return v;}).finally(()=>{pending=null;});
  return pending;
 }});
}
