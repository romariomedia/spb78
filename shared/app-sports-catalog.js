import {SPORTS} from './sports.js';
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const validSportName=v=>typeof v==='string'&&v===v.trim()&&v===v.normalize('NFC')&&v.length>=2&&v.length<=40&&/^[\p{L}\p{N}][\p{L}\p{N} ()/\-–]+$/u.test(v);
export const defaultSportsCatalog=Object.freeze({revision:0,entries:Object.freeze(SPORTS.map(name=>Object.freeze({name,active:true})))});
export function parseSportsCatalog(v){
 if(!exact(v,['revision','entries'])||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>2147483647||!Array.isArray(v.entries)||v.entries.length<SPORTS.length||v.entries.length>80||!v.entries.every(e=>exact(e,['name','active'])&&validSportName(e.name)&&typeof e.active==='boolean'))throw Error('INVALID_SPORT_CATALOG');
 const names=v.entries.map(e=>e.name),fold=names.map(n=>n.toLocaleLowerCase('ru-RU'));
 if(new Set(fold).size!==names.length||!SPORTS.every(n=>names.includes(n))||!['Бег','Активный отдых'].every(n=>v.entries.some(e=>e.name===n&&e.active)))throw Error('INVALID_SPORT_CATALOG');
 const entries=v.entries.map(e=>({name:e.name,active:e.active}));
 packSportsEntries(entries);
 return {revision:v.revision,entries};
}
export function packSportsEntries(entries){
 const groups=[[]];
 for(const e of entries){const item=[e.name,e.active?1:0];if(JSON.stringify([...groups.at(-1),item]).length>480)groups.push([]);groups.at(-1).push(item);}
 if(groups.length>8)throw Error('INVALID_SPORT_CATALOG');
 while(groups.length<8)groups.push([]);
 return groups.map(g=>JSON.stringify(g));
}
export function activeSports(catalog){return catalog.entries.filter(e=>e.active).map(e=>e.name);}
