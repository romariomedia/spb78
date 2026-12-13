import {isAndroidPush,enableNativePush,disableNativePush,nativePushToken} from './nativePush';
import {isNativeRuntime} from './nativeHttp';
import {pollNotificationInbox} from './notificationPolling';
import { app } from '../lib/firebase';
import { auth,authReady } from './firebaseAuth';
import { callServer,apiBase } from './serverApi';
import {apiFetch} from './apiEndpoint';
import {createPushOperationQueue} from '../../shared/push-operation-queue.js';
import { AppNotification } from '../lib/types';
const VAPID_KEY=import.meta.env.VITE_FIREBASE_VAPID_KEY || 'BHbSDOyIjtjv-BhTNccn--WxIDzKfxdZBSzFwYt3Hk1VwJ7zkS2JcyS_qimguIP2bw0gLiHgCnh3pgDdGnsgAR4';
const TOKEN_KEY='sportbuddy-push-token',OWNER_KEY='sportbuddy-push-token-owner';
const webOperations=createPushOperationQueue();
export interface NotificationSettings {messages:boolean;friends:boolean;trainings:boolean;events:boolean;quiet:boolean;quietStart:number;quietEnd:number;radiusKm:number}
export const DEFAULT_SETTINGS:NotificationSettings={messages:true,friends:true,trainings:true,events:true,quiet:false,quietStart:23,quietEnd:8,radiusKm:25};
export async function pushIdentity(uid:string) {
  if(!('caches' in window))return;
  const cache=await caches.open('sportbuddy-push-identity-v1');
  await cache.put('/__push_identity',new Response(uid));
}
function storedPush(){try{return {token:localStorage.getItem(TOKEN_KEY)||'',owner:localStorage.getItem(OWNER_KEY)||''};}catch{return {token:'',owner:''};}}
function rememberPush(token:string,uid:string){try{localStorage.setItem(TOKEN_KEY,token);localStorage.setItem(OWNER_KEY,uid);}catch{/* storage disabled */}}
function forgetPush(){try{localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(OWNER_KEY);}catch{/* storage disabled */}}
async function bindWebToken(token:string,authorization:string,action:'register'|'unregister'){
  const response=await apiFetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+authorization},body:JSON.stringify({action,token,platform:'web'}),keepalive:action==='unregister',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Не удалось обновить подписку на уведомления. Повторите позже.');
}
async function clearWebIdentity(){
  await pushIdentity('');
  if('serviceWorker' in navigator){
    const reg=await navigator.serviceWorker.getRegistration();
    for(const notification of await reg?.getNotifications()||[])notification.close();
  }
}
async function enableWebPush(prompt:boolean){
  const user=auth.currentUser,expected=webOperations.generation;
  if(!user)throw Error('Войдите в аккаунт заново.');
  if(!('Notification' in window)||!('serviceWorker' in navigator))throw Error('Этот браузер не поддерживает push. На iPhone добавьте сайт на экран «Домой» и откройте его оттуда.');
  const current=()=>webOperations.generation===expected&&auth.currentUser?.uid===user.uid;
  // Permission prompt must originate from a user gesture, never from login.
  const permission=prompt&&Notification.permission!=='granted'?await Notification.requestPermission():Notification.permission;
  if(permission!=='granted')throw Error('Разрешите уведомления в настройках сайта в браузере.');
  return webOperations.enqueue(async()=>{
    if(!current())return;
    const {getMessaging,getToken,isSupported}=await import('firebase/messaging');
    if(!await isSupported())throw Error('Push недоступен в этом браузере.');
    const registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    const token=await getToken(getMessaging(app),{vapidKey:VAPID_KEY,serviceWorkerRegistration:registration});
    if(!token)throw Error('Не удалось зарегистрировать устройство. Повторите позже.');
    if(!current())return;
    const authorization=await user.getIdToken();
    if(!current())return;
    await bindWebToken(token,authorization,'register');
    if(!current()){await bindWebToken(token,authorization,'unregister');return;}
    try{
      await pushIdentity(user.uid);
      if(!current()){await clearWebIdentity();await bindWebToken(token,authorization,'unregister');return;}
      rememberPush(token,user.uid);
    }catch(error){await bindWebToken(token,authorization,'unregister').catch(()=>undefined);throw error;}
  });
}
export async function enablePush():Promise<void> {
  if(isAndroidPush())return enableNativePush();
  if(isNativeRuntime())throw Error('Push на iPhone пока не подключён. Уведомления доступны внутри приложения в разделе с колокольчиком.');
  return enableWebPush(true);
}
function detachWebPush(){
  webOperations.invalidate();
  const user=auth.currentUser,{token,owner}=storedPush();
  const authorization=token&&user&&(!owner||owner===user.uid)?user.getIdToken():undefined;
  void authorization?.catch(()=>undefined);
  forgetPush();
  // Immediately hide the previous account; repeat inside the queue after any in-flight registration.
  const immediate=clearWebIdentity().catch(()=>undefined);
  return webOperations.enqueue(async()=>{
    await immediate;await clearWebIdentity().catch(()=>undefined);
    try{if(authorization&&token)await bindWebToken(token,await authorization,'unregister');}
    finally{
      const {getMessaging,deleteToken,isSupported}=await import('firebase/messaging');
      if(await isSupported())await deleteToken(getMessaging(app));
    }
  });
}
export async function disablePush() {
  if(isAndroidPush())return disableNativePush();
  if(isNativeRuntime())return;
  return detachWebPush();
}
export function pushEnabled() {if(isAndroidPush())return !!nativePushToken();if(isNativeRuntime())return false;try{const {token,owner}=storedPush();return typeof Notification!=='undefined'&&Notification.permission==='granted'&&!!token&&owner===auth.currentUser?.uid;}catch{return false;}}
export async function restorePush(uid:string) {
  await authReady;
  if(auth.currentUser?.uid!==uid)return;
  if(isAndroidPush()){if(nativePushToken())await enableNativePush(false);return;}
  if(isNativeRuntime())return;
  const {token,owner}=storedPush(),expected=webOperations.generation;
  // Previous versions lacked a local owner key; migrate only if the service worker already knows this account.
  let legacyOwner='';
  if(token&&!owner&&'caches' in window){const cache=await caches.open('sportbuddy-push-identity-v1');legacyOwner=await (await cache.match('/__push_identity'))?.text()||'';}
  if(webOperations.generation!==expected||auth.currentUser?.uid!==uid)return;
  if(token&&(owner||legacyOwner)===uid&&typeof Notification!=='undefined'&&Notification.permission==='granted')await enableWebPush(false);
  else await webOperations.enqueue(async()=>{if(webOperations.generation===expected&&auth.currentUser?.uid===uid&&!pushEnabled())await clearWebIdentity();});
}
export const loadNotificationSettings=()=>callServer<{settings:NotificationSettings}>('/api/notifications',{action:'settings'});
export const saveNotificationSettings=(settings:NotificationSettings)=>callServer<{settings:NotificationSettings}>('/api/notifications',{action:'settings',settings});
export const readNotifications=(ids:string[])=>callServer('/api/notifications',{action:'read',ids});
export function subscribeNotifications(uid:string,onData:(items:AppNotification[])=>void,onError:(failed:boolean)=>void) {
  if(isNativeRuntime())return pollNotificationInbox<AppNotification>({
    isCurrent:()=>auth.currentUser?.uid===uid,
    isVisible:()=>!document.hidden,
    read:async()=>{
      await authReady;
      const data=await callServer<{entries:AppNotification[]}>('/api/notifications',{action:'list'});
      if(!Array.isArray(data.entries))throw new Error('Не удалось загрузить уведомления');
      return data.entries.map(n=>({...n,time:new Date(Number((n as AppNotification & {createdAt:number}).createdAt)).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}));
    },onData,onError
  });
  let stopped=false,controller:AbortController|undefined,timer:ReturnType<typeof setTimeout>;
  async function connect(){
    await authReady;
    if(stopped)return;
    if(auth.currentUser?.uid!==uid){timer=setTimeout(connect,1000);return;}
    controller=new AbortController();
    try {
      const token=await auth.currentUser.getIdToken();
      if(stopped||auth.currentUser?.uid!==uid)return;
      const response=await fetch(apiBase()+'/api/notifications',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'stream'}),signal:controller.signal});
      if(!response.ok||!response.body)throw Error('Stream unavailable');
      const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
      while(!stopped){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let boundary;
        while((boundary=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,boundary);buffer=buffer.slice(boundary+1);if(!line)continue;const data=JSON.parse(line);
          if(!stopped&&Array.isArray(data.entries)&&auth.currentUser?.uid===uid){onError(false);onData(data.entries.map((n:AppNotification&{createdAt:number})=>({...n,time:new Date(n.createdAt).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})})));}
        }
      }
    }catch{if(!stopped&&auth.currentUser?.uid===uid)onError(true);}
    if(!stopped)timer=setTimeout(connect,10000);
  }
  void connect();return()=>{stopped=true;clearTimeout(timer);controller?.abort();};
}

export const testPush=()=>callServer('/api/notifications',{action:'test'});

// Capture credentials before sign-out, without delaying logout.
export function detachPushOnLogout() {
  if(isAndroidPush()){void disableNativePush().catch(()=>undefined);return;}
  if(isNativeRuntime())return;
  void detachWebPush().catch(()=>undefined);
}
