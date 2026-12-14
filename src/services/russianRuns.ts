import {createRunSyncClient,RunApiError} from './runSyncClient';
type Session={uid:string;accessToken:string;sessionId:string};
type Transport=(path:string,init:RequestInit)=>Promise<Response>;
const validUid=(uid:string)=>/^[A-Za-z0-9_-]{1,128}$/.test(uid);
export function russianRunStorageKey(uid:string){
 if(!validUid(uid))throw Error('Некорректный аккаунт.');
 return 'supabase:'+uid;
}
const errorMessages:Record<string,string>={
 RUN_CONSENT_REQUIRED:'Подтвердите сохранение GPS-треков.',
 RUN_RANK_CONSENT_REQUIRED:'Подтвердите публикацию результата.',
 RUN_DELETED:'Пробежка была удалена.',
 RUN_CONFLICT:'Пробежка с этим идентификатором уже сохранена.',
 RUN_RATE_LIMIT:'Слишком много запросов. Повторите через минуту.',
 RUN_QUOTA:'Хранилище пробежек заполнено.',
 RUN_ACCESS_DENIED:'Нет доступа к истории.',
 RUN_BODY_LIMIT:'Слишком большой GPS-трек.'
};
/** Explicit transport/session injection; never embeds an operator key, never
 * falls back to Firebase. A new login must have a new sessionId, refresh must
 * preserve it. Storage key applies to drafts, queue, consent and local history. */
export function createRussianRunClient({session,request,online}:{session:()=>Promise<Session|null>;request:Transport;online?:()=>boolean}){
 async function requireSession(uid:string){
  const current=await session();
  if(!validUid(uid)||current?.uid!==uid||!current.accessToken||!current.sessionId)throw Error('Аккаунт изменился.');
  return current;
 }
 async function checkUser(uid:string){await requireSession(uid);}
 async function call<T>(uid:string,body:Record<string,unknown>):Promise<T>{
  const current=await requireSession(uid),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await request('/run/personal',{method:'POST',headers:{Authorization:'Bearer '+current.accessToken,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,cache:'no-store',redirect:'error'});
   const latest=await requireSession(uid);
   if(latest.sessionId!==current.sessionId)throw Error('Аккаунт изменился.');
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('Сервер вернул некорректный ответ.');
   const data:unknown=await response.json();
   if((await requireSession(uid)).sessionId!==current.sessionId)throw Error('Аккаунт изменился.');
   if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Сервер вернул некорректные данные.');
   const result=data as Record<string,unknown>;
   if(!response.ok){
    const code=typeof result.code==='string'?result.code:typeof result.error==='string'?result.error:'RUN_UNAVAILABLE';
    throw new RunApiError(errorMessages[code]||(response.status===422?'GPS-трек не прошёл проверку.':response.status===401?'Войдите в аккаунт заново.':'Не удалось синхронизировать историю.'),response.status,code);
   }
   if(body.action==='list'&&(!Array.isArray(result.runs)||!Array.isArray(result.deletedIds)||!('nextCursor' in result)))throw Error('Сервер вернул некорректную историю.');
   if(['save','get'].includes(String(body.action))&&(!result.run||typeof result.run!=='object'||(result.run as {id?:unknown}).id!==body.id))throw Error('Сервер вернул некорректную пробежку.');
   if(body.action==='delete'&&result.deleted!==true)throw Error('Удаление не подтверждено.');
   if(body.action==='leaderboard'&&(typeof result.available!=='boolean'||!Array.isArray(result.entries)))throw Error('Сервер вернул некорректный рейтинг.');
   return result as T;
  }finally{clearTimeout(timer);}
 }
 return createRunSyncClient({checkUser,request:call,storageKey:russianRunStorageKey,online});
}
