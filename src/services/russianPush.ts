import {createPushOperationQueue} from '../../shared/push-operation-queue.js';

type Session={uid:string;accessToken:string};
type Device={token:string;platform:'android'|'web'|'ios'};
type Request=(path:string,init:RequestInit)=>Promise<Response>;

// Inject the new session provider and transport; no dependency on Firebase Auth.
export function createRussianPushClient({session,request}:{session:()=>Promise<Session|null>;request:Request}){
 const queue=createPushOperationQueue();
 let registered:{uid:string;device:Device}|undefined;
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
   return queue.enqueue(async()=>{
    const current=await session();
    if(!current||expected!==queue.generation)return;
    await mutate('register',device,current);
    const latest=await session();
    if(expected!==queue.generation||latest?.uid!==current.uid){
     await mutate('revoke',device,current);return;
    }
    const previous=registered;
    registered={uid:current.uid,device};
    if(previous?.uid===current.uid&&previous.device.token!==device.token)await mutate('revoke',previous.device,current);
   });
  },
  revokeBeforeLogout(){
   queue.invalidate();
   return queue.enqueue(async()=>{
    const current=await session();
    if(registered&&current?.uid===registered.uid){
     await mutate('revoke',registered.device,current);
     registered=undefined;
    }
   });
  }
 };
}
