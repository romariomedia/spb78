import {createPushOperationQueue} from '../../shared/push-operation-queue.js';

type Session={uid:string;accessToken:string};
type Device={token:string;platform:'android'|'web'|'ios'};
type Request=(path:string,init:RequestInit)=>Promise<Response>;
type Registration={uid:string;device:Device};
type RegistrationStore={load:()=>Registration|undefined;save:(value:Registration|undefined)=>void};

// Inject the new session provider and transport; no dependency on Firebase Auth.
export function createRussianPushClient({session,request,store}:{session:()=>Promise<Session|null>;request:Request;store?:RegistrationStore}){
 const queue=createPushOperationQueue();
 let registered=store?.load();
 async function mutate(action:'register'|'revoke',device:Device,current:Session){
  const response=await request('/notifications/devices/'+action,{
   method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+current.accessToken},
   body:JSON.stringify(device),signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error('Не удалось обновить регистрацию уведомлений.');
 }
 return {
  register(device:Device){
   const expected=queue.generation;
   const requestedSession=session();
   return queue.enqueue(async()=>{
    const current=await requestedSession;
    if((await session())?.uid!==current?.uid)return;
    if(!current||expected!==queue.generation)return;
    await mutate('register',device,current);
    const latest=await session();
    if(expected!==queue.generation||latest?.uid!==current.uid){
     await mutate('revoke',device,current);return;
    }
    const previous=registered;
    if(previous?.uid===current.uid&&previous.device.token!==device.token)await mutate('revoke',previous.device,current);
    registered={uid:current.uid,device};
    store?.save(registered);
   });
  },
  revokeBeforeLogout(){
   queue.invalidate();
   return queue.enqueue(async()=>{
    const current=await session();
    if(registered&&current?.uid===registered.uid){
     await mutate('revoke',registered.device,current);
     registered=undefined;
     store?.save(undefined);
    }
   });
  }
 };
}
