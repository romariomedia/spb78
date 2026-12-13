export interface PartnerCommercialSettings {prices:{start:number;pro:number;elite:number};pilotFrom:string;pilotUntil:string;pilotActive:boolean;founderDiscountPercent:number;paidEnabled:false;revision:number}
export const PLAN_DEFAULTS:PartnerCommercialSettings['prices'];
export const AD_PLANS:{id:'start'|'pro'|'elite';name:string;description:string}[];
export function pilotDay(now?:number):string;
export function plusThreeMonths(day:string):string;
export function publicCommercialSettings(raw?:Record<string,unknown>,now?:number):PartnerCommercialSettings;
