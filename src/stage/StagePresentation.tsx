import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {defaultItem,parsePresentation,type Item} from '../services/presentation';
import type {RussianTransport} from '../services/russianSessionTransport';
import {stageImage} from './deviceTestImage';

const Content=createContext<Record<string,Item>>({});
export function StagePresentation({request,children}:{request:RussianTransport;children:ReactNode}){
 const [items,setItems]=useState<Record<string,Item>>({});
 useEffect(()=>{
  let pending:AbortController|undefined;
  async function refresh(){
   if(pending||document.hidden)return;
   const c=pending=new AbortController(),timer=setTimeout(()=>c.abort(),10000);
   try{
    const response=await request('/presentation',{method:'GET',cache:'no-store',redirect:'error',signal:c.signal});
    if(!response.ok)return;
    const next=parsePresentation(await response.json());
    if(!c.signal.aborted)setItems(next);
   }catch{/* Keep the last working presentation while offline. */}
   finally{clearTimeout(timer);pending=undefined;}
  }
  void refresh();
  const interval=setInterval(refresh,120000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{clearInterval(interval);pending?.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[request]);
 return <Content.Provider value={items}>{children}</Content.Provider>;
}
export function usePresentation(slot:string){return useContext(Content)[slot]??defaultItem(slot);}
export function imageFor(item:Item,fallback:string){return item.photoId?stageImage('/catalog-photos/asset-'+item.photoId+'.webp'):fallback;}
