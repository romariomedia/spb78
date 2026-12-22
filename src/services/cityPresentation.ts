import type {CityId} from '../../shared/cities.js';
export const cityPresentationSlot=(slot:string,city:CityId)=>slot+(city==='spb'?'Spb':'Khb');
export const cityPresentationLabel=(slot:string)=>slot.endsWith('Spb')?'Санкт-Петербург':slot.endsWith('Khb')?'Хабаровск':'';
const cityRole:Record<string,string>={'tour.activity':'activity','tour.training':'training','tour.run':'run','tour.people':'people','tour.city':'city','tour.box':'box','banner.home':'activity','banner.feed':'people'};
export function cityPresentationImage(slot:string,city:CityId){
 const role=cityRole[slot];return role?'/elite/cities/'+city+'-'+role+'.webp':'';
}
