// Identification format only. It never asserts registration or authority.
export const PARTNER_ENTITY_TYPES=Object.freeze(['self_employed','ip','legal_entity']);
export const PARTNER_ENTITY_LABELS=Object.freeze({self_employed:'Самозанятый (НПД)',ip:'ИП',legal_entity:'ООО / другое юридическое лицо'});
export const partnerInnLength=type=>type==='legal_entity'?10:12;
export const partnerRegistrationLength=type=>type==='ip'?15:type==='legal_entity'?13:0;
export function normalizePartnerIdentity(input){
 if(!PARTNER_ENTITY_TYPES.includes(input?.entityType))throw Error('PARTNER_ENTITY_REQUIRED');
 const legalName=typeof input.legalName==='string'?input.legalName.trim().replace(/\s+/g,' '):'';
 const inn=typeof input.inn==='string'?input.inn.trim():'',ogrn=typeof input.ogrn==='string'?input.ogrn.trim():'';
 const type=input.entityType,n=partnerRegistrationLength(type);
 if(legalName.length<5||legalName.length>220||!new RegExp('^\\d{'+partnerInnLength(type)+'}$').test(inn)||(n?!new RegExp('^\\d{'+n+'}$').test(ogrn):ogrn!==''))throw Error('PARTNER_ENTITY_INVALID');
 return {entityType:type,legalName,inn,ogrn};
}
export function samePartnerIdentity(a,b){
 return !!a&&!!b&&a.entityType===b.entityType&&a.inn===b.inn&&(a.ogrn??'')===(b.ogrn??'')&&String(a.legalName).trim().replace(/\s+/g,' ').toLocaleLowerCase('ru')===String(b.legalName).trim().replace(/\s+/g,' ').toLocaleLowerCase('ru');
}
