import {useEffect,useMemo,useState} from 'react';
import {RunPanelCore,type RunPanelTransport} from '../components/RunPanelCore';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {russianRunStorageKey} from '../services/russianRuns';
import '../index.css';
export type StageRunView='start'|'routes'|'bike';
export function StageRun({account,modules,view,onClose}:{account:RussianAccount;modules:RussianModules;view:StageRunView;onClose:()=>void}){
 const [city,setCity]=useState<'spb'|'khb'|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const owner=russianRunStorageKey(account.uid);
 useEffect(()=>{const c=new AbortController();setError('');setCity(null);modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted)setCity(p.cityId);}).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось определить город.');});return()=>c.abort();},[modules,revision]);
 const transport=useMemo<RunPanelTransport>(()=>({
  syncPersonalRuns:local=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.syncPersonalRuns(account.uid);},
  loadRunPage:(local,cursor)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadRunPage(account.uid,cursor);},
  loadRunTrack:(local,id)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadRunTrack(account.uid,id);},
  loadCourseRanking:(local,id,revision)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadCourseRanking(account.uid,id,revision);}
 }),[modules,owner,account.uid]);
 if(!city)return <section className="panel"><button onClick={onClose}>Назад</button>{error?<><p role="alert">{error}</p><button onClick={()=>setRevision(x=>x+1)}>Повторить</button></>:<p role="status">Загрузка RUN…</p>}</section>;
 return <><p className="notice">Закрытый тест RUN: запись GPS при открытом экране, без внешней картографии. Фоновая запись Android требует отдельной проверки.</p><RunPanelCore key={modules.scopeKey+':'+view} userId={owner} city={city} initialView={view==='routes'?'routes':'start'} initialActivity={view==='bike'?'bike':'run'} transport={transport} allowNative={false} allowExternalMap={false} onClose={onClose} onSaved={()=>{}}/></>;
}
