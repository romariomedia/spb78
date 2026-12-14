import {useEffect,useMemo,useState} from 'react';
import {CityHubView} from '../components/CityHubView';
import {PlacesSectionView} from '../components/PlacesSectionView';
import {MassageSectionView} from '../components/MassageSectionView';
import {venueCityEntry,type CityCategory,type CitySearchEntry} from '../lib/cityCatalog';
import type {SportVenue} from '../lib/venues';
import type {RussianModules} from '../services/russianModules';
import type {CityId} from '../../shared/cities.js';
const emptyVenues=()=>[];
const spbCategories:readonly CityCategory[]=['places','recovery'];
const khbCategories:readonly CityCategory[]=['places'];
export function StageCity({modules,onCreateTraining}:{modules:RussianModules;onCreateTraining:(v:SportVenue)=>void}){
 const [city,setCity]=useState<CityId|null>(null),[selected,setSelected]=useState<{category:CityCategory;id?:string}|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();setCity(null);setError('');modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted)setCity(p.cityId);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось определить город аккаунта.');});return()=>c.abort();},[modules,revision]);
 const source=useMemo(()=>({
  loadIndex:async(_enabled:boolean,signal?:AbortSignal)=>{
   if(!city)throw Error('Город не определён');
   const jobs:Array<{category:CityCategory;load:()=>Promise<CitySearchEntry[]>}>=[{category:'places',load:async()=>(await modules.places.loadVenues(city,signal)).map(venueCityEntry)}];
   if(city==='spb')jobs.push({category:'recovery',load:async()=>(await modules.places.loadMassage(city,signal)).map(x=>({id:x.id,category:'recovery',title:x.name,subtitle:x.address,keywords:x.services+' '+x.district}))});
   const results=await Promise.allSettled(jobs.map(j=>j.load()));if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');
   const entries:CitySearchEntry[]=[],issues:CityCategory[]=[];
   results.forEach((r,i)=>{if(r.status==='fulfilled')entries.push(...r.value);else issues.push(jobs[i].category);});
   return {entries,issues,trainerIndexPartial:false};
  },
  loadVenues:()=>city?modules.places.loadVenues(city):Promise.reject(Error('Город не определён'))
 }),[modules,city]);
 if(error)return <section className="panel"><p role="alert">{error}</p><button onClick={()=>setRevision(x=>x+1)}>Повторить</button></section>;
 if(!city)return <p role="status">Загрузка города…</p>;
 return <section><p className="notice">Закрытая проверка каталогов PostgreSQL. Карта, тренеры, отдых, катки и события пока не подключены к этому интерфейсу.</p>
 {selected?.category==='recovery'?<><button onClick={()=>setSelected(null)}>Назад в город</button><MassageSectionView key={modules.scopeKey+':'+city} city={city} initialItemId={selected.id} catalogSource={modules.places}/></>:<CityHubView key={modules.scopeKey+':'+city} city={city} leisureEnabled={true} authoritative mapEnabled={false} enabledCategories={city==='spb'?spbCategories:khbCategories} onOpen={(category,id)=>setSelected({category,id})} loadIndex={source.loadIndex} loadVenues={source.loadVenues} cachedVenues={emptyVenues}/>}
 {selected?.category==='places'&&<PlacesSectionView key={modules.scopeKey+':'+city} isOpen city={city} eliteMode mapEnabled={false} initialVenueId={selected.id} catalogSource={modules.places} onClose={()=>setSelected(null)} onCreateTraining={onCreateTraining}/>}</section>;
}
