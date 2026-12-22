import { CITIES,inCity,type CityId } from '../../shared/cities.js';
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, Compass, Dumbbell, HeartPulse, Map, MapPin, Search, Snowflake, Ticket, Users, X } from 'lucide-react';
import { CITY_CATEGORIES, citySearchResults, isCityCategoryAvailable, matchesCityQuery, normalizeCityQuery, venueCityEntry, type CityCategory } from '../lib/cityCatalog';
import type { CityIndex } from '../services/citySearch';
import type { SportVenue } from '../lib/venues';

const VenuesMap=lazy(()=>import('./VenuesMap'));
const icons={places:Dumbbell,trainers:Users,recovery:HeartPulse,leisure:Compass,rinks:Snowflake,events:Ticket};
export type CityHubViewProps={city?:CityId;leisureEnabled:boolean;onOpen:(category:CityCategory,id?:string)=>void;loadIndex:(leisureEnabled:boolean,signal?:AbortSignal)=>Promise<CityIndex>;loadVenues:()=>Promise<SportVenue[]>;cachedVenues:()=>SportVenue[];authoritative?:boolean;mapEnabled?:boolean;requireTileConsent?:boolean;enabledCategories?:readonly CityCategory[];renderMap?:(query:string)=>ReactNode};

export function CityHubView({city='spb',leisureEnabled,onOpen,loadIndex,loadVenues,cachedVenues,authoritative=false,mapEnabled=true,requireTileConsent=false,enabledCategories,renderMap}:CityHubViewProps){
 const [view,setView]=useState<'catalog'|'map'>('catalog');
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<CityCategory|'all'>('all');
 const [index,setIndex]=useState<CityIndex|null>(null);
 const [loading,setLoading]=useState(false);
 const [revision,setRevision]=useState(0);
 const [venues,setVenues]=useState<SportVenue[]>(cachedVenues);
 const [mapLoading,setMapLoading]=useState(false);
 const [mapError,setMapError]=useState(false);
 const searchActive=normalizeCityQuery(query).length>=2;
 const available=CITY_CATEGORIES.filter(c=>(!enabledCategories||enabledCategories.includes(c.id))&&isCityCategoryAvailable(c.id,leisureEnabled)&&(city==='spb'||['places','trainers','events'].includes(c.id)||authoritative&&['leisure','rinks','recovery'].includes(c.id)));
 useEffect(()=>{setIndex(null);setFilter('all');},[leisureEnabled,city,enabledCategories]);
 useEffect(()=>{if(!searchActive)setFilter('all');},[searchActive]);
 useEffect(()=>{
   if(view!=='catalog'||!searchActive||index)return;
   let active=true;const controller=new AbortController();setLoading(true);
   const timeout=window.setTimeout(()=>controller.abort(),15000);
   void loadIndex(leisureEnabled,controller.signal).then(value=>{if(active)setIndex(value);}).catch(()=>{if(active)setIndex({entries:[],issues:available.map(c=>c.id),trainerIndexPartial:false});}).finally(()=>{window.clearTimeout(timeout);if(active)setLoading(false);});
   return ()=>{active=false;controller.abort();window.clearTimeout(timeout);setLoading(false);};
 },[searchActive,view,leisureEnabled,index,revision,loadIndex,city]);
 useEffect(()=>{
   if(view!=='map'||renderMap)return;let active=true;setMapError(false);setMapLoading(true);
   loadVenues().then(items=>{if(active)setVenues(items);}).catch(()=>{if(active)setMapError(true);}).finally(()=>{if(active)setMapLoading(false);});
   return()=>{active=false;};
 },[view,revision,loadVenues,city,renderMap]);
 const categoryMatches=available.filter(c=>matchesCityQuery(`${c.title} ${c.description} ${c.keywords}`,query));
 const results=useMemo(()=>index?citySearchResults(index.entries,query,filter).filter(r=>available.some(c=>c.id===r.category)&&(authoritative||inCity({address:r.subtitle},city))).slice(0,48):[],[index,query,filter,leisureEnabled,city,authoritative,enabledCategories]);
 const mapped=useMemo(()=>venues.filter(v=>{if(!authoritative&&!inCity(v,city))return false;const r=venueCityEntry(v);return matchesCityQuery(`${r.title} ${r.subtitle} ${r.keywords}`,query);}),[venues,query,city,authoritative]);
 function retry(){setIndex(null);setRevision(v=>v+1);}
 return <section className="sb-city-hub" aria-label="Спортивный город">
   <div className="sb-city-hero">
     {city==='spb'&&<img src="/elite/city-hero.webp" alt="" width={1200} height={800} decoding="async" fetchPriority="high"/>}
     <div className="sb-city-hero-gradient"/>
     <div className="sb-city-hero-copy"><span><MapPin size={15}/> {CITIES[city].name}</span><h2 className="sb-elite-heading">ГОРОД<span>.</span></h2><p>Спорт, движение и новые места.</p></div>
   </div>
   {city==='khb'&&<div className="sb-elite-card p-4"><strong>Хабаровск · новый город</strong><p className="sb-elite-muted text-sm">Тренировки, знакомства, бег и велосипед доступны. Местный каталог пополняется. Новые места публикуем после проверки информации.</p></div>}
   <div className="sb-city-search" role="search"><Search aria-hidden/><input type="search" aria-label="Поиск по спортивному городу" placeholder={view==='map'&&renderMap?'Найти тренировку или место':'Найти площадку, тренера или место'} value={query} onChange={e=>setQuery(e.target.value)} maxLength={100}/>{query&&<button type="button" aria-label="Очистить поиск" onClick={()=>setQuery('')}><X size={18}/></button>}</div>
   <div className="sb-elite-segments sb-city-segments" aria-label="Вид каталога"><button type="button" aria-pressed={view==='catalog'} onClick={()=>setView('catalog')}><Compass size={17}/> Каталог</button><button type="button" disabled={!mapEnabled} aria-pressed={view==='map'} onClick={()=>setView('map')}><Map size={17}/> Карта</button></div>
   {view==='map'?(renderMap?renderMap(query):<section className="sb-city-map" aria-label="Карта спортивного города">
     <div className="sb-elite-card sb-city-map-note"><MapPin size={20}/><div><strong>Спортивные площадки на карте</strong><p>Показываем только имеющиеся адресные координаты. Тренеры, услуги, отдых и события доступны в каталоге.</p></div></div>
     {mapLoading&&<p role="status" className="sb-elite-muted text-sm">Обновляем площадки…</p>}{mapError&&<div role="alert" className="sb-elite-card p-3 text-sm">Не удалось обновить карту. <button type="button" className="underline" onClick={retry}>Повторить</button></div>}
     {mapped.length?<Suspense fallback={<p role="status" className="sb-elite-card p-4">Загружаем карту…</p>}><VenuesMap city={city} requireTileConsent={requireTileConsent} venues={mapped} onSelect={v=>onOpen('places',v.id)}/></Suspense>:<div className="sb-elite-card sb-city-empty"><MapPin size={30}/><strong>Площадки не найдены</strong><p>Уточните название или адрес.</p></div>}
   </section>):<>
     <div className="sb-city-chips" aria-label="Категории города">{(searchActive?[{id:'all' as const,title:'Все'},...available]:available).map(c=>{const id=c.id;return <button type="button" key={id} aria-pressed={searchActive?filter===id:undefined} onClick={()=>searchActive?setFilter(id):id!=='all'&&onOpen(id)}>{id!=='all'&&(()=>{const Icon=icons[id];return <Icon size={15}/>})()}{c.title}</button>;})}</div>
     {searchActive?<section className="sb-city-results" aria-label="Результаты поиска">
       <div className="sb-elite-section-head"><h2>Результаты поиска</h2>{loading&&<span role="status" className="sb-elite-muted text-xs">Загрузка…</span>}</div>
       {categoryMatches.filter(c=>filter==='all'||filter===c.id).map(c=>{const Icon=icons[c.id];return <button key={c.id} className="sb-elite-card sb-city-result" type="button" onClick={()=>onOpen(c.id)}><Icon/><span><strong>{c.title}</strong><small>Открыть раздел</small></span><ChevronRight/></button>;})}
       {results.map(r=>{const Icon=icons[r.category];return <button type="button" className="sb-elite-card sb-city-result" key={r.category+':'+r.id} onClick={()=>onOpen(r.category,r.id)}><Icon/><span><small>{CITY_CATEGORIES.find(x=>x.id===r.category)?.title}</small><strong>{r.title}</strong>{r.subtitle&&<small>{r.subtitle}</small>}</span><ChevronRight/></button>;})}
       {!loading&&index&&results.length===0&&categoryMatches.filter(c=>filter==='all'||filter===c.id).length===0&&<div className="sb-elite-card sb-city-empty"><Search size={28}/><strong>Ничего не нашли</strong><p>Попробуйте другое название, вид спорта или район.</p></div>}
       {index&&(index.issues.length>0||index.trainerIndexPartial)&&<div role="status" className="sb-elite-card sb-city-search-note"><p>{index.issues.length>0?'Не все каталоги доступны: '+index.issues.map(id=>CITY_CATEGORIES.find(c=>c.id===id)?.title).join(', ')+'. ':' '}{index.trainerIndexPartial?'Поиск тренеров охватывает первые страницы каталога.':''}</p><button type="button" onClick={retry}>Повторить загрузку</button></div>}
       {index&&citySearchResults(index.entries,query,filter).length>48&&<p className="sb-elite-muted text-xs">Показаны первые 48 результатов — уточните запрос.</p>}
     </section>:<section className="sb-city-banners" aria-label="Направления спортивного города">
       {available.map((c,i)=>{const Icon=icons[c.id];return <button type="button" className="sb-city-banner" data-category={c.id} key={c.id} onClick={()=>onOpen(c.id)}>
         <img src={c.photo} alt="" loading={i<2?'eager':'lazy'} decoding="async"/><span className="sb-city-banner-shade"/>
         <span className="sb-city-banner-copy"><Icon size={23}/><strong className="sb-elite-heading">{c.title}</strong><small>{c.description}</small></span><span className="sb-city-banner-arrow"><ArrowUpRight size={23}/></span>
       </button>;})}
     </section>}
   </>}
 </section>;
}

