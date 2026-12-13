export const PARTNER_PLACEMENTS=['feed','home','city'];
export const PARTNER_PLACEMENT_LABELS={feed:'Лента',home:'Главная · Обзор',city:'Город'};
export const PARTNER_PLACEMENT_LIMITS={feed:20,home:1,city:3};
export function validPartnerPlacement(value){return PARTNER_PLACEMENTS.includes(value);}
export function normalizePartnerPlacements(value){
 if(value===undefined)return ['feed'];
 if(!Array.isArray(value)||!value.length||value.some(v=>!validPartnerPlacement(v)))throw Object.assign(Error('Выберите допустимые разделы размещения.'),{status:400});
 return PARTNER_PLACEMENTS.filter(v=>value.includes(v));
}
export function placementsForCampaign(item){
 if(!item?.businessOwnerId)return ['feed'];
 if(!Array.isArray(item.placements))return ['feed'];
 return PARTNER_PLACEMENTS.filter(p=>item.placements.includes(p));
}
export function appearsInPlacement(item,placement){return validPartnerPlacement(placement)&&placementsForCampaign(item).includes(placement);}
