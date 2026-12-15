// Fixed incident keys; bounded state, no personal data or raw exception text.
export const INCIDENTS=Object.freeze(['database','user_api','admin_api','user_ui','admin_ui','cpu','memory','disk','backup_database','backup_media']);
export const EXTERNAL_INCIDENTS=Object.freeze(['public_https','heartbeat']);
const keysFor=scope=>{if(scope==='local')return INCIDENTS;if(scope==='external')return EXTERNAL_INCIDENTS;throw Error('MONITOR_SCOPE_INVALID');};
const label=Object.freeze({public_https:'Публичный HTTPS SportBuddy78',heartbeat:'Сигнал локального мониторинга',database:'PostgreSQL',user_api:'Пользовательский API',admin_api:'Административный API',user_ui:'Пользовательский шлюз',admin_ui:'Административный шлюз',cpu:'CPU',memory:'RAM',disk:'Корневой раздел',backup_database:'Копия базы',backup_media:'Копия медиа'});
const hour=3600000,validTime=v=>Number.isSafeInteger(v)&&v>=0;
const blank=()=>({bad:0,good:0,active:false,announced:false,lastSent:null,pendingRecovery:false});
export function readIncidentState(raw,scope='local'){
 const keys=keysFor(scope);
 if(raw===null)return {version:1,lastSample:null,items:Object.fromEntries(keys.map(k=>[k,blank()]))};
 if(!raw||raw.version!==1||Object.keys(raw).length!==3||raw.lastSample!==null&&!validTime(raw.lastSample)||!raw.items||Object.keys(raw.items).length!==keys.length)throw Error('MONITOR_STATE_INVALID');
 const items={};for(const k of keys){const v=raw.items[k];if(!v||Object.keys(v).length!==6||!Number.isInteger(v.bad)||v.bad<0||v.bad>2||!Number.isInteger(v.good)||v.good<0||v.good>2||!['active','announced','pendingRecovery'].every(n=>typeof v[n]==='boolean')||v.lastSent!==null&&!validTime(v.lastSent)||v.active&&v.pendingRecovery||v.announced&&!v.active&&!v.pendingRecovery||v.pendingRecovery&&!v.announced)throw Error('MONITOR_STATE_INVALID');items[k]={...v};}
 return {version:1,lastSample:raw.lastSample,items};
}
const percent=v=>v&&Number.isFinite(v.totalBytes)&&v.totalBytes>0&&Number.isFinite(v.availableBytes)&&v.availableBytes>=0&&v.availableBytes<=v.totalBytes?100*(1-v.availableBytes/v.totalBytes):null;
const high=(n,threshold=85,clear=80)=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>100?'unknown':n>=threshold?'bad':n<=clear?'good':'hold';
export function observations(snapshot,{requireDatabaseBackup=false,requireMediaBackup=false,now=Date.now()}={}){
 const out=Object.fromEntries(INCIDENTS.map(k=>[k,'unknown']));
 for(const s of snapshot.services??[]){if(!INCIDENTS.slice(0,5).includes(s.id))continue;out[s.id]=s.status==='ok'?'good':s.status==='unavailable'?'bad':'unknown';}
 out.cpu=high(snapshot.resources?.cpu?.usagePercent);
 out.memory=high(percent(snapshot.resources?.memory));
 out.disk=high(percent(snapshot.resources?.disk));
 // Low absolute free space is important even on a small filesystem.
 const free=snapshot.resources?.disk?.availableBytes;
 if(typeof free==='number'&&Number.isFinite(free)&&free>=0){if(free<1024**3)out.disk='critical';else if(free<2*1024**3&&out.disk==='good')out.disk='hold';}
 for(const [kind,required] of [['database',requireDatabaseBackup],['media',requireMediaBackup]]){
  if(!required)continue;const receipt=snapshot.backups?.find(x=>x.kind===kind);
  const completed=Date.parse(receipt?.completedAt??'');
  out['backup_'+kind]=!Number.isFinite(completed)||completed>now+60000||now-completed>48*hour?'bad':'good';
 }
 return out;
}
export function advanceIncidents(previous,observed,now,scope='local'){
 const keys=keysFor(scope),s=readIncidentState(previous,scope);if(!validTime(now)||s.lastSample!==null&&now<=s.lastSample)throw Error('MONITOR_CLOCK_INVALID');
 // Two samples must be distinct and close enough to be consecutive.
 if(s.lastSample!==null&&now-s.lastSample<60000)return {state:s,notices:[]};
 const gap=s.lastSample!==null&&now-s.lastSample>15*60000;s.lastSample=now;
 for(const k of keys){const v=s.items[k],o=observed[k]??'unknown';if(!['bad','good','hold','unknown','critical'].includes(o))throw Error('MONITOR_OBSERVATION_INVALID');
  if(gap){v.bad=0;v.good=0;}
  if(o==='bad'||o==='critical'){
   v.good=0;v.bad=o==='critical'?2:Math.min(2,v.bad+1);
   if(v.bad===2&&!v.active){v.active=true;v.pendingRecovery=false;if(!v.announced)v.lastSent=null;}
  }else if(o==='good'){
   v.bad=0;v.good=Math.min(2,v.good+1);
   if(v.good===2&&v.active){v.active=false;v.pendingRecovery=v.announced;if(!v.announced)v.lastSent=null;}
  }else{v.bad=0;v.good=0;}
 }
 const notices=[];for(const k of keys){const v=s.items[k];if(v.pendingRecovery&&observed[k]==='good')notices.push({key:k,type:'recovery'});else if(v.active&&!v.announced)notices.push({key:k,type:'incident'});else if(v.active&&v.lastSent!==null&&now-v.lastSent>=6*hour)notices.push({key:k,type:'reminder'});}
 return {state:s,notices};
}
export function acknowledgeIncidents(state,notices,now,scope='local'){
 const s=readIncidentState(state,scope);for(const n of notices){const v=s.items[n.key];if(!v)throw Error('MONITOR_NOTICE_INVALID');
  if(n.type==='recovery'&&v.pendingRecovery){v.pendingRecovery=false;v.announced=false;v.lastSent=null;}
  else if(['incident','reminder'].includes(n.type)&&v.active){v.announced=true;v.lastSent=now;}
  else throw Error('MONITOR_NOTICE_INVALID');
 }return s;
}
export function incidentEmail(notices,scope='local'){
 const keys=keysFor(scope);
 if(!Array.isArray(notices)||!notices.length||notices.length>keys.length||new Set(notices.map(n=>n.key)).size!==notices.length)throw Error('MONITOR_NOTICE_INVALID');
 const types={incident:'Сбой / превышение порога',reminder:'Проблема сохраняется',recovery:'Восстановление'};
 return notices.map(n=>{if(!keys.includes(n.key)||!Object.hasOwn(types,n.type))throw Error('MONITOR_NOTICE_INVALID');return types[n.type]+': '+label[n.key];}).join('\n');
}
