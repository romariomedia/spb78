import {parsePartnerApplication,parsePartnerApplications,type PartnerApplicationDraft} from './partnerOnboarding';
import {checkoutRequest,checkoutHandoff,type CheckoutPlan,type CheckoutSubject} from '../../shared/checkout-handoff.js';
import {parseBoxAnalytics,type BoxAnalyticsDays} from '../lib/boxAnalytics';
import {partnerPeriod} from './partnerAnalytics';
import {parseAdRequest,adId,type AdFormat} from './partnerAdRequests';
import type {BusinessLegalProfile,BusinessSubjectType,BusinessMetricRow,BusinessMetricSummary} from './businessBilling';
import {createRussianSessionTransport,RussianClientError,type RussianClientSession,type RussianTransport} from './russianSessionTransport';
export type PartnerVideoDraft={id:string;mediaType:'video';mimeType:'video/mp4';purpose:'partner-video';bytes:number};
export type PartnerLibraryVideo=PartnerVideoDraft&{createdAt:string;detachedAt:string|null};
export type PartnerLibraryPhoto={id:string;path:string;width:number;height:number;bytes:number;createdAt:string;detachedAt:string|null;attached:boolean};
export type PartnerCard={subjectType:'venue'|'massage';subjectId:string;city?:'spb'|'khb';requiredComplete?:boolean;revision:number;card:Record<string,unknown>;published:boolean;editable:boolean;mayPublish?:boolean;visibility?:'visible'|'draft'|'expired'|'paused'|'archived'};
export type LegalDraft=Omit<BusinessLegalProfile,'ready'|'errors'>;
export type LegalState={profile:BusinessLegalProfile;revision:number;offerVersion:string;legalVersion:string};
export type BusinessPlan={subjectType:BusinessSubjectType;label:string;monthlyRub:number;yearlyRub:number;standardMonthlyRub?:number;standardYearlyRub?:number;npdMonthlyRub?:number;npdYearlyRub?:number;promotionRub:number;promotionDays:7;revision:number};
export type BusinessEntry={subjectType:BusinessSubjectType;subjectId:string;label:string;ownerUserId:string;activeUntil:string|null;paidUntil:string|null;complimentaryUntil:string|null;foundingCoachUntil:string|null;promotedUntil:string|null;adminPaused:boolean;allowed:boolean;isPromoted:boolean;expiresSoon:boolean;series:BusinessMetricRow[];metrics:BusinessMetricSummary;finance:{revenue30Rub:number;testVolume30Rub:number;testManualReview30:number}};
export type CrmCursor={subjectType:BusinessSubjectType;subjectId:string};
export type ContractCursor={createdAt:string;id:string};
export type Contract={id:string;contractNumber:string;contractVersion:string;subjectType:BusinessSubjectType;subjectId:string;subjectLabel:string;product:'business_subscription'|'business_promotion';amountRub:number;currency:'RUB';createdAt:string;serviceStart:string;serviceUntil:string;test:boolean};
const invalid=()=>Error('Некорректный ответ коммерческого сервиса.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const str=(v:unknown,max=300,empty=false):string=>{if(typeof v!=='string'||v.length>max||!empty&&!v.trim())throw invalid();return v;};
const id=(v:unknown):string=>{const s=str(v,180);if(!/^[A-Za-z0-9_:-]+$/.test(s))throw invalid();return s;};
const type=(v:unknown):BusinessSubjectType=>{if(v!=='trainer'&&v!=='venue'&&v!=='massage')throw invalid();return v;};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw invalid();return v;};
const number=(v:unknown,max=Number.MAX_SAFE_INTEGER,integer=true):number=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max||integer&&!Number.isSafeInteger(v))throw invalid();return v;};
const date=(v:unknown):string=>{const s=str(v,64);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
const nullableDate=(v:unknown)=>v===null?null:date(v);
const arr=(v:unknown,max:number):unknown[]=>{if(!Array.isArray(v)||v.length>max)throw invalid();return v;};
const counts=(v:unknown)=>{const r=obj(v);return {views:number(r.views),clicks:number(r.clicks),leads:number(r.leads)};};
const draftFields={legalName:220,inn:12,ogrn:15,address:300,email:180,phone:40,representative:180,basis:180} as const;
export function legalDraft(profile:LegalDraft):LegalDraft{
 const entityType=profile.entityType;
 if(entityType!==''&&entityType!=='ip'&&entityType!=='self_employed'&&entityType!=='legal_entity')throw invalid();
 return {entityType,legalName:str(profile.legalName,220,true),inn:str(profile.inn,12,true),ogrn:str(profile.ogrn,15,true),address:str(profile.address,300,true),email:str(profile.email,180,true),phone:str(profile.phone,40,true),representative:str(profile.representative,180,true),basis:str(profile.basis,180,true)};
}
function legal(v:unknown):LegalState{
 const r=obj(v),p=obj(r.profile);
 const draft=legalDraft({entityType:p.entityType as LegalDraft['entityType'],...Object.fromEntries(Object.entries(draftFields).map(([k,max])=>[k,str(p[k],max,true)]))} as LegalDraft);
 return {profile:{...draft,ready:bool(p.ready),errors:arr(p.errors,20).map(e=>str(e,500))},revision:number(r.revision),offerVersion:str(r.offerVersion,100),legalVersion:str(r.legalVersion,100)};
}
function entry(v:unknown,uid:string):BusinessEntry{
 const r=obj(v),m=obj(r.metrics),f=obj(r.finance);
 if(r.ownerUserId!==uid||typeof r.checkoutAvailable!=='boolean')throw invalid();
 const series=arr(r.series,30).map(v=>{const x=obj(v),day=str(x.day,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))throw invalid();return {day,...counts(x)};});
 if(series.length!==30||series.some((x,i)=>i>0&&Date.parse(x.day)-Date.parse(series[i-1]!.day)!==86400000))throw invalid();
 const month=partnerPeriod(series,30),week=partnerPeriod(series,7),total30=counts(m.total30),total7=counts(m.total7);
 if(JSON.stringify(total30)!==JSON.stringify(month.totals)||JSON.stringify(total7)!==JSON.stringify(week.totals)||m.clickRate30!==(month.ctr??0)||m.conversion30!==(month.conversion??0))throw invalid();
 const allowed=bool(r.allowed),adminPaused=bool(r.adminPaused),isPromoted=bool(r.isPromoted);
 if(adminPaused&&allowed||isPromoted&&!allowed)throw invalid();
 return {subjectType:type(r.subjectType),subjectId:id(r.subjectId),label:str(r.label,180),ownerUserId:uid,activeUntil:nullableDate(r.activeUntil),paidUntil:nullableDate(r.paidUntil),complimentaryUntil:nullableDate(r.complimentaryUntil),foundingCoachUntil:nullableDate(r.foundingCoachUntil),promotedUntil:nullableDate(r.promotedUntil),allowed,adminPaused,isPromoted,expiresSoon:bool(r.expiresSoon),series,metrics:{total30:counts(m.total30),total7:counts(m.total7),conversion30:number(m.conversion30,Number.MAX_SAFE_INTEGER,false),clickRate30:number(m.clickRate30,Number.MAX_SAFE_INTEGER,false)},finance:{revenue30Rub:number(f.revenue30Rub,Number.MAX_SAFE_INTEGER,false),testVolume30Rub:number(f.testVolume30Rub,Number.MAX_SAFE_INTEGER,false),testManualReview30:number(f.testManualReview30)}};
}
function contract(v:unknown):Contract{
 const r=obj(v);
 if(r.product!=='business_subscription'&&r.product!=='business_promotion'||r.currency!=='RUB')throw invalid();
 return {id:id(r.id),contractNumber:str(r.contractNumber,100),contractVersion:str(r.contractVersion,100),subjectType:type(r.subjectType),subjectId:id(r.subjectId),subjectLabel:str(r.subjectLabel,180),product:r.product,amountRub:number(r.amountRub,10000000,false),currency:'RUB',createdAt:date(r.createdAt),serviceStart:date(r.serviceStart),serviceUntil:date(r.serviceUntil),test:bool(r.test)};
}
function partnerVideoDraft(v:unknown):PartnerVideoDraft{
 const r=obj(v);if(r.mediaType!=='video'||r.mimeType!=='video/mp4'||r.purpose!=='partner-video')throw invalid();
 const bytes=number(r.bytes,8*1024*1024);if(bytes<16)throw invalid();
 return {id:adId(r.id),mediaType:'video',mimeType:'video/mp4',purpose:'partner-video',bytes};
}
export function partnerCardVideoIds(card:Record<string,unknown>):string[]{
 const ids=card.partnerVideoIds;
 if(ids===undefined)return [];
 if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x)))throw invalid();
 return [...ids] as string[];
}
function partnerCard(v:unknown):PartnerCard{
 const r=obj(v);if(r.subjectType!=='venue'&&r.subjectType!=='massage')throw invalid();
 const card=obj(r.card),revision=number(r.revision);if(!revision||typeof card.name!=='string'||!card.name.trim())throw invalid();
 const visibility=r.visibility;if(visibility!==undefined&&!['visible','draft','expired','paused','archived'].includes(String(visibility)))throw invalid();
 if(r.city!==undefined&&r.city!=='spb'&&r.city!=='khb')throw invalid();
 partnerCardVideoIds(card);return {subjectType:r.subjectType,subjectId:id(r.subjectId),city:r.city,requiredComplete:r.requiredComplete===undefined?undefined:bool(r.requiredComplete),revision,card,published:bool(r.published),editable:bool(r.editable),mayPublish:r.mayPublish===undefined?undefined:bool(r.mayPublish),visibility:visibility as PartnerCard['visibility']};
}
export function createRussianBusinessClient({uid,sessionId,session,request}:{uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport}){
 const api=createRussianSessionTransport({session,request});
 const get=async(path:string,signal?:AbortSignal)=>obj(await api.get(uid,sessionId,path,signal));
 const post=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>obj(await api.post(uid,sessionId,path,body,signal));
 async function partnerPhoto<T>(path:string,init:RequestInit,parse:(r:Response)=>Promise<T>,signal?:AbortSignal,timeout=30000){
  const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,timeout);
  const check=async()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const current=await api.requireSession(uid,sessionId);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');return current;};
  try{
   const current=await check(),r=await request(path,{...init,headers:{...init.headers,Authorization:'Bearer '+current.accessToken},signal:c.signal,cache:'no-store',redirect:'error'});await check();
   if(!r.ok){const data=r.headers.get('content-type')?.includes('application/json')?obj(await r.json()):{};await check();throw new RussianClientError(r.status,typeof data.error==='string'?data.error:'UNAVAILABLE');}
   const result=await parse(r);await check();return result;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 async function configuration(signal?:AbortSignal){
   const r=await get('/business/state',signal);
   const checkoutAvailable=bool(r.checkoutAvailable),commercialOpen=bool(r.commercialOpen),enabled=bool(r.enabled);
   if(checkoutAvailable&&(!commercialOpen||!enabled))throw invalid();
   const plans=arr(r.plans,3).map(v=>{const p=obj(v);if(p.promotionDays!==7)throw invalid();const plan:BusinessPlan={subjectType:type(p.subjectType),label:str(p.label,180),standardMonthlyRub:p.standardMonthlyRub===undefined?undefined:number(p.standardMonthlyRub,1000000),standardYearlyRub:p.standardYearlyRub===undefined?undefined:number(p.standardYearlyRub,10000000),npdMonthlyRub:p.npdMonthlyRub===undefined?undefined:number(p.npdMonthlyRub,1000000),npdYearlyRub:p.npdYearlyRub===undefined?undefined:number(p.npdYearlyRub,10000000),monthlyRub:number(p.monthlyRub,1000000),yearlyRub:number(p.yearlyRub,10000000),promotionRub:number(p.promotionRub,1000000),promotionDays:7,revision:number(p.revision)};if(!plan.monthlyRub||!plan.yearlyRub||!plan.promotionRub||!plan.revision)throw invalid();return plan;});
   if(plans.length!==3||new Set(plans.map(p=>p.subjectType)).size!==3)throw invalid();
   const subscriptions=arr(r.subscriptions??(checkoutAvailable?null:[]),1000).map(v=>{const x=obj(v);
    if(x.ownerUserId!==uid)throw invalid();return {subjectType:type(x.subjectType),subjectId:id(x.subjectId),label:str(x.label,180),adminPaused:bool(x.adminPaused),allowed:bool(x.allowed),checkoutAvailable:bool(x.checkoutAvailable)};
   });
   if(new Set(subscriptions.map(x=>x.subjectType+':'+x.subjectId)).size!==subscriptions.length||subscriptions.some(x=>x.checkoutAvailable&&(!checkoutAvailable||x.adminPaused)))throw invalid();
   return {enabled,commercialOpen,tariffCategory:r.tariffCategory==='npd'?'npd' as const:'business' as const,commercialLaunchAt:date(r.commercialLaunchAt),plans,subscriptions,checkoutAvailable};
 }
 return {
  scopeKey:'supabase:'+uid+':'+sessionId,
  async applications(signal?:AbortSignal){return parsePartnerApplications(await get('/business/applications',signal));},
  async submitApplication(draft:PartnerApplicationDraft,requestId:string,signal?:AbortSignal){
   const next=parsePartnerApplication(await post('/business/applications',{...draft,requestId},signal));
   if(next.id!==requestId||next.subjectType!==draft.subjectType||next.city!==draft.city)throw invalid();return next;
  },
  async listCardVideos(row:PartnerCard,signal?:AbortSignal){
   if(!row.editable)throw invalid();
   const r=await get('/business/videos/list/'+row.subjectType+'/'+id(row.subjectId),signal);
   if(r.limit!==3)throw invalid();
   const used=number(r.used),usedBytes=number(r.usedBytes),items=arr(r.items,3).map(v=>{const x=obj(v);return {...partnerVideoDraft(x),createdAt:date(x.createdAt),detachedAt:nullableDate(x.detachedAt)};});
   if(new Set(items.map(x=>x.id)).size!==items.length||used<items.length||usedBytes<items.reduce((n,x)=>n+x.bytes,0))throw invalid();
   return {limit:3,used,usedBytes,items};
  },
  async uploadCardVideo(row:PartnerCard,file:Blob,signal?:AbortSignal){
   if(!row.editable||file.type!=='video/mp4'||!file.size||file.size>25*1024*1024)throw Error('Выберите MP4 до 25 МБ.');
   return partnerPhoto('/business/videos/upload/'+row.subjectType+'/'+id(row.subjectId),{method:'POST',headers:{'Content-Type':'video/mp4'},body:file},async r=>{
    if(!r.headers.get('content-type')?.includes('application/json'))throw invalid();return partnerVideoDraft(await r.json());
   },signal,150000);
  },
  async previewCardVideo(row:PartnerCard,asset:string,signal?:AbortSignal){
   return partnerPhoto('/business/videos/preview/'+row.subjectType+'/'+id(row.subjectId)+'/'+adId(asset),{method:'GET'},async r=>{
    if(!/^video\/mp4(?:;|$)/i.test(r.headers.get('content-type')||''))throw invalid();
    const reader=r.body?.getReader();if(!reader)throw invalid();let size=0;const chunks:BlobPart[]=[];
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>8*1024*1024)throw invalid();chunks.push(new Uint8Array(next.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    const blob=new Blob(chunks,{type:'video/mp4'});if(blob.size<16||await blob.slice(4,8).text()!=='ftyp')throw invalid();return blob;
   },signal);
  },
  async listCardPhotos(row:PartnerCard,signal?:AbortSignal){
   if(!row.editable)throw invalid();
   const r=await get('/business/photos/list/'+row.subjectType+'/'+id(row.subjectId),signal);
   if(r.limit!==24)throw invalid();
   const items=arr(r.items,24).map(v=>{const x=obj(v),asset=str(x.id,64);
    if(!/^[a-f0-9]{64}$/.test(asset)||x.path!=='/catalog-photos/asset-'+asset+'.webp')throw invalid();
    const width=number(x.width,1600),height=number(x.height,1600),bytes=number(x.bytes,524288);
    if(!width||!height||bytes<12)throw invalid();
    return {id:asset,path:x.path as string,width,height,bytes,createdAt:date(x.createdAt),detachedAt:nullableDate(x.detachedAt),attached:bool(x.attached)};
   });
   if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();
   return {limit:24,items};
  },
  async uploadCardPhoto(row:PartnerCard,file:Blob,signal?:AbortSignal){
   if(!row.editable||!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>10*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 10 МБ.');
   return partnerPhoto('/business/photos/upload/'+row.subjectType+'/'+id(row.subjectId),{method:'POST',headers:{'Content-Type':file.type},body:file},async r=>{
    if(!r.headers.get('content-type')?.includes('application/json'))throw invalid();const x=obj(await r.json()),asset=str(x.id,64);
    if(!/^[a-f0-9]{64}$/.test(asset)||x.path!=='/catalog-photos/asset-'+asset+'.webp')throw invalid();
    const width=number(x.width,1600),height=number(x.height,1600),bytes=number(x.bytes,524288);if(!width||!height||bytes<12)throw invalid();
    return {id:asset,path:x.path as string,width,height,bytes};
   },signal);
  },
  async previewCardPhoto(row:PartnerCard,asset:string,signal?:AbortSignal){
   if(!/^[a-f0-9]{64}$/.test(asset))throw invalid();
   return partnerPhoto('/business/photos/preview/'+row.subjectType+'/'+id(row.subjectId)+'/'+asset,{method:'GET'},async r=>{
    if(!/^image\/webp(?:;|$)/i.test(r.headers.get('content-type')||''))throw invalid();
    const reader=r.body?.getReader();if(!reader)throw invalid();let size=0;const chunks:BlobPart[]=[];
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>524288)throw invalid();chunks.push(new Uint8Array(next.value));}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    const blob=new Blob(chunks,{type:'image/webp'});if(blob.size<12||await blob.slice(0,4).text()!=='RIFF'||await blob.slice(8,12).text()!=='WEBP')throw invalid();return blob;
   },signal);
  },
  async adRequests(signal?:AbortSignal){
   const r=await get('/business/ad-requests',signal),items=arr(r.items,50).map(parseAdRequest);
   if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();return items;
  },
  async createAdRequest(row:PartnerCard,format:AdFormat,brief:string,requestId:string,signal?:AbortSignal){
   const next=parseAdRequest(await post('/business/ad-requests/create',{subjectType:row.subjectType,subjectId:id(row.subjectId),format,brief:str(brief.trim(),1500),requestId:adId(requestId)},signal));
   if(next.id!==requestId||next.subjectType!==row.subjectType||next.subjectId!==row.subjectId||next.format!==format||next.brief!==brief.trim())throw invalid();return next;
  },
  async cards(signal?:AbortSignal){
   const r=await get('/business/cards',signal),items=arr(r.items,100).map(partnerCard);
   const pilotFrom=date(r.pilotFrom),pilotUntil=date(r.pilotUntil),pilotActive=bool(r.pilotActive);
   if(Date.parse(pilotUntil)<=Date.parse(pilotFrom)||new Set(items.map(x=>x.subjectType+':'+x.subjectId)).size!==items.length||r.selfService!==true&&!pilotActive&&items.some(x=>x.editable&&x.mayPublish!==false))throw invalid();
   return {items,pilotFrom,pilotUntil,pilotActive,photoLibraryEnabled:r.photoLibraryEnabled===true,videoDraftsEnabled:r.videoDraftsEnabled===true,videoPublicationEnabled:r.videoDraftsEnabled===true&&r.videoPublicationEnabled===true};
  },
  async saveCard(row:PartnerCard,changes:Record<string,unknown>,published:boolean,signal?:AbortSignal){
   if('partnerVideoIds' in changes)partnerCardVideoIds(changes);
   const next=partnerCard(await post('/business/cards/save',{subjectType:row.subjectType,subjectId:id(row.subjectId),revision:number(row.revision),changes,published},signal));
   if(next.subjectId!==row.subjectId||next.subjectType!==row.subjectType||row.city!==undefined&&next.city!==row.city||next.revision!==row.revision+1||next.published!==published||'partnerVideoIds' in changes&&JSON.stringify(partnerCardVideoIds(next.card))!==JSON.stringify(changes.partnerVideoIds))throw invalid();
   return next;
  },
  async configuration(signal?:AbortSignal){return configuration(signal);},
  async prepareCheckout(subjectType:CheckoutSubject,subjectId:string,plan:CheckoutPlan,amountRub:number,pricingRevision:number,requestId:string,signal?:AbortSignal){
   const input=checkoutRequest({product:'business',subjectType,subjectId,plan,amountRub,pricingRevision,requestId}),cfg=await configuration(signal);
   const row=cfg.subscriptions.find(x=>x.subjectType===subjectType&&x.subjectId===subjectId),price=cfg.plans.find(x=>x.subjectType===subjectType);
   if(!cfg.checkoutAvailable||!cfg.commercialOpen||!row?.checkoutAvailable||row.adminPaused||!price||plan==='promotion'&&!row.allowed)throw Error('Оплата пока недоступна для размещения.');
   if(price.revision!==pricingRevision||(plan==='monthly'?price.monthlyRub:plan==='yearly'?price.yearlyRub:price.promotionRub)!==amountRub)throw Error('Тариф изменился. Обновите данные.');
   const legalState=legal(await get('/business/legal-profile',signal));if(!legalState.profile.ready)throw Error('Заполните реквизиты в разделе «Документы».');
   const result=checkoutHandoff(await post('/checkout/start',input,signal),input);await api.requireSession(uid,sessionId);if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');return result;
  },

  async boxAnalytics(days:BoxAnalyticsDays,signal?:AbortSignal){
   if(![7,30,90].includes(days))throw invalid();
   return parseBoxAnalytics(await post('/rewards/partner-analytics',{days},signal),days,true);
  },
  async dashboard(cursor:CrmCursor|null=null,signal?:AbortSignal){
   const r=await post('/business/dashboard',{limit:20,cursor},signal);
   if(r.metricsMeaning!=='deduplicated_interactions_not_confirmed_sales')throw invalid();
   const entries=arr(r.entries,20).map(x=>entry(x,uid));
   if(new Set(entries.map(e=>e.subjectType+':'+e.subjectId)).size!==entries.length)throw invalid();
   const c=r.nextCursor===null?null:obj(r.nextCursor);
   const nextCursor=c?{subjectType:type(c.subjectType),subjectId:id(c.subjectId)}:null;
   if(nextCursor&&JSON.stringify(nextCursor)===JSON.stringify(cursor))throw invalid();
   return {entries,nextCursor,generatedAt:date(r.generatedAt)};
  },
  async profile(signal?:AbortSignal){return legal(await get('/business/legal-profile',signal));},
  async saveProfile(profile:LegalDraft,revision:number,signal?:AbortSignal){
   const r=await post('/business/legal-profile',{profile:legalDraft(profile),revision:number(revision)},signal);
   const next=legal(r);if(r.ok!==true||next.revision!==revision+1)throw invalid();return next;
  },
  async contracts(cursor:ContractCursor|null=null,signal?:AbortSignal){
   const r=await post('/business/contracts',{limit:30,cursor},signal),contracts=arr(r.contracts,30).map(contract);
   if(new Set(contracts.map(c=>c.id)).size!==contracts.length)throw invalid();
   const c=r.nextCursor===null?null:obj(r.nextCursor);
   const nextCursor=c?{createdAt:date(c.createdAt),id:id(c.id)}:null;
   if(nextCursor&&JSON.stringify(nextCursor)===JSON.stringify(cursor))throw invalid();
   return {contracts,nextCursor};
  },
  async download(contract:Contract,signal?:AbortSignal){
   const c=id(contract.id),blob=await api.downloadRtf(uid,sessionId,'/business/contracts/download',{contractId:c},signal);
   await api.requireSession(uid,sessionId);
   if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');
   return {blob,filename:'SportBuddy78-'+(contract.test?'TEST-':'')+'contract-'+str(contract.contractNumber,100).replace(/[^A-Za-z0-9_-]/g,'_').slice(0,80)+'.rtf'};
  }
 };
}
export type RussianBusinessClient=ReturnType<typeof createRussianBusinessClient>;
