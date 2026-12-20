import type {RussianAuthController} from './russianAuth';
import type {nativeRunGps} from './nativeRunGps';
import {createRussianNativeRunCoordinator} from './russianNativeRun';
import {russianRunStorageKey} from './russianRuns';
export type NativeRunDriver=Pick<typeof nativeRunGps,'stopOther'|'start'|'snapshot'|'pause'|'clear'|'enableNotification'>;
type State={scope:string;status:'pending'|'ready'|'error'|'unavailable'};
type Auth=Pick<RussianAuthController,'getAccount'|'subscribe'>;
/** Single app-lifetime subscriber, independent of screen mount/StrictMode.
 * Session identity is local and synchronous, so an offline ride does not require token refresh.
 * No recording is started by a login. */
export function createRussianNativeLifecycle({auth,bridge,available}:{auth:Auth;bridge:NativeRunDriver;available:boolean}){
 const coordinator=createRussianNativeRunCoordinator({bridge,session:async()=>auth.getAccount()});
 let state:State={scope:'',status:available?'pending':'unavailable'},epoch=0,disposed=false;
 const listeners=new Set<()=>void>();
 const emit=(next:State)=>{state=next;for(const listener of listeners)listener();};
 const scopeOf=()=>{const a=auth.getAccount();return a?'supabase:'+a.uid+':'+a.sessionId:'';};
 let lastScope:string|null=null;
 function change(force=false){
  if(disposed||!available)return;
  const initial=lastScope===null;
  const scope=scopeOf();if(!force&&scope===lastScope)return;lastScope=scope;
  const account=auth.getAccount(),version=++epoch;
  // Invalidate queued commands synchronously, including a same-user new login.
  // On cold restore activate() keeps the current owner's recording and stops all others.
  const stopped=initial&&account?Promise.resolve():coordinator.deactivate();
  emit({scope,status:'pending'});
  void stopped.then(async()=>{if(version!==epoch||disposed)return;if(account)await coordinator.activate(account.uid);if(version===epoch&&!disposed)emit({scope,status:'ready'});}).catch(()=>{if(version===epoch&&!disposed)emit({scope,status:'error'});});
 }
 const unsubscribe=auth.subscribe(()=>change());change();
 function requireScope(scope:string,uid:string,owner:string){
  if(disposed||state.status!=='ready'||state.scope!==scope||scopeOf()!==scope||owner!==russianRunStorageKey(uid))throw Error('GPS-сессия изменилась.');
 }
 return {
  getSnapshot:()=>state,
  subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
  retry(){change(true);},
  driver(scope:string,uid:string):NativeRunDriver{
   const owner=russianRunStorageKey(uid);
   const check=(v=owner)=>requireScope(scope,uid,v);
   return {
    async stopOther({keepUid}){if(keepUid!==owner)throw Error('GPS-владелец не подтверждён.');check(keepUid);await coordinator.confirmOwner(uid);},
    async start({uid:local,...options}){check(local);const r=await coordinator.start(uid,options);if(!r.accepted)throw Error('GPS не запущен.');return r;},
    async snapshot({uid:local,after}){check(local);return coordinator.snapshot(uid,after);},
    async pause({uid:local,runId,after}){check(local);return coordinator.pause(uid,runId,after);},
    async clear({uid:local,runId}){check(local);return coordinator.clear(uid,runId);},
    async enableNotification(){check();await coordinator.confirmOwner(uid);const r=await bridge.enableNotification();check();await coordinator.confirmOwner(uid);return r;}
   };
  },
  dispose(){disposed=true;epoch++;unsubscribe();listeners.clear();return available?coordinator.deactivate():Promise.resolve();}
 };
}
export type RussianNativeLifecycle=ReturnType<typeof createRussianNativeLifecycle>;
