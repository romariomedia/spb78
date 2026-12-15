import {createRussianSessionTransport,RussianClientError} from './russianSessionTransport';
import {object,count,number,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
import {uuid} from './russianSportId';
export type ImagePurpose='avatar'|'portfolio'|'feed-image'|'story-image';
export type PhotoProfile={avatarAssetId:string|null;portfolioAssetIds:string[];revision:number};
const max=10*1024*1024;
function profile(v:unknown):PhotoProfile{
 const r=object(v),portfolioAssetIds=array(r.portfolioAssetIds,5,uuid);
 if(new Set(portfolioAssetIds).size!==portfolioAssetIds.length)throw invalidSocial();
 return {avatarAssetId:r.avatarAssetId===null?null:uuid(r.avatarAssetId),portfolioAssetIds,revision:count(r.revision)};
}
export function createRussianImageClient(options:RussianClientOptions){
 const {uid,sessionId,request}=options,api=createRussianSessionTransport(options);
 async function binary<T>(path:string,init:RequestInit,parse:(r:Response,check:()=>Promise<unknown>)=>Promise<T>,signal?:AbortSignal,timeout=30000){
  const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,timeout);
  const check=async()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const s=await api.requireSession(uid,sessionId);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');return s;};
  try{
   const s=await check(),r=await request(path,{...init,headers:{...init.headers,Authorization:'Bearer '+s.accessToken},signal:c.signal,cache:'no-store',redirect:'error'});
   await check();
   if(!r.ok){const data=r.headers.get('content-type')?.includes('application/json')?object(await r.json()):{};await check();throw new RussianClientError(r.status,typeof data.error==='string'?data.error:'UNAVAILABLE');}
   const value=await parse(r,check);await check();return value;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 return Object.freeze({
  async upload(file:Blob,purpose:ImagePurpose,signal?:AbortSignal){
   if(!['avatar','portfolio','feed-image','story-image'].includes(purpose)||!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>max)throw Error('Выберите JPEG, PNG или WebP до 10 МБ.');
   return binary('/images/upload/'+purpose,{method:'POST',headers:{'Content-Type':file.type},body:file},async(r,check)=>{
    if(!r.headers.get('content-type')?.includes('application/json'))throw invalidSocial();
    const x=object(await r.json());await check();
    if(x.purpose!==purpose||x.mediaType!=='image'||x.mimeType!=='image/jpeg'||'publicUrl' in x||'url' in x)throw invalidSocial();
    return {id:uuid(x.id),purpose,bytes:number(count(x.bytes),1,max),mimeType:'image/jpeg' as const};
   },signal);
  },
  async uploadVideo(file:Blob,signal?:AbortSignal,purpose:'feed-video'|'story-video'='feed-video'){
   if(file.type!=='video/mp4'||!file.size||file.size>25*1024*1024)throw Error('Выберите MP4 до 25 МБ и 30 секунд.');
   return binary(purpose==='story-video'?'/videos/story-upload':'/videos/upload',{method:'POST',headers:{'Content-Type':'video/mp4'},body:file},async(r,check)=>{
    if(!r.headers.get('content-type')?.includes('application/json'))throw invalidSocial();
    const x=object(await r.json());await check();
    if(x.purpose!==purpose||x.mediaType!=='video'||x.mimeType!=='video/mp4'||'url' in x||'publicUrl' in x)throw invalidSocial();
    return {id:uuid(x.id),purpose,bytes:number(count(x.bytes),1,8*1024*1024),mimeType:'video/mp4' as const};
   },signal,150000);
  },
  async readVideo(id:string,signal?:AbortSignal){
   return binary('/videos/read/'+uuid(id),{method:'GET'},async(r,check)=>{
    if(!/^video\/mp4(?:;|$)/i.test(r.headers.get('content-type')||''))throw invalidSocial();
    const reader=r.body?.getReader();if(!reader)throw invalidSocial();let size=0;const chunks:BlobPart[]=[];
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>8*1024*1024)throw invalidSocial();chunks.push(new Uint8Array(next.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    await check();const blob=new Blob(chunks,{type:'video/mp4'});
    if(blob.size<16||await blob.slice(4,8).text()!=='ftyp')throw invalidSocial();return blob;
   },signal);
  },
  async profile(signal?:AbortSignal){return profile(await api.get(uid,sessionId,'/images/profile',signal));},
  async setProfile(input:PhotoProfile,signal?:AbortSignal){const p=profile(input),next=profile(await api.post(uid,sessionId,'/images/profile',p,signal));if(next.revision!==p.revision+1||next.avatarAssetId!==p.avatarAssetId||JSON.stringify(next.portfolioAssetIds)!==JSON.stringify(p.portfolioAssetIds))throw invalidSocial();return next;},
  async read(id:string,signal?:AbortSignal){
   return binary('/images/read/'+uuid(id),{method:'GET'},async(r,check)=>{
    if(!/^image\/jpeg(?:;|$)/i.test(r.headers.get('content-type')||''))throw invalidSocial();
    const reader=r.body?.getReader();if(!reader)throw invalidSocial();let size=0;const chunks:BlobPart[]=[];
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>max)throw invalidSocial();chunks.push(new Uint8Array(next.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    await check();const blob=new Blob(chunks,{type:'image/jpeg'}),sig=new Uint8Array(await blob.slice(0,3).arrayBuffer());
    if(blob.size<4||sig[0]!==255||sig[1]!==216||sig[2]!==255)throw invalidSocial();return blob;
   },signal);
  }
 });
}
