import {normalizePartnerIdentity} from '../../shared/partner-entity.js';
export type PartnerEntityType='self_employed'|'ip'|'legal_entity';
export type PartnerIdentity={entityType:PartnerEntityType;legalName:string;inn:string;ogrn:string};
export type PartnerApplicationStatus='pending'|'approved'|'declined';
export type PartnerApplicationDraft=Omit<PartnerIdentity,'entityType'>&{entityType:PartnerEntityType|'';providerType:'private'|'salon'|null;publicConsent:boolean;npd?:boolean;subjectType:'venue'|'massage'|'trainer';city:'spb'|'khb';name:string;address:string;description:string;contact:string;website:string;services:string;recoveryKind:'pool'|'spa'|'massage'|'cold'|'hyperbaric'|null;confirmed:boolean};
export type PartnerApplication={id:string;subjectType:PartnerApplicationDraft['subjectType'];city:PartnerApplicationDraft['city'];details:Omit<PartnerApplicationDraft,'subjectType'|'city'|'confirmed'>;status:PartnerApplicationStatus;response:string;subjectId:string|null;revision:number;createdAt:string;updatedAt:string};
export type PartnerApplicationsState={cabinet:boolean;items:PartnerApplication[]};
export type AdminPartnerApplication=PartnerApplication&{ownerUserId:string;ownerName:string};
export type PartnerApplicationCursor={id:string;createdAt:string};
const invalid=()=>Error('Некорректный ответ сервиса партнёров.');
const object=(value:unknown):Record<string,unknown>=>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>;};
const string=(v:unknown,n:number,min=0)=>{if(typeof v!=='string'||v.length<min||v.length>n)throw invalid();return v;};
const date=(v:unknown)=>{const s=string(v,64,1);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
const uuid=(v:unknown)=>{const s=string(v,36,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalid();return s;};
export function parsePartnerApplication(v:unknown):PartnerApplication{
 const r=object(v),d=object(r.details);
 if(r.subjectType!=='venue'&&r.subjectType!=='massage'&&r.subjectType!=='trainer'||r.city!=='spb'&&r.city!=='khb'||r.status!=='pending'&&r.status!=='approved'&&r.status!=='declined'||r.subjectType==='massage'&&!['pool','spa','massage','cold','hyperbaric'].includes(String(d.recoveryKind))||r.subjectType!=='massage'&&d.recoveryKind!==null||!Number.isSafeInteger(r.revision)||Number(r.revision)<1||(r.status==='approved')!==(typeof r.subjectId==='string'))throw invalid();
 let identity:PartnerIdentity;try{identity=normalizePartnerIdentity(d) as PartnerIdentity;}catch{throw invalid();}
 if(typeof d.publicConsent!=='boolean'||d.providerType==='private'&&!d.publicConsent||r.subjectType!=='massage'&&d.providerType!==null||r.subjectType==='massage'&&d.providerType!=='private'&&d.providerType!=='salon'||identity.entityType==='legal_entity'&&d.providerType==='private')throw invalid();
 const subjectId=r.subjectId===null?null:string(r.subjectId,180,1);
 if(subjectId&&!/^[A-Za-z0-9_:-]+$/.test(subjectId))throw invalid();
 return {id:uuid(r.id),subjectType:r.subjectType,city:r.city,details:{...identity,npd:identity.entityType==='self_employed'||identity.entityType==='ip'&&d.npd===true,publicConsent:d.publicConsent,providerType:d.providerType as PartnerApplicationDraft['providerType'],name:string(d.name,100,2),address:string(d.address,300,3),description:string(d.description,1500,10),contact:string(d.contact,120,5),website:string(d.website,500),services:string(d.services,200,2),recoveryKind:d.recoveryKind as PartnerApplicationDraft['recoveryKind']},status:r.status,response:string(r.response,1000),subjectId,revision:Number(r.revision),createdAt:date(r.createdAt),updatedAt:date(r.updatedAt)};
}
export function parsePartnerApplications(v:unknown):PartnerApplicationsState{const r=object(v);if(typeof r.cabinet!=='boolean'||!Array.isArray(r.items)||r.items.length>20)throw invalid();return {cabinet:r.cabinet,items:r.items.map(parsePartnerApplication)};}
export function parseAdminPartnerApplications(v:unknown){const r=object(v);if(!Array.isArray(r.items)||r.items.length>20)throw invalid();const items:AdminPartnerApplication[]=r.items.map(v=>{const x=object(v);return {...parsePartnerApplication(x),ownerUserId:string(x.ownerUserId,128,1),ownerName:string(x.ownerName,180)};});const c=r.nextCursor===null?null:object(r.nextCursor);return {items,nextCursor:c?{id:uuid(c.id),createdAt:date(c.createdAt)}:null};}
