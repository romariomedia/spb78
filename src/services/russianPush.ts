import {createPushOperationQueue} from '../../shared/push-operation-queue.js';

type Session={uid:string;sessionId:string;accessToken:string};
type Device={token:string;platform:'android'|'web'|'ios'};
type Request=(path:string,init:RequestInit)=>Promise<Response>;
type Registration={uid:string;device:Device};
type RegistrationStore={load:()=>Registration|undefined;save:(value:Registration|undefined)=>void};

// Inject the new session provider and transport; no dependency on Firebase Auth.
export function createRussianPushClient({session,request,store}:{session:()=>Promise<Session|null>;request:Request;store?:RegistrationStore}){
 const queue=createPushOperationQueue();
 let registered=store?.load();
 const same=(a:Session|null,b:Session|null)=>!!a&&!!b&&a.uid===b.uid&&a.sessionId===b.sessionId;
 const uncertain=new Map<string,Device>();
 async function mutate(action:'register'|'revoke',device:Device,current:Session){
  const response=await request('/notifications/devices/'+action,{
   method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+current.accessToken},
   body:JSON.stringify(device),signal:AbortSignal.timeout(15000)
  });
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Не удалось обновить регистрацию уведомлений.');
  const result=await response.json();if(result?.[action==='register'?'registered':'revoked']!==true)throw Error('Регистрация уведомлений не подтверждена.');
 }
 return {
  register(device:Device){
   const expected=queue.generation;
   const requestedSession=session();
   return queue.enqueue(async()=>{
    const current=await requestedSession;
    if(!same(await session(),current))throw Error('Аккаунт изменился.');
    if(!current||expected!==queue.generation)throw Error('Аккаунт изменился.');
    uncertain.set(device.token,device);
    await mutate('register',device,current);
    const latest=await session();
    if(expected!==queue.generation||!same(latest,current)){
     await mutate('revoke',device,current);uncertain.delete(device.token);throw Error('Аккаунт изменился.');
    }
    const previous=registered;
    if(previous?.uid===current.uid&&previous.device.token!==device.token)await mutate('revoke',previous.device,current);
    if(expected!==queue.generation||!same(await session(),current)){await mutate('revoke',device,current);uncertain.delete(device.token);throw Error('Аккаунт изменился.');}
    registered={uid:current.uid,device};uncertain.delete(device.token);
    store?.save(registered);
   });
  },
  revokeBeforeLogout(){
   queue.invalidate();
   return queue.enqueue(async()=>{
    const current=await session();
    if(!current)return;
    if(registered?.uid===current.uid)uncertain.set(registered.device.token,registered.device);
    let failed=false;for(const device of uncertain.values()){try{await mutate('revoke',device,current);uncertain.delete(device.token);}catch{failed=true;}}
    if(failed)throw Error('Не удалось подтвердить отвязку уведомлений.');
    registered=undefined;store?.save(undefined);
   });
  }
 };
}
