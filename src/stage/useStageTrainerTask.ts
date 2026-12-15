import {useEffect,useRef,useState} from 'react';
import type {RussianModules} from '../services/russianModules';
export function useStageTrainerTask(modules:RussianModules){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;lock.current=false;return()=>{c.abort();if(life.current===c)life.current=null;};},[modules]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось выполнить запрос.');}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 return {busy,error,notice,setNotice,act};
}
