import {useEffect,useRef} from 'react';
export function useStageVisibleRefresh(active:boolean,key:string,interval:number,refresh:(signal:AbortSignal)=>Promise<void>){
 const callback=useRef(refresh);callback.current=refresh;
 useEffect(()=>{if(!active)return;let disposed=false,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
  const clear=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
  const schedule=()=>{clear();if(!disposed&&document.visibilityState==='visible')timer=setTimeout(()=>void tick(),interval);};
  async function tick(){clear();if(disposed||controller||document.visibilityState!=='visible')return;
   const c=new AbortController();controller=c;
   try{await callback.current(c.signal);}catch{/* caller owns error state */}finally{if(controller===c)controller=undefined;schedule();}
  }
  function visibility(){if(document.visibilityState==='visible'){if(!controller)void tick();}else{clear();controller?.abort();}}
  document.addEventListener('visibilitychange',visibility);schedule();
  return()=>{disposed=true;clear();controller?.abort();document.removeEventListener('visibilitychange',visibility);};
 },[active,key,interval]);
}
