import type {RussianTransport} from './russianSessionTransport';
export type AdminSubject='trainer'|'venue'|'massage';
export type AdminOperation='grant'|'promote'|'founding'|'pause'|'resume';
type Session={token:string;email:string;expiresAt:string};
type Cursor={subjectType:AdminSubject;subjectId:string};
const invalid=()=>Error('Некорректный ответ администратора.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const str=(v:unknown,max=300):string=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw invalid();return v;};
const integer=(v:unknown,min:number,max:number):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw invalid();return v;};
const num=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw invalid();return v;};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw invalid();return v;};
const date=(v:unknown):string=>{const s=str(v,64);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
const optionalDate=(v:unknown)=>v===null?null:date(v);
const subject=(v:unknown):AdminSubject=>{if(v!=='trainer'&&v!=='venue'&&v!=='massage')throw invalid();return v;};
const id=(v:unknown,max=180)=>{const s=str(v,max);if(!/^[A-Za-z0-9_:-]+$/.test(s))throw invalid();return s;};
const uuid=(v:unknown)=>{const s=str(v,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalid();return s;};
export class RussianAdminError extends Error{
 constructor(readonly status:number,readonly code:string){super(status===401?'Сессия администратора завершена.':status===409?'Данные изменились или операция недоступна.':status===429?'Слишком много запросов. Повторите позже.':'Не удалось выполнить операцию администратора.');}
}
function premiumPrices(v:unknown){const r=obj(v);return {monthlyRub:integer(r.monthlyRub,1,100000),yearlyRub:integer(r.yearlyRub,1,100000),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER)};}
function businessConfig(v:unknown){
 const r=obj(v);if(!Array.isArray(r.plans)||r.plans.length!==3)throw invalid();
 const plans=r.plans.map(value=>{const p=obj(value);if(p.promotionDays!==7)throw invalid();return {subjectType:subject(p.subjectType),label:str(p.label,180),monthlyRub:integer(p.monthlyRub,1,1000000),yearlyRub:integer(p.yearlyRub,1,10000000),promotionRub:integer(p.promotionRub,1,1000000),revision:integer(p.revision,1,Number.MAX_SAFE_INTEGER)};});
 if(new Set(plans.map(p=>p.subjectType)).size!==3)throw invalid();
 return {enabled:bool(r.enabled),commercialLaunchAt:date(r.commercialLaunchAt),plans};
}
function crmEntry(v:unknown){
 const r=obj(v),m=obj(r.metrics),t=obj(m.total30),f=obj(r.finance);
 const adminPaused=bool(r.adminPaused),allowed=bool(r.allowed),isPromoted=bool(r.isPromoted);
 if(r.checkoutAvailable!==false||adminPaused&&allowed||isPromoted&&!allowed)throw invalid();
 return {subjectType:subject(r.subjectType),subjectId:id(r.subjectId),label:str(r.label,180),ownerUserId:r.ownerUserId===null?null:id(r.ownerUserId,128),adminPaused,allowed,isPromoted,activeUntil:optionalDate(r.activeUntil),promotedUntil:optionalDate(r.promotedUntil),foundingCoachUntil:optionalDate(r.foundingCoachUntil),expiresSoon:bool(r.expiresSoon),views:integer(t.views,0,Number.MAX_SAFE_INTEGER),clicks:integer(t.clicks,0,Number.MAX_SAFE_INTEGER),leads:integer(t.leads,0,Number.MAX_SAFE_INTEGER),ctr:num(m.clickRate30),conversion:num(m.conversion30),revenue:num(f.revenue30Rub),testVolume:num(f.testVolume30Rub)};
}
/** Dedicated admin transport. The host supplies a private gateway, not the
 * user API. No stage secret, Firebase token, storage or public URL here. */
export function createRussianAdminClient({request,now=Date.now}:{request:RussianTransport;now?:()=>number}){
 let session:Session|null=null,generation=0,challenge:string|null=null;
 const pending=new Map<string,string>();
 function clear(){session=null;challenge=null;generation++;pending.clear();}
 function current(){if(session&&Date.parse(session.expiresAt)<=now())clear();return session;}
 function check(epoch:number){if(epoch!==generation)throw Error('Сессия администратора изменилась.');}
 async function call(path:string,body:Record<string,unknown>|null,token:string|null,epoch:number,signal?:AbortSignal,detached=false){
  const c=new AbortController(),abort=()=>c.abort();
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  const guard=()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!detached)check(epoch);};
  try{
   guard();
   const response=await request(path,{method:body===null?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===null?{}:{'Content-Type':'application/json'})},...(body===null?{}:{body:JSON.stringify(body)}),signal:c.signal,cache:'no-store',redirect:'error'});
   guard();
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw invalid();
   const value=obj(await response.json());guard();
   if(!response.ok){if(response.status===401&&token&&!detached)clear();throw new RussianAdminError(response.status,typeof value.error==='string'?value.error:'UNAVAILABLE');}
   return value;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 async function admin(path:string,body:Record<string,unknown>|null,signal?:AbortSignal){
  const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');
  const epoch=generation,r=await call(path,body,s.token,epoch,signal);check(epoch);
  if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');return r;
 }
 async function mutation(path:string,body:Record<string,unknown>,signal?:AbortSignal){
  if(!current())throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');
  const key=JSON.stringify([path,body]),epoch=generation;
  // Same payload retries keep the key after uncertain network/server failures.
  let requestId=pending.get(key);
  if(!requestId){if(pending.size>=40)throw Error('Слишком много неподтверждённых операций. Проверьте журнал.');requestId=crypto.randomUUID();pending.set(key,requestId);}
  try{const r=await admin(path,{...body,requestId},signal);check(epoch);pending.delete(key);return r;}
  catch(e){if(epoch===generation&&e instanceof RussianAdminError&&[400,403,404,409].includes(e.status))pending.delete(key);throw e;}
 }
 return {
  getSession(){const s=current();return s?{email:s.email,expiresAt:s.expiresAt}:null;},
  async requestOtp(email:string,password:string,signal?:AbortSignal){
   if(current())throw Error('Сначала завершите текущую сессию.');
   const normalized=email.trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||normalized.length>320||password.length<12||password.length>1024)throw Error('Проверьте почту и пароль.');
   clear();const epoch=generation;
   const r=await call('/auth/request-otp',{email:normalized,password},null,epoch,signal);
   check(epoch);const expiresAt=date(r.expiresAt),retryAfterSeconds=integer(r.retryAfterSeconds,1,600);
   challenge=normalized;return {expiresAt,retryAfterSeconds};
  },
  async verifyOtp(code:string,signal?:AbortSignal){
   if(!challenge||!/^\d{4}$/.test(code)||current())throw Error('Запросите код и введите 4 цифры.');
   const email=challenge,epoch=++generation;
   const r=await call('/auth/verify-otp',{email,code},null,epoch,signal);
   const token=str(r.sessionId,64),expiresAt=date(r.expiresAt);
   if(!/^[a-f0-9]{64}$/.test(token)||Date.parse(expiresAt)<=now())throw invalid();
   // Verify the independent server session before exposing the admin UI.
   const verified=await call('/auth/session',null,token,epoch,signal);
   if(verified.authorized!==true||verified.email!==email||date(verified.expiresAt)!==expiresAt)throw invalid();
   check(epoch);session={token,email,expiresAt};challenge=null;return {email,expiresAt};
  },
  async logout(){
   const s=current();clear();
   if(s)await call('/auth/revoke',{},s.token,generation,undefined,true);
  },
  reset(){clear();},
  async premiumPrices(signal?:AbortSignal){return premiumPrices(await admin('/premium/prices',null,signal));},
  async savePremiumPrices(input:{monthlyRub:number;yearlyRub:number;revision:number},signal?:AbortSignal){return premiumPrices(await admin('/premium/prices',premiumPrices(input),signal));},
  async grantPremium(input:{userId:string;days:number;reason:string},signal?:AbortSignal){
   const r=await mutation('/premium/grant',{userId:id(input.userId,128),days:integer(input.days,1,730),reason:str(input.reason.trim(),300)},signal);
   if(r.userId!==input.userId||r.days!==input.days)throw invalid();return {premiumUntil:date(r.premiumUntil),created:bool(r.created)};
  },
  async businessSettings(signal?:AbortSignal){return businessConfig(await admin('/business/settings',null,signal));},
  async setCommercialEnabled(enabled:boolean,signal?:AbortSignal){const r=await admin('/business/settings',{enabled:bool(enabled)},signal);if(r.enabled!==enabled)throw invalid();return enabled;},
  async saveBusinessPrices(input:{subjectType:AdminSubject;monthlyRub:number;yearlyRub:number;promotionRub:number;revision:number},signal?:AbortSignal){
   const body={subjectType:subject(input.subjectType),monthlyRub:integer(input.monthlyRub,1,1000000),yearlyRub:integer(input.yearlyRub,1,10000000),promotionRub:integer(input.promotionRub,1,1000000),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER)};
   const r=await admin('/business/prices',body,signal);if(r.subject_type!==body.subjectType||r.monthly_rub!==body.monthlyRub||r.yearly_rub!==body.yearlyRub||r.promotion_rub!==body.promotionRub||r.revision!==body.revision+1)throw invalid();return true;
  },
  async crm(input:{search?:string;subjectType?:AdminSubject|'all';cursor?:Cursor|null}={},signal?:AbortSignal){
   const r=await admin('/business/crm',{limit:20,search:input.search??'',subjectType:input.subjectType??'all',cursor:input.cursor??null},signal);
   if(r.metricsMeaning!=='deduplicated_interactions_not_confirmed_sales'||!Array.isArray(r.entries)||r.entries.length>20)throw invalid();
   const entries=r.entries.map(crmEntry),c=r.nextCursor===null?null:obj(r.nextCursor);
   const nextCursor=c?{subjectType:subject(c.subjectType),subjectId:id(c.subjectId)}:null;
   if(nextCursor&&JSON.stringify(nextCursor)===JSON.stringify(input.cursor))throw invalid();
   return {entries,nextCursor,generatedAt:date(r.generatedAt)};
  },
  async mutateListing(input:{subjectType:AdminSubject;subjectId:string;operation:AdminOperation;days?:number;reason:string},signal?:AbortSignal){
   const op=input.operation;
   if(!['grant','promote','founding','pause','resume'].includes(op)||op==='founding'&&input.subjectType!=='trainer')throw invalid();
   const withDays=op==='grant'||op==='promote'||op==='founding';
   const r=await mutation('/business/mutate',{subjectType:subject(input.subjectType),subjectId:id(input.subjectId),operation:op,...(withDays?{days:integer(input.days,1,op==='promote'?7:730)}:{}),reason:str(input.reason.trim(),300)},signal);
   if(r.subjectType!==input.subjectType||r.subjectId!==input.subjectId)throw invalid();return {created:bool(r.created)};
  }
 };
}
export type RussianAdminClient=ReturnType<typeof createRussianAdminClient>;
