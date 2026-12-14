import {createRussianSessionTransport,type RussianClientSession,type RussianTransport} from './russianSessionTransport';
/** Optional per-login telemetry adapter. Caller must obtain and maintain
 * analytics permission and only send while foreground/active. No timer here. */
export function createRussianAnalyticsClient({uid,sessionId,session,request,allowed}:{uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport;allowed:()=>boolean}){
 const api=createRussianSessionTransport({session,request});
 const pulseId=crypto.randomUUID();let seq=0;
 return async function pulse(activeSeconds:number,signal?:AbortSignal){
  if(!allowed()||!Number.isInteger(activeSeconds)||activeSeconds<0||activeSeconds>90)return;
  try{await api.post(uid,sessionId,'/analytics/pulse',{sessionId:pulseId,seq:seq++,activeSeconds},signal);}catch{/* analytics must not block app */}
 };
}
