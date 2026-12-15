import {useEffect,useRef,useState} from 'react';
import type {RussianModules} from '../services/russianModules';
export function useStageDirectTyping(modules:RussianModules,target:string,active:boolean){
 const [typing,setTyping]=useState(false),lastInput=useRef(0);
 useEffect(()=>{
  lastInput.current=0;setTyping(false);
  if(!active||!target)return;
  const controller=new AbortController(),s=controller.signal;let timer:ReturnType<typeof setTimeout>|undefined,advertised=false;
  async function tick(){
   if(s.aborted)return;
   try{
    if(document.visibilityState!=='visible'){setTyping(false);return;}
    const next=Date.now()-lastInput.current<4000;
    if(next||advertised){await modules.messaging.typing(target,next,s);advertised=next;}
    if(!s.aborted){const remote=await modules.messaging.typingStatus(target,s);if(!s.aborted)setTyping(remote);}
   }catch{if(!s.aborted)setTyping(false);}
   finally{if(!s.aborted)timer=setTimeout(()=>void tick(),3000);}
  }
  void tick();
  return()=>{controller.abort();if(timer!==undefined)clearTimeout(timer);}; // Server expires typing after 5 seconds; never send using a stale session.
 },[modules,target,active]);
 return {typing,input:(value:string)=>{lastInput.current=value.trim()?Date.now():0;}};
}
