import {parseRecoveryKinds} from '../../shared/recovery-catalog.js';
import {catalogPhoto,catalogPhotos} from '../../shared/catalog-photos.js';
import type {CityId} from '../../shared/cities.js';
import type {SportVenue} from '../lib/venues';
import type {MassageListing} from './massage';
import {validVenueCoordinates} from '../../shared/venue-location.js';
import {createRussianSessionTransport,type RussianClientSession,type RussianTransport} from './russianSessionTransport';
export type PlaceEventType='view'|'click'|'lead';
export type PlaceEventTarget='card'|'profile'|'website'|'phone'|'booking'|'training'|'directions';
type PublicMassageListing=MassageListing&{coordinates?:{lat:number;lng:number}};
export interface PlaceCatalogSource{
 scopeKey:string;
 readPartnerVideo?:(type:'venue'|'massage',id:string,asset:string,signal?:AbortSignal)=>Promise<Blob>;
 loadVenues:(city:CityId,signal?:AbortSignal)=>Promise<SportVenue[]>;
 loadMassage:(city:CityId,signal?:AbortSignal)=>Promise<PublicMassageListing[]>;
 track:(type:'venue'|'massage',id:string,event:PlaceEventType,target:PlaceEventTarget)=>Promise<void>;
}
type Cursor={type:'venue'|'massage';city:CityId;promoted:boolean;id:string};
const invalid=()=>Error('Некорректный ответ каталога.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const idOk=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
function str(v:unknown,max:number,required=false):string{
 if(v===undefined||v===null){if(required)throw invalid();return '';}
 if(typeof v!=='string'||v.length>max||required&&!v.trim())throw invalid();return v;
}
function url(v:unknown,booking=false):string{
 const s=str(v,1800);if(!s)return '';
 if(booking&&/^tel:\+?[\d ()-]{5,25}$/.test(s))return s;
 try{const u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{/* invalid */}
 throw invalid();
}
function strings(v:unknown,max:number,count:number,required=false):string[]{
 if(v===undefined&&!required)return [];
 if(!Array.isArray(v)||v.length>count||required&&!v.length)throw invalid();
 return v.map(x=>str(x,max,true));
}
function numeric(v:unknown,max:number,integer=false):number|undefined{
 if(v==null)return undefined;if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max||integer&&!Number.isSafeInteger(v))throw invalid();return v;
}
function base(v:unknown):Record<string,unknown>&{id:string;isPublished:true;isPromoted:boolean}{
 const r=obj(v);if(!idOk(r.id)||r.isPublished!==true||r.archived===true||typeof r.isPromoted!=='boolean')throw invalid();
 return {...r,id:r.id,isPublished:true as const,isPromoted:r.isPromoted};
}
const videoId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
function videos(v:unknown):string[]{
 if(v===undefined)return [];
 if(!Array.isArray(v)||v.length>3||!v.every(videoId)||new Set(v).size!==v.length)throw invalid();
 return [...v];
}
function venue(v:unknown):SportVenue{
 const r=base(v),status=r.status;
 if(status!=='curated'&&status!=='needs_confirmation'&&status!=='restricted')throw invalid();
 const p=r.coordinates;
 return {id:r.id,name:str(r.name,160,true),address:str(r.address,300,true),sports:strings(r.sports,60,12,true),status,
 networkId:str(r.networkId,80)||undefined,checkedAt:str(r.checkedAt,10)||undefined,phone:str(r.phone,80)||undefined,hours:str(r.hours,180)||undefined,priceText:str(r.priceText,180)||undefined,priceManagedByPartner:r.priceManagedByPartner===true,priceUpdatedAt:str(r.priceUpdatedAt,64)||undefined,description:str(r.description,3000)||undefined,note:str(r.note,1000)||undefined,contactName:str(r.contactName,160)||undefined,website:url(r.website)||undefined,
 ratingSource:url(r.ratingSource)||undefined,priceSource:url(r.priceSource)||undefined,priceNote:str(r.priceNote,500)||undefined,priceValidThrough:str(r.priceValidThrough,10)||undefined,
 coordinates:validVenueCoordinates(p)?p as {lat:number;lng:number}:undefined,rating:numeric(r.rating,5),reviews:numeric(r.reviews,Number.MAX_SAFE_INTEGER,true),photos:catalogPhotos(r.photos),amenities:strings(r.amenities,80,20),isVerified:r.isVerified===true,isPublished:true,isPromoted:r.isPromoted,catalogAuthoritative:true,partnerVideoIds:videos(r.partnerVideoIds)};
}
function massage(v:unknown):PublicMassageListing{
 const r=base(v),providerType=r.providerType;
 if(providerType!=='salon'&&providerType!=='private'||!Array.isArray(r.media)||r.media.length>8)throw invalid();
 const media:MassageListing['media']=r.media.map(x=>{const m=obj(x);if(m.type!=='image'&&m.type!=='video')throw invalid();return {type:m.type,url:m.type==='image'?catalogPhoto(m.url):url(str(m.url,1800,true))};});
 const research=r.research==null?undefined:obj(r.research);
 const rating=research?numeric(research.rating,5):undefined,reviewCount=research?numeric(research.reviewCount,Number.MAX_SAFE_INTEGER,true):undefined;
 if(research&&(rating===undefined||reviewCount===undefined||!/^\d{4}-\d{2}-\d{2}$/.test(str(research.checkedAt,10))))throw invalid();
 const recoveryKinds=parseRecoveryKinds(r.recoveryKinds);
 const medical=r.medicalLicense==null?undefined:obj(r.medicalLicense);
 const medicalLicense=medical?{number:str(medical.number,100,true),url:url(str(medical.url,1800,true)),checkedAt:str(medical.checkedAt,10,true),verified:medical.verified===true}:undefined;
 if(recoveryKinds.includes('hyperbaric')&&(!medicalLicense?.verified||!/^\d{4}-\d{2}-\d{2}$/.test(medicalLicense.checkedAt)||providerType!=='salon'||!research))throw invalid();
 if(research?.reviewCountKind!=null&&research.reviewCountKind!=='ratings'&&research.reviewCountKind!=='reviews')throw invalid();
 const priceSourceUrl=research?url(research.priceSourceUrl):'',priceCheckedAt=research?str(research.priceCheckedAt??'',10):'';
 if((priceSourceUrl||priceCheckedAt)&&(!priceSourceUrl||!/^\d{4}-\d{2}-\d{2}$/.test(priceCheckedAt)))throw invalid();
 return {id:r.id,providerType,recoveryKinds,medicalLicense,photoNote:str(r.photoNote??'',300),coordinates:providerType==='salon'&&validVenueCoordinates(r.coordinates)?r.coordinates as {lat:number;lng:number}:undefined,name:str(r.name,100,true),description:str(r.description,5000,true),services:str(r.services,2000),priceText:str(r.priceText,1500,true),priceManagedByPartner:r.priceManagedByPartner===true,priceUpdatedAt:str(r.priceUpdatedAt,64)||undefined,address:str(r.address,300,true),district:str(r.district,100),hours:str(r.hours,300),phone:str(r.phone,40),bookingUrl:url(str(r.bookingUrl,1800,true),true),media,partnerVideoIds:videos(r.partnerVideoIds),isPublished:true,isPromoted:r.isPromoted,research:research?{rating:rating!,reviewCount:reviewCount!,checkedAt:str(research.checkedAt,10),reviewUrl:url(str(research.reviewUrl,1800,true)),officialUrl:url(str(research.officialUrl,1800,true)),photoSourceUrl:url(research.photoSourceUrl),...(research.reviewCountKind?{reviewCountKind:research.reviewCountKind}:{}),...(priceSourceUrl?{priceSourceUrl,priceCheckedAt}:{})}:undefined};
}
/** A new instance per authenticated login. No Firebase, persistent cache,
 * bundled-card fallback or stage key. The caller must replace it on logout. */
export function createRussianPlaceClient({uid,sessionId,session,request}:{uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport}):PlaceCatalogSource{
 const api=createRussianSessionTransport({session,request});
 async function load<T extends {id:string;isPromoted?:boolean}>(type:Cursor['type'],city:CityId,parse:(v:unknown)=>T,signal?:AbortSignal):Promise<T[]>{
  if(city!=='spb'&&city!=='khb')throw invalid();
  const rows:T[]=[],ids=new Set<string>(),cursors=new Set<string>();
  let cursor:Cursor|null=null;
  for(let page=0;page<25;page++){
   const data=obj(await api.post(uid,sessionId,'/places/list',{subjectType:type,city,limit:100,cursor},signal));
   if(data.authoritative!==true||!Array.isArray(data.items)||data.items.length>100||!('nextCursor' in data))throw invalid();
   const items=data.items.map(parse);
   for(const item of items){if(ids.has(item.id))throw invalid();ids.add(item.id);rows.push(item);}
   if(data.nextCursor===null){await api.requireSession(uid,sessionId);if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');return rows;}
   const next=obj(data.nextCursor),last=items[items.length-1];
   if(!last||next.type!==type||next.city!==city||next.id!==last.id||next.promoted!==last.isPromoted||typeof next.promoted!=='boolean'||!idOk(next.id))throw invalid();
   cursor={type,city,promoted:next.promoted,id:next.id};
   const key=JSON.stringify(cursor);if(cursors.has(key))throw invalid();cursors.add(key);
  }
  throw Error('Каталог изменился. Обновите список.');
 }
 return {
  scopeKey:'supabase:'+uid+':'+sessionId,
  loadVenues:(city,signal)=>load('venue',city,venue,signal),
  loadMassage:(city,signal)=>load('massage',city,massage,signal),
  async readPartnerVideo(type,id,asset,signal){
   if(!['venue','massage'].includes(type)||!idOk(id)||!videoId(asset))throw invalid();
   const c=new AbortController(),abort=()=>c.abort();
   if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,30000);
   const check=async()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const current=await api.requireSession(uid,sessionId);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');return current;};
   try{
    const current=await check(),r=await request('/places/videos/read/'+type+'/'+id+'/'+asset,{method:'GET',headers:{Authorization:'Bearer '+current.accessToken},signal:c.signal,cache:'no-store',redirect:'error'});
    await check();
    if(!r.ok||!/^video\/mp4(?:;|$)/i.test(r.headers.get('content-type')||''))throw Error('Видео недоступно.');
    const limit=8*1024*1024,declared=r.headers.get('content-length');
    if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit)){await r.body?.cancel().catch(()=>{});throw invalid();}
    const reader=r.body?.getReader();if(!reader)throw invalid();
    const chunks:BlobPart[]=[];let size=0;
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>limit)throw invalid();chunks.push(new Uint8Array(next.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    const blob=new Blob(chunks,{type:'video/mp4'});
    if(blob.size<16||await blob.slice(4,8).text()!=='ftyp')throw invalid();
    await check();return blob;
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  },
  async track(type,id,event,target){
   // Analytics is best-effort; do not retry, queue or fall back to another identity.
   try{if(idOk(id))await api.post(uid,sessionId,'/business/event',{subjectType:type,subjectId:id,eventType:event,target});}catch{/* optional metric */}
  }
 };
}

