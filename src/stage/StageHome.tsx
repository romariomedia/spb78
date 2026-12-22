import type {CityId} from '../../shared/cities.js';
import {defaults} from '../services/presentation';
import {usePresentation,imageFor,useAppUiControls} from './StagePresentation';
import {useEffect,useState} from 'react';
import {EliteHomeView,type HomeTraining} from '../components/EliteHomeView';
import type {RussianModules} from '../services/russianModules';
import {russianRunStorageKey} from '../services/russianRuns';
import {getRunSummary} from '../lib/runTracking';
type Row=Awaited<ReturnType<RussianModules['trainings']['home']>>[number];
type Card=Row&HomeTraining;
export function StageHome({modules,uid,city,onRun,onRoutes,onCreate,onActivity,onPlaces,onEvents,onProfile,onTraining}:{modules:RussianModules;uid:string;city:CityId;onRun:()=>void;onRoutes:()=>void;onCreate:()=>void;onActivity:()=>void;onPlaces:()=>void;onEvents:()=>void;onProfile:()=>void;onTraining:(id:string)=>void}){
 const controls=useAppUiControls(city);
 const banner=usePresentation('banner.home');
 const [rows,setRows]=useState<Card[]>([]),[avatar,setAvatar]=useState<string>(),[status,setStatus]=useState<'loading'|'error'|'ready'>('loading'),[completed,setCompleted]=useState<number|null>(null);
 useEffect(()=>{const c=new AbortController();let url:string|undefined;
  setRows([]);setAvatar(undefined);setStatus('loading');setCompleted(null);
  void modules.social.profile(c.signal).then(p=>modules.trainings.home(p.cityId,c.signal)).then(list=>{if(!c.signal.aborted){setRows(list.map(t=>({...t,dateLabel:t.dateKey})));setStatus('ready');}}).catch(()=>{if(!c.signal.aborted)setStatus('error');});
  void modules.images.profile(c.signal).then(async p=>{if(!p.avatarAssetId)return;const blob=await modules.images.read(p.avatarAssetId,c.signal);if(!c.signal.aborted){url=URL.createObjectURL(blob);setAvatar(url);}}).catch(()=>{});
  void modules.trainings.weeklyCredits(c.signal).then(p=>{if(!c.signal.aborted)setCompleted(p.completed);}).catch(()=>{});
  return()=>{c.abort();if(url)URL.revokeObjectURL(url);};
 },[modules]);
 const summary=getRunSummary(russianRunStorageKey(uid),Date.now()-7*86400000);
 return <><EliteHomeView showUpcoming={controls.homeUpcoming} showEventShortcut={controls.events&&controls.homeEvents} banner={{...banner,custom:banner.title!==defaults['banner.home']!.title||banner.body!==defaults['banner.home']!.body,image:imageFor(banner,'/elite/home-hero.webp')}} placesLabel="Места города" avatar={avatar} upcoming={rows} joinedIds={new Set(rows.filter(r=>r.participantIds.includes(uid)).map(r=>r.id))} completed={completed} runKm={summary.km} trainingState={status} onRun={onRun} onRoutes={onRoutes} onCreate={onCreate} onTrainings={onActivity} onPlaces={onPlaces} onEvents={onEvents} onProfile={onProfile} onTraining={t=>onTraining(t.id)}/><p className="muted">Дистанция — сохранённые на устройстве пробежки. {completed===null?'Недельный счётчик подтверждённых тренировок пока недоступен.':''}</p></>;
}
