import { citySearchResults, isCityCategoryAvailable, venueCityEntry, type CityCategory, type CitySearchEntry } from '../lib/cityCatalog';
import { refreshVenues } from './venues';
import { listLeisureDestinations } from './leisure';
import { loadMassage } from './massage';
import { loadPersonalTrainers } from './sportIdVerification';
import { refreshEvents, filterUpcomingCityEvents } from './events';
import { districtLabel } from '../../shared/districts.js';

function abortable<T>(load:()=>Promise<T>,signal?:AbortSignal):Promise<T>{
 if(!signal)return load();
 if(signal.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
 return new Promise((resolve,reject)=>{
  const abort=()=>reject(new DOMException('Aborted','AbortError'));
  signal.addEventListener('abort',abort,{once:true});
  Promise.resolve().then(load).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
}
export type CityIndex = {entries:CitySearchEntry[];issues:CityCategory[];trainerIndexPartial:boolean};
export async function loadCityIndex(leisureEnabled:boolean, signal?:AbortSignal):Promise<CityIndex> {
  const jobs:Array<{category:CityCategory;load:()=>Promise<CitySearchEntry[]>}>=[
    {category:'places',load:async()=> (await refreshVenues()).filter(v=>v.isPublished!==false).map(venueCityEntry)},
    {category:'events',load:async()=>filterUpcomingCityEvents(await refreshEvents(),30).map(e=>({id:e.id,category:'events',title:e.title,subtitle:e.locationName||e.address||'',keywords:`${e.sport} ${e.dateLabel||''}`}))},
  ];
  let trainerIndexPartial=false;
  jobs.push({category:'trainers',load:async()=>{
    const result:CitySearchEntry[]=[];let cursor:string|null=null;
    // This API pages the verified directory; bound traffic per search-index load.
    const seen=new Set<string>();
    for(let i=0;i<8;i++){
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      const page=await loadPersonalTrainers(cursor,'all');
      for(const u of page.trainers)if(!seen.has(u.id)){
        seen.add(u.id);result.push({id:u.id,category:'trainers',title:u.name,subtitle:districtLabel(u.districtId)||'Персональный тренер',keywords:[...(u.personalTrainer?.sports||[]),u.personalTrainer?.serviceDescription||''].join(' ')});
      }
      if(!page.nextCursor)return result;
      if(page.nextCursor===cursor)break;cursor=page.nextCursor;
    }
    trainerIndexPartial=true;return result;
  }});
  if(leisureEnabled){
    jobs.push({category:'recovery',load:async()=> (await loadMassage(signal)).filter(x=>x.isPublished).map(x=>({id:x.id,category:'recovery',title:x.name,subtitle:x.address||x.district,keywords:`${x.services} ${x.district}`}))});
    jobs.push({category:'leisure',load:async()=> (await listLeisureDestinations()).destinations.filter(x=>x.isPublished!==false).map(x=>({id:x.id,category:x.category==='rink'?'rinks':'leisure',title:x.name,subtitle:x.address||x.format,keywords:`${x.region} ${x.format} ${x.description}`}))});
  }
  const responses=await Promise.allSettled(jobs.map(j=>abortable(j.load,signal)));
  const entries:CitySearchEntry[]=[],issues:CityCategory[]=[];
  responses.forEach((response,i)=>{
    if(response.status==='fulfilled')entries.push(...response.value);
    else {issues.push(jobs[i]!.category);if(jobs[i]!.category==='leisure')issues.push('rinks');}
  });
  return {entries:entries.filter(e=>e.id&&e.title&&isCityCategoryAvailable(e.category,leisureEnabled)),issues,trainerIndexPartial};
}
export {citySearchResults};
