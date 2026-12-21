import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {RussianModules} from '../services/russianModules';

const Usage=createContext<{enabled:boolean;change:(value:boolean)=>void}|null>(null);

// The parent keys this boundary by account and sign-in session. Never persist consent.
export function RussianUsage({modules,permission,children}:{modules:RussianModules;permission:{enabled:boolean};children:ReactNode}){
 const [enabled,setEnabled]=useState(false);
 function change(value:boolean){
  permission.enabled=value;
  setEnabled(value);
 }
 useEffect(()=>{
  if(!enabled)return;
  let controller:AbortController|undefined;
  let timer:number|undefined;
  let last=0,start=0,pending=false;
  function pause(){
   window.clearInterval(timer);
   controller?.abort();
   controller=undefined;
   pending=false;
  }
  async function send(seconds:number){
   const current=controller;
   if(!current||pending||!permission.enabled||document.hidden)return;
   pending=true;
   try{await modules.analytics(seconds,current.signal);}
   finally{if(controller===current)pending=false;}
  }
  function activity(){
   if(document.hidden||!document.hasFocus())return;
   const now=performance.now();
   if(now-last>60000)start=now;
   last=now;
   if(controller)return;
   controller=new AbortController();
   start=now;
   void send(0);
   timer=window.setInterval(()=>{
    const at=performance.now();
    if(document.hidden||!document.hasFocus()||at-last>60000){pause();return;}
    const seconds=Math.floor((at-start)/1000);
    start=at;
    if(seconds>0)void send(Math.min(30,seconds));
   },30000);
  }
  function visible(){if(document.hidden)pause();else activity();}
  const events=['pointerdown','keydown','scroll','touchstart','focus','pageshow'];
  for(const name of events)window.addEventListener(name,activity,{passive:true,capture:name==='scroll'});
  document.addEventListener('visibilitychange',visible);
  window.addEventListener('blur',pause);
  window.addEventListener('pagehide',pause);
  activity();
  return ()=>{
   pause();
   for(const name of events)window.removeEventListener(name,activity,name==='scroll');
   document.removeEventListener('visibilitychange',visible);
   window.removeEventListener('blur',pause);
   window.removeEventListener('pagehide',pause);
  };
 },[enabled,modules,permission]);
 return <Usage.Provider value={{enabled,change}}>{children}</Usage.Provider>;
}

export function UsagePreference(){
 const value=useContext(Usage);
 if(!value)return null;
 return <div className="sb-elite-card">
  <label className="flex items-center gap-3 cursor-pointer min-h-11">
   <input type="checkbox" className="shrink-0 size-5 accent-lime-400" checked={value.enabled} aria-describedby="usage-details" onChange={e=>value.change(e.target.checked)}/>
   <strong>Статистика использования</strong>
  </label>
  <p id="usage-details" className="sb-elite-muted text-xs">Разрешить SportBuddy78 учитывать число сеансов и время активности моего аккаунта для улучшения сервиса. Выбор сбросится при выходе или перезапуске приложения, а на сайте — при обновлении страницы.</p>
 </div>;
}
