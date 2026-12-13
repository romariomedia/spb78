import type { SportVenue } from './venues';

export type CityCategory = 'places'|'trainers'|'recovery'|'leisure'|'rinks'|'events';
export type CitySearchEntry = {id:string;category:CityCategory;title:string;subtitle:string;keywords:string};

export const CITY_CATEGORIES: ReadonlyArray<{id:CityCategory;title:string;description:string;photo:string;keywords:string}> = [
  {id:'places',title:'Площадки',description:'Футбольные поля, залы и корты',photo:'/elite/city-places.webp',keywords:'спортзал фитнес футбол теннис падел корты арена бассейн баскетбол волейбол'},
  {id:'trainers',title:'Тренеры',description:'Найди своего наставника',photo:'/elite/city-trainers.webp',keywords:'персональный тренер наставник инструктаж обучение фитнес'},
  {id:'recovery',title:'Восстановление',description:'Время позаботиться о себе',photo:'/elite/city-recovery.webp',keywords:'массаж массажный салон восстановление специалист релакс'},
  {id:'leisure',title:'Активный отдых',description:'Открой город с другой стороны',photo:'/elite/city-leisure.webp',keywords:'активный отдых походы парк экотропа природа маршруты'},
  {id:'rinks',title:'Катки',description:'На лёд с удовольствием',photo:'/elite/city-rink.webp',keywords:'каток катки коньки лёд ледовый прокат хоккей'},
  {id:'events',title:'События',description:'Спортивная афиша Петербурга',photo:'/elite/city-events.webp',keywords:'события афиша матч билеты соревнования спорт хоккей футбол баскетбол'}
];

export function isCityCategoryAvailable(category:CityCategory,leisureEnabled:boolean):boolean {
  return leisureEnabled||!(['leisure','rinks','recovery'] as CityCategory[]).includes(category);
}
export function normalizeCityQuery(value:string):string {return value.toLocaleLowerCase('ru-RU').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
export function matchesCityQuery(value:string,query:string):boolean {
 const normalized=normalizeCityQuery(value), tokens=normalizeCityQuery(query).split(' ').filter(Boolean);
 return tokens.every(token=>normalized.includes(token));
}
export function citySearchResults(entries:CitySearchEntry[],query:string,category:CityCategory|'all'='all'):CitySearchEntry[] {
 const q=normalizeCityQuery(query);const rows=entries.filter(entry=>(category==='all'||entry.category===category)&&matchesCityQuery(`${entry.title} ${entry.subtitle} ${entry.keywords}`,q));
 const rank=(entry:CitySearchEntry)=>normalizeCityQuery(entry.title)===q?0:normalizeCityQuery(entry.title).startsWith(q)?1:matchesCityQuery(entry.title,q)?2:3;
 return [...rows].sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'ru'));
}
export function venueCityEntry(venue:SportVenue):CitySearchEntry {
 return {id:venue.id,category:'places',title:venue.name,subtitle:venue.address,keywords:venue.sports.join(' ')};
}
