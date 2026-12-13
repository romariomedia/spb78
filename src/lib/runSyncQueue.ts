import type {PersonalRun} from './runTracking';
import {RUN_SYNC_CONSENT_VERSION} from '../../shared/run-limits.js';

const KEY='sb78_run_sync_consent_v1:';
export function runSyncEnabled(uid:string):boolean {try{return localStorage.getItem(KEY+uid)===RUN_SYNC_CONSENT_VERSION;}catch{return false;}}
export function setRunSyncEnabled(uid:string,enabled:boolean):boolean {try{if(enabled)localStorage.setItem(KEY+uid,RUN_SYNC_CONSENT_VERSION);else localStorage.removeItem(KEY+uid);return true;}catch{return false;}}
export type RunOperation={uid:string;id:string;nonce:string;kind:'save';run:PersonalRun}|{uid:string;id:string;nonce:string;kind:'delete'};
let opened:Promise<IDBDatabase>|undefined;
function database(){
 if(!opened)opened=new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open('sb78-run-sync-v1',1);
  request.onupgradeneeded=()=>{const store=request.result.createObjectStore('operations',{keyPath:['uid','id']});store.createIndex('uid','uid');};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opened=undefined;};resolve(db);};request.onerror=()=>reject(request.error);
 }).catch(e=>{opened=undefined;throw e;});
 return opened;
}
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore,done:(value:T)=>void,fail:()=>void)=>void):Promise<T>{
 const db=await database();return new Promise((resolve,reject)=>{
  const tx=db.transaction('operations',mode);let value:T;
  tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(tx.error||new Error('Не удалось записать очередь GPS'));
  try{run(tx.objectStore('operations'),v=>{value=v;},()=>tx.abort());}catch(e){tx.abort();reject(e);}
 });
}
export function readRunOperations(uid:string):Promise<RunOperation[]>{return transaction('readonly',(store,done)=>{const r=store.index('uid').getAll(uid);r.onsuccess=()=>done(r.result as RunOperation[]);});}
function nonce(){return globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;}
export function queueRunUpload(uid:string,run:PersonalRun):Promise<void>{return transaction('readwrite',(store,done,fail)=>{
 const request=store.index('uid').getAll(uid);request.onsuccess=()=>{
  const rows=request.result as RunOperation[];if(rows.some(r=>r.id===run.id&&r.kind==='delete')||rows.filter(r=>r.kind==='save'&&r.id!==run.id).length>=40){fail();return;}
  store.put({uid,id:run.id,nonce:nonce(),kind:'save',run} satisfies RunOperation);done(undefined);
 };});}
export function queueRunDeletion(uid:string,id:string):Promise<void>{return transaction('readwrite',(store,done)=>{store.put({uid,id,nonce:nonce(),kind:'delete'} satisfies RunOperation);done(undefined);});}
/** A newer operation (particularly a deletion) always wins over an older in-flight request. */
export function completeRunOperation(op:RunOperation):Promise<boolean>{return transaction('readwrite',(store,done)=>{
 const r=store.get([op.uid,op.id]);r.onsuccess=()=>{if(r.result?.nonce===op.nonce){store.delete([op.uid,op.id]);done(true);}else done(false);};
 });}
