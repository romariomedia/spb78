import {russianPushDestination,type PushDestination} from './russianPushDestination';
import {Capacitor} from '@capacitor/core';
import {PushNotifications} from '@capacitor/push-notifications';
import {createPushOperationQueue} from '../../shared/push-operation-queue.js';
import type {RussianAuthController} from './russianAuth';
import type {RussianModules} from './russianModules';
export const androidPushAvailable=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('PushNotifications');
type Driver=Pick<typeof PushNotifications,'checkPermissions'|'requestPermissions'|'createChannel'|'addListener'|'register'|'unregister'|'removeAllDeliveredNotifications'>;
type State={scope:string;status:'off'|'busy'|'on'|'error';notice:string};
export function createRussianNativePush({auth,available,driver=PushNotifications}:{auth:Pick<RussianAuthController,'getAccount'|'subscribe'>;available:boolean;driver?:Driver}){
 const queue=createPushOperationQueue(),listeners=new Set<()=>void>();let action:PushDestination|null=null;const seen=new Set<string>();let state:State={scope:'',status:'off',notice:''},bound:RussianModules|null=null,nativeTouched=false;
 const emit=(s:State)=>{state=s;for(const fn of listeners)fn();};
 const scope=()=>{const a=auth.getAccount();return a?'supabase:'+a.uid+':'+a.sessionId:'';};
 const current=(m:RussianModules,epoch:number)=>scope()===m.scopeKey&&queue.generation===epoch;
 async function token(){
  let resolve!:(s:string)=>void,reject!:(e:Error)=>void;
  const result=new Promise<string>((a,b)=>{resolve=a;reject=b;});void result.catch(()=>{});
  const reg=await driver.addListener('registration',t=>resolve(t.value));let err:Awaited<ReturnType<Driver['addListener']>>|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  try{err=await driver.addListener('registrationError',()=>reject(Error('Android не выдал push-токен.')));timer=setTimeout(()=>reject(Error('Не удалось получить push-токен.')),20000);await driver.register();return await result;}finally{clearTimeout(timer);await reg.remove();await err?.remove();}
 }
 async function cleanup(m:RussianModules|null,explicit=false){
  let failed=false;try{await m?.push.revokeBeforeLogout();}catch{failed=true;}
  // A restored Android session can have a native FCM token even before this JS process calls register().
  if(nativeTouched||(explicit&&available)){try{await driver.removeAllDeliveredNotifications();}catch{failed=true;}try{await driver.unregister();nativeTouched=false;}catch{failed=true;}}
  if(failed)throw Error('Отключение уведомлений подтверждено не полностью.');
 }
 let lastScope=scope();
 auth.subscribe(()=>{const next=scope();if(next===lastScope)return;lastScope=next;action=null;seen.clear();queue.invalidate();const old=bound;bound=null;emit({scope:next,status:'off',notice:''});if(available&&(old||nativeTouched))void queue.enqueue(()=>cleanup(old)).catch(()=>{});});
 if(available)void driver.addListener('pushNotificationActionPerformed',event=>{
  const account=auth.getAccount(),destination=russianPushDestination(event.notification.data,account?.uid??'');
  if(!account||!destination||seen.has(destination.eventId))return;
  if(seen.size>=100)seen.delete(seen.values().next().value!);seen.add(destination.eventId);action=destination;for(const fn of listeners)fn();
 }).catch(()=>{});
 return {
  getAction:()=>action,consumeAction(eventId:string){if(action?.eventId===eventId){action=null;for(const fn of listeners)fn();}},
  available,getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
  enable(m:RussianModules){const epoch=queue.generation;return queue.enqueue(async()=>{
   if(!available||!current(m,epoch))throw Error('Android-уведомления недоступны.');bound=m;emit({scope:m.scopeKey,status:'busy',notice:''});
   try{let permission=await driver.checkPermissions();if(permission.receive!=='granted')permission=await driver.requestPermissions();if(permission.receive!=='granted')throw Error('Разрешите уведомления в настройках Android.');if(!current(m,epoch))throw Error('Аккаунт изменился.');
    await driver.createChannel({id:'sportbuddy',name:'SportBuddy78',description:'Сообщения, друзья, тренировки',importance:4,visibility:0});
    nativeTouched=true;const value=await token();if(!current(m,epoch))throw Error('Аккаунт изменился.');
    await m.push.register({token:value,platform:'android'});if(!current(m,epoch))throw Error('Аккаунт изменился.');
    emit({scope:m.scopeKey,status:'on',notice:'Устройство зарегистрировано. Доставка FCM ещё не проверена.'});
   }catch(e){try{await cleanup(m);}catch{/* server cleanup can require reconnection */}if(current(m,epoch))emit({scope:m.scopeKey,status:'error',notice:e instanceof Error?e.message:'Не удалось подключить устройство.'});throw e;}
  });},
  disable(m:RussianModules){queue.invalidate();const epoch=queue.generation;return queue.enqueue(async()=>{if(scope()!==m.scopeKey)return;emit({scope:m.scopeKey,status:'busy',notice:''});try{await cleanup(m,true);bound=null;if(current(m,epoch))emit({scope:m.scopeKey,status:'off',notice:'Уведомления отключены.'});}catch(e){if(current(m,epoch))emit({scope:m.scopeKey,status:'error',notice:'Отвязка не подтверждена. Повторите отключение.'});throw e;}});},
  async logout(m:RussianModules,finish:()=>void){const old=scope();try{await this.disable(m);}catch{/* native unregister attempted even if server failed */}finally{if(scope()===old&&old===m.scopeKey)finish();}}
 };
}
export type RussianNativePush=ReturnType<typeof createRussianNativePush>;
