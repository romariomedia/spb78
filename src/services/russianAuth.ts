import {parseBoxGoals} from './boxGoals';
import type {RussianClientSession,RussianTransport} from './russianSessionTransport';
import {USER_LEGAL_VERSION} from '../../shared/legal-version.js';
import {isUsablePersonName,normalizePersonName} from '../../shared/identity-policy.js';
export type RussianRegistration={email:string;password:string;name:string;gender:'male'|'female';city:'spb'|'khb';adultConfirmed:boolean;termsAccepted:boolean;personalDataAccepted:boolean;referralCode?:string};
export type RussianAccount={uid:string;name:string;city:string;sessionId:string};
type Tokens=RussianClientSession&{refreshToken:string;expiresAt:number};
type Intent={email:string;intentId:string};
const invalid=()=>Error('Некорректный ответ авторизации.');
const changed=()=>Error('Сессия изменилась.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const token=(v:unknown):string=>{if(typeof v!=='string'||!v||v.length>8192||/\s/.test(v))throw invalid();return v;};
const uid=(v:unknown):string=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))throw invalid();return v;};
const emailOf=(v:string)=>{const s=v.trim().toLowerCase();if(s.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s))throw Error('Проверьте e-mail.');return s;};
const passwordOf=(v:string,registration=false)=>{if(!v||new TextEncoder().encode(v).length>72||registration&&(v.length<6||!/[a-zA-Zа-яА-ЯёЁ]/.test(v)||!/[0-9]/.test(v)))throw Error('Проверьте пароль.');return v;};
const uuid=(v:unknown)=>{if(typeof v!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v))throw invalid();return v;};
export class RussianAuthError extends Error{
 constructor(readonly status:number,readonly code:string){super(code==='FRESH_REFERRAL_INVALID'?'Код приглашения недействителен. Проверьте код или удалите его.':code==='FRESH_REFERRAL_DISABLED'?'Приглашения пока недоступны. Удалите код, чтобы зарегистрироваться.':status===429?'Слишком много попыток. Повторите позже.':status===401?'Не удалось подтвердить вход.':status===403?'Доступ к аккаунту недоступен.':status===409?'Проверьте подтверждение регистрации.':'Сервис авторизации недоступен.');}
}
export type SessionVault={
 recall():Promise<{uid?:string;refreshToken?:string}>;
 remember(value:{uid:string;refreshToken:string}):Promise<void>;
 forget():Promise<void>;
};
/** Only the migrated Android build supplies a vault. Never use a legacy account mirror. */
export function createRussianAuthController({request,now=Date.now,newId=()=>crypto.randomUUID(),vault,revoke=false}:{request:RussianTransport;now?:()=>number;newId?:()=>string;vault?:SessionVault;revoke?:boolean}){
 let generation=0,tokens:Tokens|null=null,account:RussianAccount|null=null,intent:Intent|null=null,refreshing:Promise<Tokens|null>|null=null;
 const listeners=new Set<()=>void>();
 const emit=()=>{for(const listener of listeners)listener();};
 // A pending write must always finish before a subsequent forget or account change.
 let leaving:string|undefined;
 let tail=Promise.resolve(),restoring:Promise<RussianAccount|null>|null=null;
 function ordered<T>(work:()=>Promise<T>){
  const task=tail.then(work);
  tail=task.then(()=>{},()=>{});
  return task;
 }
 const forget=()=>vault?ordered(()=>vault.forget()):Promise.resolve();
 const clear=()=>{
  generation++;tokens=null;account=null;intent=null;refreshing=null;restoring=null;
  const erased=forget();void erased.catch(()=>{});
  emit();return erased;
 };
 async function persist(next:Tokens,epoch:number){
  if(!vault||leaving===next.sessionId)return;
  await ordered(async()=>{
   guard(epoch);
   try{await vault.remember({uid:next.uid,refreshToken:next.refreshToken});}
   catch{await vault.forget();} // storage unavailable: keep this verified login in memory only
  });
  guard(epoch);
 }
 const temporary=(e:unknown)=>e instanceof RussianAuthError&&(e.status>=500||e.status===429)||e instanceof TypeError||e instanceof DOMException&&e.name==='AbortError';
 function guard(epoch:number,signal?:AbortSignal){if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');if(epoch!==generation)throw changed();}
 async function call(path:string,body:Record<string,unknown>|null,epoch:number,bearer?:string,signal?:AbortSignal){
  const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  try{
   guard(epoch,c.signal);
   const response=await request(path,{method:body===null?'GET':'POST',headers:{...(bearer?{Authorization:'Bearer '+bearer}:{}),...(body===null?{}:{'Content-Type':'application/json'})},...(body===null?{}:{body:JSON.stringify(body)}),signal:c.signal,cache:'no-store',redirect:'error'});
   guard(epoch,c.signal);
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw invalid();
   const r=obj(await response.json());guard(epoch,c.signal);
   if(!response.ok)throw new RussianAuthError(response.status,typeof r.error==='string'?r.error:'UNAVAILABLE');return r;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 function parse(r:Record<string,unknown>,sessionId:string):Tokens{
  const expires=r.expiresIn;
  if(typeof expires!=='number'||!Number.isFinite(expires)||expires<=0||expires>86400)throw invalid();
  return {uid:uid(r.uid),sessionId,accessToken:token(r.accessToken),refreshToken:token(r.refreshToken),expiresAt:now()+expires*1000};
 }
 function accountFrom(me:Record<string,unknown>,next:RussianClientSession):RussianAccount{
  if(me.uid!==next.uid||typeof me.name!=='string'||!me.name.trim()||me.name.length>180||typeof me.city!=='string'||!me.city.trim()||me.city.length>220)throw invalid();
  // Never render an e-mail address as a person's display name. Legacy
  // placeholders are not treated as a reason to require registration again.
  const name=normalizePersonName(me.name);
  return {uid:next.uid,sessionId:next.sessionId,name:isUsablePersonName(name)?name:'Спортсмен',city:me.city.trim()};
 }
 async function establish(r:Record<string,unknown>,epoch:number,signal?:AbortSignal){
  const next=parse(r,newId());
  const me=await call('/auth/me',null,epoch,next.accessToken,signal);
  const verified=accountFrom(me,next);
  guard(epoch,signal);
  if(vault){
   await persist(next,epoch);
   if(signal?.aborted&&epoch===generation)clear();
  }
  guard(epoch,signal);tokens=next;account=verified;intent=null;emit();return account;
 }
 async function refresh():Promise<Tokens|null>{
  const current=tokens;if(!current)return null;
  if(refreshing)return refreshing;
  const epoch=generation;
  const task=(async()=>{
   try{
    const r=await call('/auth/refresh',{refreshToken:current.refreshToken},epoch),next=parse(r,current.sessionId);
    if(next.uid!==current.uid)throw invalid();
    guard(epoch);await persist(next,epoch);guard(epoch);tokens=next;return next;
   }catch(e){if(epoch===generation&&!(vault&&temporary(e)))clear();throw e;}
  })();
  refreshing=task;
  try{return await task;}finally{if(refreshing===task)refreshing=null;}
 }
 async function session():Promise<RussianClientSession|null>{
  const current=tokens;if(!current)return null;
  const next=refreshing?await refreshing:current.expiresAt-now()<=60000?await refresh():current;
  if(!next||tokens!==next)return null;
  return {uid:next.uid,sessionId:next.sessionId,accessToken:next.accessToken};
 }
 return {
  restore():Promise<RussianAccount|null>{
   if(!vault||account||intent)return Promise.resolve(account);
   if(restoring)return restoring;
   const epoch=++generation;
   const task=(async()=>{
    try{
     const saved=await ordered(()=>vault.recall());guard(epoch);
     if(saved.uid===undefined&&saved.refreshToken===undefined)return null;
     const owner=uid(saved.uid),secret=token(saved.refreshToken);
     const next=parse(await call('/auth/refresh',{refreshToken:secret},epoch),newId());
     if(next.uid!==owner)throw invalid();
     // Refresh rotates the credential. Save before /me so a network retry can use it.
     await persist(next,epoch);
     const verified=accountFrom(await call('/auth/me',null,epoch,next.accessToken),next);
     guard(epoch);tokens=next;account=verified;emit();return verified;
    }catch(e){
     if(epoch!==generation)return null;
     if(temporary(e))throw e;
     await clear();return null;
    }
   })();
   restoring=task;
   const reset=()=>{if(restoring===task)restoring=null;};
   void task.then(reset,reset);
   return task;
  },
  getAccount:()=>account,
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  session,
  async welcomeOffer(signal?:AbortSignal){
   const r=await call('/auth/offer',null,generation,undefined,signal);
   return parseBoxGoals(r.trialDays,r.goals);
  },
  async requestRecovery(rawEmail:string,signal?:AbortSignal){
   if(account)throw changed();
   const email=emailOf(rawEmail);
   clear();const epoch=generation;
   const result=await call('/auth/recover',{email},epoch,undefined,signal);
   if(result.accepted!==true)throw invalid();
  },
  async resetPassword(rawEmail:string,otp:string,rawPassword:string,signal?:AbortSignal){
   if(account)throw changed();
   const email=emailOf(rawEmail);
   if(!/^\d{6,10}$/.test(otp))throw Error('Введите код из письма.');
   const password=passwordOf(rawPassword,true);
   const epoch=generation;
   try{
    const result=await call('/auth/reset',{email,otp,password},epoch,undefined,signal);
    if(result.changed!==true)throw invalid();
   }catch(e){
    if(e instanceof RussianAuthError&&[400,401,403,422].includes(e.status))throw Error('Не удалось сменить пароль. Проверьте код или запросите новый и выберите другой пароль.');
    throw e;
   }
  },
  async register(input:RussianRegistration,signal?:AbortSignal){
   if(account)throw Error('Сначала выйдите из аккаунта.');
   const email=emailOf(input.email),name=normalizePersonName(input.name),password=passwordOf(input.password,true);
   if(!isUsablePersonName(name,email)||!['male','female'].includes(input.gender)||!['spb','khb'].includes(input.city)||input.adultConfirmed!==true||input.termsAccepted!==true||input.personalDataAccepted!==true)throw Error('Заполните анкету и подтвердите необходимые согласия.');
   clear();const epoch=generation;
   const r=await call('/auth/register',{email,password,name,gender:input.gender,city:input.city,adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION,...(input.referralCode?.trim()?{referralCode:input.referralCode.trim()}: {})},epoch,undefined,signal);
   if(r.status!=='confirmation_required')throw invalid();
   intent={email,intentId:uuid(r.intentId)};return {confirmationRequired:true as const};
  },
  async confirm(otp:string,signal?:AbortSignal){
   const current=intent;if(!current||!/^\d{6,10}$/.test(otp))throw Error('Введите код из письма.');
   const epoch=++generation;
   const r=await call('/auth/confirm',{email:current.email,intentId:current.intentId,otp},epoch,undefined,signal);
   return establish(r,epoch,signal);
  },
  async login(rawEmail:string,rawPassword:string,signal?:AbortSignal){
   if(account)throw Error('Сначала выйдите из аккаунта.');
   const email=emailOf(rawEmail),password=passwordOf(rawPassword),recovery=intent?.email===email?intent.intentId:undefined;
   clear();const epoch=generation;
   // An interrupted confirmed registration may be completed only with its
   // original explicit intent, not an email lookup.
   if(recovery)intent={email,intentId:recovery};
   const r=await call('/auth/login',{email,password,...(recovery?{intentId:recovery}:{})},epoch,undefined,signal);
   return establish(r,epoch,signal);
  },
  async revalidate(signal?:AbortSignal){
   const epoch=generation;
   const s=await session();guard(epoch,signal);if(!s)return null;
   try{const r=await call('/auth/me',null,epoch,s.accessToken,signal),next=accountFrom(r,s);guard(epoch,signal);if(account?.sessionId!==s.sessionId)throw changed();if(account.name!==next.name||account.city!==next.city){account=next;emit();}return account;}
   catch(e){if(epoch===generation&&e instanceof RussianAuthError&&[401,403,404].includes(e.status))clear();throw e;}
  },
  prepareLogout(){
   // Push unregistration may need the current access token. Forget disk state first.
   if(!vault||!tokens)return;
   leaving=tokens.sessionId;void forget().catch(()=>{});
  },
  logout(){
   const current=tokens;
   const erased=clear();
   // Local logout does not depend on network availability.
   if(revoke&&current)void call('/auth/logout',{},generation,current.accessToken).catch(()=>{});
   return erased;
  }
 };
}
export type RussianAuthController=ReturnType<typeof createRussianAuthController>;
