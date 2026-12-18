import type {BoxFulfillment,BoxFulfillmentReason,BoxFulfillmentStatus,BoxUsage} from './types';
export const fulfillmentLabels:Record<BoxFulfillmentStatus,string>={awaiting:'Ожидает получения',needs_help:'Обращение в поддержку',received:'Получено'};
export const fulfillmentReasons:Record<BoxFulfillmentReason,string>={partner_refused:'Партнёр отказал в получении',cannot_contact:'Не удаётся связаться с партнёром',terms_mismatch:'Условия отличаются от обещанных',other:'Другая проблема'};
export const isFulfillmentReason=(v:unknown):v is BoxFulfillmentReason=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(fulfillmentReasons,v);
export function parseBoxFulfillment(v:unknown):BoxFulfillment{
 const invalid=()=>Error('Некорректный статус получения награды.');
 if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();
 const x=v as Record<string,unknown>,{status,revision,actor,reason,message,updatedAt}=x;
 if(status!=='awaiting'&&status!=='needs_help'&&status!=='received'||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||revision>2147483647||actor!==null&&actor!=='owner'&&actor!=='admin'&&actor!=='system'||reason!==null&&!isFulfillmentReason(reason)||message!==null&&(typeof message!=='string'||message.trim().length<5||message.length>500)||typeof updatedAt!=='string'||!Number.isFinite(Date.parse(updatedAt)))throw invalid();
 if(revision===0?(actor!==null&&!(actor==='system'&&status==='received')||reason!==null||message!==null||status==='needs_help'||status==='received'&&actor!=='system'):actor===null||actor==='system'||(status==='needs_help'?(actor!=='owner'||reason===null||message!==null):reason!==null||(actor==='admin'&&message===null)||(actor==='owner'&&(status!=='received'||message!==null))))throw invalid();
 return {status,revision,actor,reason,message,updatedAt};
}

export function parseBoxUsage(v:unknown):BoxUsage{
 const invalid=()=>Error('Некорректное подтверждение использования награды.');
 if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();
 const {confirmed,revision,updatedAt}=v as Record<string,unknown>;
 if(typeof confirmed!=='boolean'||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||revision>2147483647|| (revision===0?(confirmed||updatedAt!==null):(typeof updatedAt!=='string'||!Number.isFinite(Date.parse(updatedAt))||new Date(updatedAt).toISOString()!==updatedAt)))throw invalid();
 return {confirmed,revision,updatedAt:updatedAt as string|null};
}
