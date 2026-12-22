import {cityPresentationSlot} from '../services/cityPresentation';
import {defaultAppLimits,parseAppLimits} from '../../shared/app-limits.js';
import {defaultSportsCatalog,parseSportsCatalog,activeSports} from '../../shared/app-sports-catalog.js';
import {useMemo} from 'react';
import {defaultAppHome,parseAppHome} from '../../shared/app-home.js';
import {defaultUiControls,parseUiControls} from '../../shared/app-ui-controls.js';
import type {CityId} from '../../shared/cities.js';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {defaultItem,parsePresentation,type Item} from '../services/presentation';
import type {RussianTransport} from '../services/russianSessionTransport';
import {stageImage} from './deviceTestImage';

const Content=createContext<Record<string,Item>>({});
const Controls=createContext(defaultUiControls);
const AppHome=createContext(defaultAppHome);
const SportsCatalog=createContext(defaultSportsCatalog);
const Limits=createContext(defaultAppLimits);
export function StagePresentation({request,children}:{request:RussianTransport;children:ReactNode}){
 const [limits,setLimits]=useState(defaultAppLimits);
 const [sports,setSports]=useState(defaultSportsCatalog);
 const [home,setHome]=useState(defaultAppHome);
 const [controls,setControls]=useState(defaultUiControls);
 const [items,setItems]=useState<Record<string,Item>>({});
 useEffect(()=>{
  let pending:AbortController|undefined;
  async function refresh(){
   if(pending||document.hidden)return;
   const c=pending=new AbortController(),timer=setTimeout(()=>c.abort(),10000);
   try{
    const response=await request('/presentation',{method:'GET',cache:'no-store',redirect:'error',signal:c.signal});
    if(!response.ok)return;
    const raw=await response.json(),next=parsePresentation(raw);
    if(!c.signal.aborted){setItems(next);try{const nextControls=raw.uiControls?parseUiControls(raw.uiControls):defaultUiControls;setControls(current=>JSON.stringify(current)===JSON.stringify(nextControls)?current:nextControls);}catch{/* keep last valid controls */}try{const nextHome=raw.appHome?parseAppHome(raw.appHome):defaultAppHome;setHome(current=>JSON.stringify(current)===JSON.stringify(nextHome)?current:nextHome);}catch{/* keep last valid layout */}try{const nextSports=raw.sportsCatalog?parseSportsCatalog(raw.sportsCatalog):defaultSportsCatalog;setSports(current=>JSON.stringify(current)===JSON.stringify(nextSports)?current:nextSports);}catch{/* keep last valid catalog */}try{const nextLimits=raw.appLimits?parseAppLimits(raw.appLimits):defaultAppLimits;setLimits(current=>JSON.stringify(current)===JSON.stringify(nextLimits)?current:nextLimits);}catch{/* keep last valid limits */}}
   }catch{/* Keep the last working presentation while offline. */}
   finally{clearTimeout(timer);pending=undefined;}
  }
  void refresh();
  const interval=setInterval(refresh,120000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{clearInterval(interval);pending?.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[request]);
 return <Content.Provider value={items}><Controls.Provider value={controls}><AppHome.Provider value={home}><SportsCatalog.Provider value={sports}><Limits.Provider value={limits}>{children}</Limits.Provider></SportsCatalog.Provider></AppHome.Provider></Controls.Provider></Content.Provider>;
}
export function usePresentation(slot:string){return useContext(Content)[slot]??defaultItem(slot);}
export function imageFor(item:Item,fallback:string){return item.photoId?stageImage('/catalog-photos/asset-'+item.photoId+'.webp'):fallback;}

export function useAppUiControls(city:CityId){return useContext(Controls).cities[city];}

export function useAppHome(city:CityId){const home=useContext(AppHome);return {layout:home.layout[city],notice:home.notices[city]};}

export function useSportsCatalog(){const catalog=useContext(SportsCatalog);return useMemo(()=>activeSports(catalog),[catalog]);}

export function useAppLimits(){return useContext(Limits).limits;}

export function useCityPresentation(slot:string,city:CityId){const items=useContext(Content);return items[cityPresentationSlot(slot,city)]??items[slot]??defaultItem(slot);}
