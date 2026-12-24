import {useAppUiControls} from './StagePresentation';
import {useBackLayer} from '../hooks/useMobileNavigation';
import {createPortal} from 'react-dom';
import {StageGuide} from './StageGuide';
import {StageTrainerCatalog} from './StageTrainerCatalog';
import {lazy,Suspense,useEffect,useMemo,useState} from 'react';
import {StageCityArchive} from './StageCityArchive';
import {StageCityDirectory} from './StageCityDirectory';
import {CityHubView} from '../components/CityHubView';
import {PlacesSectionView} from '../components/PlacesSectionView';
import {MassageSectionView} from '../components/MassageSectionView';
import {venueCityEntry,type CityCategory,type CitySearchEntry} from '../lib/cityCatalog';
import type {SportVenue} from '../lib/venues';
import type {RussianModules} from '../services/russianModules';
import type {CityId} from '../../shared/cities.js';
const emptyVenues=()=>[];
const StageCityMap=lazy(()=>import('./StageCityMap'));
const cityCategories:readonly CityCategory[]=['places','trainers','recovery','leisure','rinks','events'];
export function StageCity({modules,uid,onBookings,onCreateTraining,onOpenTraining,initialCategory,initialId}:{modules:RussianModules;uid:string;onBookings:()=>void;onCreateTraining:(v:SportVenue)=>void;onOpenTraining:(id:string)=>void;initialCategory?:'places'|'events';initialId?:string}){
 const [archive,setArchive]=useState(false);
 const [city,setCity]=useState<CityId|null>(null),[selected,setSelected]=useState<{category:CityCategory;id?:string}|null>(initialCategory?{category:initialCategory,id:initialId}:null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();setCity(null);setArchive(false);setError('');modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted){setCity(p.cityId);}}).catch(()=>{if(!c.signal.aborted)setError('Не удалось определить город аккаунта.');});return()=>c.abort();},[modules,revision]);
 useEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[selected,archive]);
 // Places owns its portal and has its own internal back stack. Other city
 // categories return here after the higher-priority detail/modal layer closes.
 useBackLayer(archive||!!selected&&selected.category!=='places',()=>{if(archive)setArchive(false);else setSelected(null);},10);
 const controls=useAppUiControls(city??'spb');
 const enabledCategories=useMemo(()=>cityCategories.filter(c=>c==='places'||controls[c]),[controls]);
 const source=useMemo(()=>({
  loadIndex:async(_enabled:boolean,signal?:AbortSignal)=>{
   if(!city)throw Error('Город не определён');
   const jobs:Array<{category:CityCategory;load:()=>Promise<CitySearchEntry[]>}>=[{category:'places',load:async()=>(await modules.places.loadVenues(city,signal)).map(venueCityEntry)}];
   jobs.push({category:'recovery',load:async()=>(await modules.places.loadMassage(city,signal)).map(x=>({id:x.id,category:'recovery',title:x.name,subtitle:x.address,keywords:x.services+' '+x.district}))});
   for(const [kind,category] of [['destination','leisure'],['rink','rinks'],['event','events']] as const)jobs.push({category,load:async()=>(await modules.cityDirectory.list(kind,city,signal)).map(x=>({id:x.id,category,title:x.title,subtitle:x.address,keywords:x.searchText}))});
   const enabledJobs=jobs.filter(j=>enabledCategories.includes(j.category));const results=await Promise.allSettled(enabledJobs.map(j=>j.load()));if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');
   const entries:CitySearchEntry[]=[],issues:CityCategory[]=[];
   results.forEach((r,i)=>{if(r.status==='fulfilled')entries.push(...r.value);else if(enabledJobs[i])issues.push(enabledJobs[i]!.category);});
   return {entries,issues,trainerIndexPartial:false};
  },
  loadVenues:()=>city?modules.places.loadVenues(city):Promise.reject(Error('Город не определён'))
 }),[modules,city,enabledCategories]);
 if(error)return <section className="panel"><p role="alert">{error}</p><button onClick={()=>setRevision(x=>x+1)}>Повторить</button></section>;
 if(!city)return <p role="status">Загрузка города…</p>;
 return <section className="stage-city-root">
 {!selected&&!archive&&<StageGuide id="city"/>}
 {!selected&&!archive&&<button onClick={()=>setArchive(true)}>Архив моих встреч и чатов</button>}
 {archive?<StageCityArchive key={modules.scopeKey} modules={modules} onClose={()=>setArchive(false)}/>:selected&&(selected.category==='leisure'||selected.category==='rinks'||selected.category==='events')?<StageCityDirectory key={modules.scopeKey+':'+city+':'+selected.category+':'+(selected.id??'')} modules={modules} city={city} kind={selected.category==='leisure'?'destination':selected.category==='rinks'?'rink':'event'} initialId={selected.id} onClose={()=>setSelected(null)}/>:selected?.category==='trainers'?<StageTrainerCatalog key={modules.scopeKey} modules={modules} uid={uid} onBack={()=>setSelected(null)} onBookings={onBookings}/>:selected?.category==='recovery'?<><button onClick={()=>setSelected(null)}>Назад в город</button><MassageSectionView key={modules.scopeKey+':'+city} city={city} initialItemId={selected.id} catalogSource={modules.places}/></>:selected?.category==='places'?null:<CityHubView key={modules.scopeKey+':'+city} city={city} leisureEnabled={true} authoritative mapEnabled requireTileConsent enabledCategories={enabledCategories} onOpen={(category,id)=>setSelected({category,id})} loadIndex={source.loadIndex} loadVenues={source.loadVenues} cachedVenues={emptyVenues} renderMap={query=><Suspense fallback={<p role="status">Загрузка карты…</p>}><StageCityMap modules={modules} city={city} query={query} categories={enabledCategories} onOpen={(category,id)=>setSelected({category,id})} onOpenTraining={onOpenTraining}/></Suspense>}/>}
 {selected?.category==='places'&&createPortal(<div className="stage-places" role="dialog" aria-modal="true" aria-label="Спортивные площадки"><PlacesSectionView key={modules.scopeKey+':'+city} isOpen city={city} eliteMode mapEnabled requireTileConsent initialVenueId={selected.id} catalogSource={modules.places} onClose={()=>setSelected(null)} onCreateTraining={onCreateTraining}/></div>,document.body)}</section>;
}
