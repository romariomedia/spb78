// Fixed public business locations only. Generous regional bounds accommodate
// nearby sports complexes but prevent cross-city and arbitrary global pins.
export function validPartnerCityPoint(city,point){
 if(!point||typeof point!=='object'||Array.isArray(point)||typeof point.lat!=='number'||typeof point.lng!=='number'||!Number.isFinite(point.lat)||!Number.isFinite(point.lng))return false;
 const {lat,lng}=point;
 return city==='spb'?lat>=59.2&&lat<=60.8&&lng>=28.5&&lng<=32:city==='khb'?lat>=48.15&&lat<=48.90&&lng>=134.5&&lng<=135.7:false;
}
