import {StageGuide} from './StageGuide';
import type {RussianNativeLifecycle} from '../services/russianNativeLifecycle';
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {RunPanelCore,type RunPanelTransport} from '../components/RunPanelCore';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {russianRunStorageKey} from '../services/russianRuns';
import '../index.css';
export type StageRunView='start'|'routes'|'bike';
export function StageRun({account,modules,nativeLifecycle,view,onClose}:{account:RussianAccount;modules:RussianModules;nativeLifecycle:RussianNativeLifecycle;view:StageRunView;onClose:()=>void}){
 const [city,setCity]=useState<'spb'|'khb'|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const owner=russianRunStorageKey(account.uid);
 const nativeState=useSyncExternalStore(nativeLifecycle.subscribe,nativeLifecycle.getSnapshot,nativeLifecycle.getSnapshot);
 const nativeDriver=useMemo(()=>nativeLifecycle.driver(modules.scopeKey,account.uid),[nativeLifecycle,modules.scopeKey,account.uid]);
 const nativeReady=nativeState.status==='ready'&&nativeState.scope===modules.scopeKey;
 const nativeUnavailable=nativeState.status==='unavailable';
 useEffect(()=>{const c=new AbortController();setError('');setCity(null);modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted)setCity(p.cityId);}).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось определить город.');});return()=>c.abort();},[modules,revision]);
 const transport=useMemo<RunPanelTransport>(()=>({
  syncPersonalRuns:local=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.syncPersonalRuns(account.uid);},
  loadRunPage:(local,cursor)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadRunPage(account.uid,cursor);},
  loadRunTrack:(local,id)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadRunTrack(account.uid,id);},
  loadCourseRanking:(local,id,revision)=>{if(local!==owner)throw Error('Аккаунт изменился.');return modules.runs.loadCourseRanking(account.uid,id,revision);}
 }),[modules,owner,account.uid]);
 if(!nativeUnavailable&&!nativeReady)return <section className="panel"><button onClick={onClose}>Назад</button>{nativeState.status==='error'?<><p role="alert">Не удалось подтвердить остановку предыдущей GPS-сессии. Запуск новой записи заблокирован.</p><button onClick={()=>nativeLifecycle.retry()}>Повторить проверку</button></>:<p role="status">Проверяем GPS-сессию Android…</p>}</section>;
 if(!city)return <section className="panel"><button onClick={onClose}>Назад</button>{error?<><p role="alert">{error}</p><button onClick={()=>setRevision(x=>x+1)}>Повторить</button></>:<p role="status">Загрузка RUN…</p>}</section>;
 return <><p className="notice">{nativeReady?'Закрытый тест RUN: фоновая запись Android доступна с разрешениями GPS и уведомлений. Требуется проверка на устройстве.':'Закрытый тест RUN: запись GPS при открытом экране.'} Без внешней картографии.</p><RunPanelCore stageLayout renderIntro={currentView=><StageGuide id={currentView==='start'?'run':'routes'}/>} key={modules.scopeKey+':'+view} userId={owner} city={city} initialView={view==='routes'?'routes':'start'} initialActivity={view==='bike'?'bike':'run'} transport={transport} allowNative={nativeReady} nativeDriver={nativeDriver} allowExternalMap={false} onClose={onClose} onSaved={()=>{}}/></>;
}
