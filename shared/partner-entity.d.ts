export type PartnerEntityType='self_employed'|'ip'|'legal_entity';
export type PartnerIdentity={entityType:PartnerEntityType;legalName:string;inn:string;ogrn:string};
export const PARTNER_ENTITY_TYPES:readonly PartnerEntityType[];
export const PARTNER_ENTITY_LABELS:Readonly<Record<PartnerEntityType,string>>;
export function partnerInnLength(type:PartnerEntityType|''):number;
export function partnerRegistrationLength(type:PartnerEntityType|''):number;
export function normalizePartnerIdentity(input:unknown):PartnerIdentity;
export function samePartnerIdentity(a:unknown,b:unknown):boolean;
