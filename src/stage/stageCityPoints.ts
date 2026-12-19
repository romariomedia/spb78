import type {CityId} from '../../shared/cities.js';
export type CityPoint={lat:number;lng:number};
export function validatedCityPoint(value:unknown):CityPoint|undefined{if(!value||typeof value!=='object')return;const {lat,lng}=value as CityPoint;if(typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=85&&Math.abs(lng)<=180&&(lat!==0||lng!==0))return {lat,lng};}
// Supplement only the four published starter cards with address/complex coordinates.
// A changed ID, address or city will never inherit an older point. Not entrance or user GPS.
const known:Record<string,{city:CityId;address:string;point:CityPoint;source:string}>={
 'sb78-spb-new-holland-rink':{city:'spb',address:'Санкт-Петербург, наб. Адмиралтейского канала, 2',point:{lat:59.929643,lng:30.289633},source:'https://sankt-peterburg.spravka-region.ru/parki-kulturi-i-otdikha/ostrov-novaya-gollandiya-59'},
 'sb78-spb-ohta-park':{city:'spb',address:'Ленинградская область, Всеволожский район, д. Мистолово, ул. Людмилы Кедриной',point:{lat:60.126929,lng:30.446896},source:'https://www.ohtapark.ru/upload/iblock/10a/yce8grvqy9qbpa7dq4t68dmfq2lkzrqb/Охта%20Парк.pdf#page=3'},
 'sb78-khb-lider-rink':{city:'khb',address:'Хабаровск, ул. Машинистов, 50А',point:{lat:48.446271,lng:135.141518},source:'https://sk-lider-habarovsk.ledokat.ru/'},
 'sb78-khb-khekhtsir':{city:'khb',address:'Хабаровский район, Корфовское городское поселение, спуск Хехцирский, строение 1 (25-й км Владивостокского шоссе)',point:{lat:48.24324,lng:135.02970},source:'https://khabarovsk.md/mesto/khekhtsir-korfovskiy'}
};
export function curatedDirectoryPoint(id:string,address:string,city:CityId):CityPoint|undefined{const x=Object.prototype.hasOwnProperty.call(known,id)?known[id]:undefined;return x&&x.city===city&&x.address===address?x.point:undefined;}
