import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronRight,Compass,MapPin} from 'lucide-react';
import {MapContainer,Marker,Popup,ScaleControl,TileLayer,useMap} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {CITIES,type CityId} from '../../shared/cities.js';
import type {RussianModules} from '../services/russianModules';
import {validatedCityPoint} from './stageCityPoints';
import {stageMapMarker} from './stageMapVisual';

type Training=Awaited<ReturnType<RussianModules['trainings']['list']>>[number];
type Group={position:[number,number];trainings:Training[]};

function FitTrainingPoints({points}:{points:[number,number][]}){
 const map=useMap();
 const lastFit=useRef('');
 useEffect(()=>{
  // Background refresh often returns the same points with new object identities.
  // Leave the user's pan/zoom alone in that case.
  const key=JSON.stringify(points);
  if(lastFit.current===key)return;
  lastFit.current=key;
  map.invalidateSize({animate:false,pan:false});
  map.fitBounds(L.latLngBounds(points),{maxZoom:points.length===1?13:14,padding:[32,32],animate:false});
 },[map,points]);
 return null;
}

function groupTrainings(trainings:readonly Training[],city:CityId){
 const groups=new Map<string,Group>(),unpinned:Training[]=[];
 for(const t of trainings){
  const point=t.cityId===city?validatedCityPoint(t):undefined;
  if(!point){unpinned.push(t);continue;}
  const key=point.lat.toFixed(5)+','+point.lng.toFixed(5);
  const group=groups.get(key);
  if(group)group.trainings.push(t);
  else groups.set(key,{position:[point.lat,point.lng],trainings:[t]});
 }
 return {groups:[...groups.values()],unpinned};
}

export default function StageTrainingMap({city,trainings,disabled,onOpen}:{city:CityId;trainings:readonly Training[];disabled:boolean;onOpen:(training:Training)=>void}){
 const [tiles,setTiles]=useState(false),[tileError,setTileError]=useState(false);
 const testApk=document.querySelector('meta[name="sb78-build-scope"]')?.getAttribute('content')?.startsWith('migration-android')===true;
 const {groups,unpinned}=useMemo(()=>groupTrainings(trainings,city),[trainings,city]);
 const points=useMemo(()=>groups.map(g=>g.position).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),[groups]);
 const markers=useMemo(()=>groups.map(g=>({...g,icon:L.divIcon({
  className:'stage-map-pin stage-training-map-pin',html:stageMapMarker('trainings',g.trainings.length),iconSize:[44,44],iconAnchor:[22,22]
 })})),[groups]);
 const pinned=trainings.length-unpinned.length;
 const {lat,lng}=CITIES[city].center;
 const timeAndPlace=(t:Training)=>[t.dateKey.split('-').reverse().join('.')+' · '+t.time,t.venueName||t.address||t.locationName].filter(Boolean).join(' · ');
 return <section className="stage-city-map stage-training-map" aria-label="Карта тренировок">
  <div className="stage-map-count" role="status">На карте: {pinned} из {trainings.length}</div>
  {pinned>0&&<>
   {!testApk&&<div className="stage-map-tiles" aria-label="Картографическая подложка">{tiles?<>
    <button type="button" onClick={()=>{setTiles(false);setTileError(false);}}>Отключить внешнюю карту</button>
    {tileError&&<p role="status">Подложка частично недоступна. Метки остаются на схеме.</p>}
   </>:<>
    <p>Если загрузить карту улиц, OpenStreetMap получит IP, адрес сайта без пути и область просмотра.</p>
    <button type="button" className="stage-map-load" onClick={()=>{setTileError(false);setTiles(true);}}><Compass size={17} aria-hidden/>Загрузить карту улиц</button>
   </>}</div>}
   <div className="stage-map-canvas">
    <MapContainer key={city} center={[lat,lng]} zoom={11} minZoom={5} maxZoom={18} scrollWheelZoom={false} zoomAnimation={false} markerZoomAnimation={false} fadeAnimation={false}>
     {tiles&&!testApk&&<TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" referrerPolicy="origin" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' eventHandlers={{tileerror:()=>setTileError(true)}}/>}
     <FitTrainingPoints points={points}/>
     <ScaleControl position="bottomleft" imperial={false}/>
     {markers.map(g=><Marker key={g.position.join(',')} position={g.position} title={g.trainings.length===1?g.trainings[0]!.title:'Тренировок в этой точке: '+g.trainings.length} icon={g.icon}>
      <Popup maxWidth={230} minWidth={160} maxHeight={220}><div className="stage-map-popup">{g.trainings.map(t=><div key={t.id}>
       <small>{t.sport||'Тренировка'}</small><strong>{t.title}</strong><p>{timeAndPlace(t)}</p>
       <button type="button" disabled={disabled} aria-label={'Открыть тренировку '+t.title} onClick={()=>onOpen(t)}>Открыть карточку <ChevronRight size={14} aria-hidden/></button>
      </div>)}</div></Popup>
     </Marker>)}
    </MapContainer>
    <span className="stage-map-mode"><b>{CITIES[city].name}</b><small>{tiles&&!tileError&&!testApk?'OpenStreetMap':'Схема по координатам'}</small></span>
   </div>
  </>}
  {unpinned.length>0&&<div className="stage-map-results"><h4>Тренировки без метки на карте</h4>
   {unpinned.map(t=><button type="button" disabled={disabled} key={t.id} onClick={()=>onOpen(t)}>
    <MapPin size={20} aria-hidden/><span><strong>{t.title}</strong><small>{timeAndPlace(t)}</small></span><ChevronRight size={17} aria-hidden/>
   </button>)}
  </div>}
 </section>;
}
