import type {RussianClientSession,RussianTransport} from './russianSessionTransport';
export type RussianClientOptions={uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport};
export const invalidSocial=()=>Error('Некорректный ответ сервера.');
export function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalidSocial();return v as Record<string,unknown>;}
export function string(v:unknown,max:number,allowEmpty=false):string{if(typeof v!=='string'||v.length>max||!allowEmpty&&!v.trim())throw invalidSocial();return v;}
export function identifier(v:unknown,max=128):string{const s=string(v,max);if(!/^[A-Za-z0-9_-]+$/.test(s))throw invalidSocial();return s;}
export function prefixed(v:unknown,prefix:string):string{const s=identifier(v,180);if(!s.startsWith(prefix+'_')||!/^[a-f0-9]{64}$/.test(s.slice(prefix.length+1)))throw invalidSocial();return s;}
export function boolean(v:unknown):boolean{if(typeof v!=='boolean')throw invalidSocial();return v;}
export function number(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):number{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw invalidSocial();return v;}
export function count(v:unknown):number{const n=number(v);if(!Number.isSafeInteger(n))throw invalidSocial();return n;}
export function timestamp(v:unknown):string{const s=string(v,64);if(!Number.isFinite(Date.parse(s)))throw invalidSocial();return s;}
export const nullableDate=(v:unknown)=>v===null?null:timestamp(v);
export function array<T>(v:unknown,max:number,parse:(x:unknown)=>T):T[]{if(!Array.isArray(v)||v.length>max)throw invalidSocial();return v.map(parse);}
export function uniqueIds(v:unknown,max=10000){const list=array(v,max,x=>identifier(x));if(new Set(list).size!==list.length)throw invalidSocial();return list;}
export function safePhoto(v:unknown){const s=string(v,2048,true);if(!s)return s;try{const u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return s;}catch{/* invalid */}throw invalidSocial();}
