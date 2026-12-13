import {normalizePartnerPlacements,appearsInPlacement} from '../shared/partner-placements.js';
import {validDay,pilotDay} from '../shared/partner-commercial.js';
import {AD_RULES_VERSION} from '../shared/partner-ad-rules.js';
import {sanitizePartner,partnerIsPublished} from './partners.js';
import {createHash} from 'node:crypto';
export const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export const campaignId=v=>{if(typeof v!=='string'||!/^[-\w]{1,128}$/.test(v))throw fail('Некорректный идентификатор.');return v;};
export const activeAccount=snap=>{if(!snap.exists||snap.data()?.enabled!==true)throw fail('Доступ к SB78 Business не предоставлен.',403);return snap.data();};
export const ownCampaign=(snap,uid)=>{if(!snap.exists||snap.data()?.businessOwnerId!==uid)throw fail('Кампания не найдена.',404);return snap.data();};
export function assertRevision(item,revision){if(!Number.isInteger(revision)||revision!==item.revision)throw fail('Кампания изменилась. Обновите список.',409);}
export function partnerContent(input,account){
 const fields=['offerTitle','description','promoCode','ctaLabel','ctaUrl','logoUrl','coverUrl','mediaUrl','mediaType','startAt','endAt','advertiserName','advertiserInn'];
 const safe=Object.fromEntries(fields.map(key=>[key,input?.[key]]));
 return sanitizePartner({...safe,name:account.name,isActive:false,isAdvertising:true,priority:50});
}
export function reviewCampaign(item,operation,input,now=Date.now()){
 if(!item.businessOwnerId)throw fail('Это не кампания SB78 Business.',404);
 if(operation==='approve'){
  if(item.reviewStatus!=='pending')throw fail('Кампания не ожидает модерации.',409);
  if(item.rulesVersion!==AD_RULES_VERSION||!item.rulesAcceptedAt||item.rulesAcceptedRevision!==item.revision)throw fail('Партнёр должен повторно отправить кампанию с подтверждением актуальных правил.',409);
  if(input.moderationConfirmed!==true)throw fail('Подтвердите проверку правил, прав на материалы, условий и маркировки.');
  if(input.reportingConfirmed!==true)throw fail('Подтвердите рабочий процесс ОРД/ЕРИР и ответственного за отчётность.');
  if(!validDay(input.adContractDate)||input.adContractDate>pilotDay(now))throw fail('Укажите фактическую дату согласованного договора.');
  if(typeof input.adContractNumber!=='string'||input.adContractNumber.trim().length<2)throw fail('Укажите договор или иное документированное основание размещения.');
  if(typeof input.erid!=='string'||!/^[A-Za-z0-9]{5,180}$/.test(input.erid.trim()))throw fail('ERID должен содержать латинские буквы и цифры.');
  const value=sanitizePartner({isActive:true,isAdvertising:true,erid:input.erid,ordName:input.ordName,adContractNumber:input.adContractNumber,adContractDate:input.adContractDate,priority:input.priority},item);
  if(!value.endAt||Date.parse(value.endAt)<=now)throw fail('Укажите будущую дату окончания кампании.');
  return {...value,placements:normalizePartnerPlacements(input.placements),reviewStatus:'approved',reviewNote:'',moderationConfirmedAt:new Date(now).toISOString(),reportingConfirmedAt:new Date(now).toISOString()};
 }
 if(operation==='reject'||operation==='pause'){
  if(item.reviewStatus!==(operation==='reject'?'pending':'approved'))throw fail('Некорректный статус кампании.',409);
  const reviewNote=clean(input.reviewNote,500);if(reviewNote.length<3)throw fail('Укажите причину.');
  return {isActive:false,reviewStatus:operation==='reject'?'rejected':'paused',reviewNote};
 }
 throw fail('Неизвестная операция.');
}
export function ownerTransition(item,operation,input,account,now=Date.now()){
 if(operation==='withdraw'){
  if(!['pending','approved','paused'].includes(item.reviewStatus))throw fail('Кампания не может быть отозвана.',409);
  return {isActive:false,reviewStatus:'draft',reviewNote:'',erid:'',ordName:'',adContractNumber:'',adContractDate:'',rulesVersion:'',rulesAcceptedAt:'',rulesAcceptedRevision:0,moderationConfirmedAt:'',reportingConfirmedAt:'',placements:[]};
 }
 if(!['draft','rejected'].includes(item.reviewStatus))throw fail('Сначала отзовите кампанию с публикации или модерации.',409);
 if(!['save','submit'].includes(operation))throw fail('Неизвестная операция.');
 const value=partnerContent(input,account);
 if(operation==='submit'){
  if(input?.rulesAccepted!==true||input?.rulesVersion!==AD_RULES_VERSION)throw fail('Подтвердите актуальные правила рекламы и партнёрских размещений.');
  if(!value.endAt||Date.parse(value.endAt)<=now)throw fail('Укажите будущую дату окончания кампании.');
  if(!value.advertiserName||!/^\d{10}$|^\d{12}$/.test(value.advertiserInn))throw fail('Укажите рекламодателя и ИНН.');
  if(!value.mediaUrl&&!value.coverUrl)throw fail('Загрузите баннер или видео.');
 }
 return {...value,reviewStatus:operation==='submit'?'pending':'draft',reviewNote:'',rulesVersion:operation==='submit'?AD_RULES_VERSION:'',rulesAcceptedAt:operation==='submit'?new Date(now).toISOString():'',rulesAcceptedRevision:operation==='submit'?(item.revision||0)+1:0,moderationConfirmedAt:'',reportingConfirmedAt:'',placements:[]};
}
export function publicCampaign(item,id){const {businessOwnerId,createdBy,updatedBy,...result}=item;return {...result,id};}
export function campaignMetricKey(uid,id,event,now=Date.now()){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 return createHash('sha256').update(JSON.stringify([uid,id,event,day])).digest('hex');
}
export function canCountCampaign(item,uid,event,now=Date.now(),placement='feed'){
 return !!item?.businessOwnerId&&item.businessOwnerId!==uid&&['view','click'].includes(event)&&partnerIsPublished(item,now)&&appearsInPlacement(item,placement)&&(event!=='click'||!!item.ctaUrl);
}
