export type RussianClientSession={uid:string;sessionId:string;accessToken:string};
export type RussianTransport=(path:string,init:RequestInit)=>Promise<Response>;
export class RussianClientError extends Error{
 constructor(readonly status:number,readonly code:string){super(status===401?'Войдите в аккаунт заново.':'Не удалось выполнить запрос.');}
}
export function createRussianSessionTransport({session,request}:{session:()=>Promise<RussianClientSession|null>;request:RussianTransport}){
 async function requireSession(uid:string,sessionId:string){
  const current=await session();
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||current?.uid!==uid||current.sessionId!==sessionId||!current.accessToken||!sessionId)throw Error('Аккаунт изменился.');
  return current;
 }
 async function call(uid:string,sessionId:string,path:string,body:Record<string,unknown>|null,signal?:AbortSignal):Promise<unknown>{
  const current=await requireSession(uid,sessionId),controller=new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  const check=async()=>{if(controller.signal.aborted)throw new DOMException('Запрос отменён','AbortError');await requireSession(uid,sessionId);if(controller.signal.aborted)throw new DOMException('Запрос отменён','AbortError');};
  try{
   await check();
   const response=await request(path,{method:body===null?'GET':'POST',headers:{Authorization:'Bearer '+current.accessToken,...(body===null?{}:{'Content-Type':'application/json'})},...(body===null?{}:{body:JSON.stringify(body)}),signal:controller.signal,cache:'no-store',redirect:'error'});
   await check();
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('Некорректный ответ сервера.');
   const data:unknown=await response.json();await check();
   if(!response.ok){
    const value=data&&typeof data==='object'?(data as Record<string,unknown>):{};
    throw new RussianClientError(response.status,typeof value.error==='string'?value.error:'UNAVAILABLE');
   }
   return data;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 return {requireSession,post:(uid:string,sessionId:string,path:string,body:Record<string,unknown>,signal?:AbortSignal)=>call(uid,sessionId,path,body,signal),get:(uid:string,sessionId:string,path:string,signal?:AbortSignal)=>call(uid,sessionId,path,null,signal)};
}
