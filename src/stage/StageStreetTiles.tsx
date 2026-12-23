import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {TileLayer} from 'react-leaflet';
import {Compass} from 'lucide-react';
import {streetMapPolicy} from './stageStreetPolicy';

export const STREET_TILE_URL='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const PREF='sb78:public-street-map-disabled';

export function useStreetTiles(requireConsent=true){
 const scope=document.querySelector('meta[name="sb78-build-scope"]')?.getAttribute('content')||'';
 let disabled=false;try{disabled=localStorage.getItem(PREF)==='1';}catch{/* storage unavailable */}
 const {production,isolated,initialEnabled}=streetMapPolicy(scope,requireConsent,disabled);
 const native=Capacitor.isNativePlatform();
 const [enabled,setEnabled]=useState(initialEnabled);
 const [error,setError]=useState(false),[ready,setReady]=useState(false),[attempt,setAttempt]=useState(0);
 function toggle(value:boolean){
  if(isolated)return;
  if(production){try{if(value)localStorage.removeItem(PREF);else localStorage.setItem(PREF,'1');}catch{/* preference unavailable, keep in memory */}}
  setReady(false);setError(false);setEnabled(value);
 }
 function retry(){setError(false);setReady(false);setAttempt(x=>x+1);}
 return {production,isolated,native,enabled:enabled&&!isolated,error,ready,attempt,toggle,retry,setError,setReady};
}
type Streets=ReturnType<typeof useStreetTiles>;
export function StreetTileControls({streets}:{streets:Streets}){
 if(streets.isolated)return <p className="stage-map-caption">Закрытый тест: схема без внешней картографической подложки. Метки и масштаб работают независимо от неё.</p>;
 return <div className="stage-map-tiles" aria-label="Картографическая подложка">
  <p>Улицы OpenStreetMap · сервис получает IP и область просмотра карты{streets.native?'':', адрес сайта без пути'}. GPS и анкеты пользователей не передаются.</p>
  {streets.enabled?<><button type="button" onClick={()=>streets.toggle(false)}>Отключить внешнюю карту</button>{streets.error?<><p role="status">Подложка частично недоступна. Метки остаются на схеме.</p><button type="button" onClick={streets.retry}>Повторить загрузку карты</button></>:!streets.ready&&<p role="status">Загружаем улицы…</p>}</>:<button type="button" className="stage-map-load" onClick={()=>streets.toggle(true)}><Compass size={17} aria-hidden/>Загрузить карту улиц</button>}
 </div>;
}
function ActiveStreetTiles({streets}:{streets:Streets}){
 const timer=useRef<number|undefined>(undefined),failed=useRef(false),settled=useRef(false);
 function clear(){window.clearTimeout(timer.current);}
 function arm(){clear();timer.current=window.setTimeout(()=>streets.setError(true),12000);}
 useEffect(()=>{if(!settled.current)arm();return clear;},[]);
 function loading(){settled.current=false;failed.current=false;streets.setReady(false);streets.setError(false);arm();}
 function loaded(){settled.current=true;clear();streets.setReady(true);streets.setError(failed.current);}
 function failure(){failed.current=true;streets.setError(true);}
 return <TileLayer url={STREET_TILE_URL} referrerPolicy={streets.native?'no-referrer':'origin'} attribution={ATTRIBUTION} eventHandlers={{loading,load:loaded,tileerror:failure}}/>;
}
export function StreetTileLayer({streets}:{streets:Streets}){
 return streets.enabled?<ActiveStreetTiles key={streets.attempt} streets={streets}/>:null;
}
export function streetMapMode(streets:Streets){return streets.enabled?(streets.error?'Подложка недоступна':streets.ready?'OpenStreetMap':'Загрузка улиц…'):'Схема по координатам';}
