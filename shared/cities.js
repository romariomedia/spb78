import {getDistrict} from './districts.js';
export const CITIES=Object.freeze({
 spb:{id:'spb',name:'Санкт-Петербург',timeZone:'Europe/Moscow',offset:'+03:00',center:{lat:59.9386,lng:30.3141}},
 khb:{id:'khb',name:'Хабаровск',timeZone:'Asia/Vladivostok',offset:'+10:00',center:{lat:48.4802,lng:135.0719}}
});
export function cityId(value){return value==='khb'?'khb':'spb';}
export function cityFromPoint(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=48.20&&lat<=48.85&&lng>=134.55&&lng<=135.65?'khb':null;}
export function cityFromRecord(record={}){
 const district=getDistrict(record.districtId);
 if(district)return district.region==='khb'?'khb':'spb';
 const text=[record.locationName,record.address].filter(Boolean).join(' ');
 if(/хабаровск/i.test(text))return 'khb';
 if(/санкт-петербург|петербург|спб|ленинградская область/i.test(text))return 'spb';
 const p=record.coordinates||record;
 return cityFromPoint(p.lat,p.lng)||'spb';
}
export function inCity(record,city){return cityFromRecord(record)===cityId(city);}
export function trainingDay(record,now=Date.now()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:CITIES[cityFromRecord(record)].timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function trainingStart(record){
 const date=String(record.dateKey||''),time=String(record.time||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return NaN;
 const parsed=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return NaN;
 return Date.parse(date+'T'+time+':00'+CITIES[cityFromRecord(record)].offset);
}
