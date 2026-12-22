import {defaultUiControls,parseUiControls} from '../../shared/app-ui-controls.js';
import type {CityId} from '../../shared/cities.js';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {defaultItem,parsePresentation,type Item} from '../services/presentation';
import type {RussianTransport} from '../services/russianSessionTransport';
import {stageImage} from './deviceTestImage';

const Content=createContext<Record<string,Item>>({});
const Controls=createContext(defaultUiControls);
export function StagePresentation({request,children}:{request:RussianTransport;children:ReactNode}){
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
    if(!c.signal.aborted){setItems(next);try{const nextControls=raw.uiControls?parseUiControls(raw.uiControls):defaultUiControls;setControls(current=>JSON.stringify(current)===JSON.stringify(nextControls)?current:nextControls);}catch{/* keep last valid controls */}}
   }catch{/* Keep the last working presentation while offline. */}
   finally{clearTimeout(timer);pending=undefined;}
  }
  void refresh();
  const interval=setInterval(refresh,120000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{clearInterval(interval);pending?.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[request]);
 return <Content.Provider value={items}><Controls.Provider value={controls}>{children}</Controls.Provider></Content.Provider>;
}
export function usePresentation(slot:string){return useContext(Content)[slot]??defaultItem(slot);}
export function imageFor(item:Item,fallback:string){return item.photoId?stageImage('/catalog-photos/asset-'+item.photoId+'.webp'):fallback;}

export function useAppUiControls(city:CityId){return useContext(Controls).cities[city];}
