import {useEffect,useRef} from 'react';
import {App} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {isStageBackSwipe} from '../../shared/mobile-navigation.js';
import {backLayers} from '../hooks/useMobileNavigation';

// All entries (visible back button, Android system Back and the edge swipe)
// use the same guarded destination. Portalled dialogs are registered separately.
export function useStageBack(fallback:()=>boolean){
 const latest=useRef(fallback);latest.current=fallback;
 const dispatch=useRef<()=>boolean>(()=>false);
 dispatch.current=()=>backLayers.closeTop()||latest.current();
 const lastPhysical=useRef<{source:'native'|'swipe';at:number}|null>(null);
 const goBack=()=>dispatch.current();
 // Only coalesce two different physical sources reporting the same edge gesture.
 // A deliberate button/keyboard Back on a newly opened screen must never be swallowed.
 const physicalBack=(source:'native'|'swipe')=>{const at=performance.now(),previous=lastPhysical.current;if(previous&&previous.source!==source&&at-previous.at<350){lastPhysical.current=null;return true;}const handled=dispatch.current();if(handled)lastPhysical.current={source,at};return handled;};
 useEffect(()=>{
  const android=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
  const listener=android?App.addListener('backButton',()=>{
   const focused=document.activeElement;
   if(focused instanceof HTMLElement&&focused.matches('input,textarea,[contenteditable="true"]')){focused.blur();return;}
   if(!physicalBack('native'))void App.minimizeApp().catch(()=>{});
  }):null;
  void listener?.catch(()=>{});
  let start:{x:number;y:number;time:number}|null=null;
  let suppress:{until:number;x:number;y:number}|null=null;
  const cancel=()=>{start=null;};
  const begin=(e:TouchEvent)=>{
   cancel();if(e.touches.length!==1||innerWidth>=768)return;
   const target=e.target instanceof Element?e.target:null;if(!target)return;
   if(target.closest('button,a,input,textarea,select,[contenteditable],.leaflet-container,[data-no-tab-swipe],[data-no-back-swipe],video,canvas'))return;
   for(let p:Element|null=target;p&&p!==document.body;p=p.parentElement){if(p.scrollWidth>p.clientWidth+4&&/auto|scroll/.test(getComputedStyle(p).overflowX))return;}
   const point=e.touches[0]!;if(point.clientX<(android?24:0)||point.clientX>64)return;
   start={x:point.clientX,y:point.clientY,time:performance.now()};
  };
  const move=(e:TouchEvent)=>{if(e.touches.length!==1||start&&Math.abs(e.touches[0]!.clientY-start.y)>32)cancel();};
  const end=(e:TouchEvent)=>{const origin=start;cancel();const point=e.changedTouches[0];if(!origin||!point)return;
   if(isStageBackSwipe(origin.x,innerWidth,point.clientX-origin.x,point.clientY-origin.y,performance.now()-origin.time,android)&&physicalBack('swipe'))suppress={until:performance.now()+400,x:point.clientX,y:point.clientY};
  };
  const click=(e:MouseEvent)=>{if(suppress&&performance.now()<suppress.until&&Math.hypot(e.clientX-suppress.x,e.clientY-suppress.y)<32){e.preventDefault();e.stopImmediatePropagation();suppress=null;}};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.repeat&&!e.defaultPrevented){if(goBack())e.preventDefault();}};
  document.addEventListener('touchstart',begin,{passive:true});document.addEventListener('touchmove',move,{passive:true});document.addEventListener('touchend',end,{passive:true});document.addEventListener('touchcancel',cancel,{passive:true});document.addEventListener('click',click,true);window.addEventListener('keydown',key);
  return()=>{void listener?.then(handle=>handle.remove()).catch(()=>{});document.removeEventListener('touchstart',begin);document.removeEventListener('touchmove',move);document.removeEventListener('touchend',end);document.removeEventListener('touchcancel',cancel);document.removeEventListener('click',click,true);window.removeEventListener('keydown',key);};
 },[]);
 return goBack;
}
