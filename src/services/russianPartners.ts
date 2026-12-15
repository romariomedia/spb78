import {createRussianSessionTransport} from './russianSessionTransport';
import {object,string,identifier,boolean,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
export function createRussianPartnerClient(options:RussianClientOptions){
 const api=createRussianSessionTransport(options);
 const videoEnd=(v:unknown)=>{const s=string(v,64);if(!Number.isFinite(Date.parse(s)))throw invalidSocial();return s;};
 const videoId=(v:unknown)=>{const s=string(v,64);if(!/^[a-f0-9]{64}$/.test(s))throw invalidSocial();return s;};
 const local=(v:unknown,campaignId?:string)=>{const s=string(v,300,true);if(s&&!/^\/catalog-photos\/partners\/[a-z0-9_-]+\.(webp|jpg|png)$/.test(s)&&!(campaignId&&s.startsWith('/campaign-images/'+campaignId+'/')&&/^[a-f0-9]{64}\.webp$/.test(s.slice(('/campaign-images/'+campaignId+'/').length))))throw invalidSocial();return s;};
 return {async readVideo(campaignId:string,assetId:string,signal?:AbortSignal){
  if(!/^[A-Za-z0-9_-]{1,180}$/.test(campaignId)||!/^[a-f0-9]{64}$/.test(assetId))throw invalidSocial();
  const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,30000);
  const check=async()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const s=await api.requireSession(options.uid,options.sessionId);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');return s;};
  try{
   const session=await check(),response=await options.request('/partners/campaign-videos/'+campaignId+'/'+assetId,{method:'GET',headers:{Authorization:'Bearer '+session.accessToken},signal:c.signal,cache:'no-store',redirect:'error'});await check();
   if(!response.ok||!/^video\/mp4(?:;|$)/i.test(response.headers.get('content-type')||'')||!response.body)throw invalidSocial();
   const reader=response.body.getReader(),chunks:Uint8Array<ArrayBuffer>[]=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(done)break;size+=value.byteLength;if(size>8388608){await reader.cancel();throw invalidSocial();}chunks.push(new Uint8Array(value));}}finally{reader.releaseLock();}
   await check();if(size<16)throw invalidSocial();const blob=new Blob(chunks,{type:'video/mp4'}),head=new Uint8Array(await blob.slice(0,16).arrayBuffer());await check();
   if(String.fromCharCode(...head.slice(4,8))!=='ftyp')throw invalidSocial();return blob;
  }finally{clearTimeout(timer);c.abort();signal?.removeEventListener('abort',abort);}
 },async list(s?:AbortSignal){const r=object(await api.get(options.uid,options.sessionId,'/partners/feed',s));const visible=boolean(r.visible),partners=array(r.partners,20,v=>{const p=object(v),ctaUrl=string(p.ctaUrl,1800,true);if(ctaUrl){const u=new URL(ctaUrl);if(u.protocol!=='https:'||u.username||u.password)throw invalidSocial();}const isAdvertising=boolean(p.isAdvertising),advertiserName=string(p.advertiserName,180,true),erid=string(p.erid,180,true);if(isAdvertising&&(!advertiserName||erid.length<5))throw invalidSocial();return {id:identifier(p.id,180),name:string(p.name,100),offerTitle:string(p.offerTitle,120),description:string(p.description,700),promoCode:string(p.promoCode,60,true),ctaLabel:string(p.ctaLabel,50,true),ctaUrl,coverUrl:local(p.coverUrl,identifier(p.id,180)),logoUrl:local(p.logoUrl),isAdvertising,advertiserName,erid,isFoundingPartner:boolean(p.isFoundingPartner),videoAssetId:p.videoAssetId===undefined?null:videoId(p.videoAssetId),videoEndsAt:p.videoAssetId===undefined?null:videoEnd(p.videoEndsAt)};});if(!visible&&partners.length||new Set(partners.map(p=>p.id)).size!==partners.length)throw invalidSocial();return {visible,partners};}};
}
