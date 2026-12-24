import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ImagePlus,Maximize2,Trash2,ImageOff} from 'lucide-react';
import {Modal} from '../components/Modal';
import type {RussianModules} from '../services/russianModules';

type Props={modules:RussianModules;ids:string[];editable?:boolean;publicView?:boolean;busy?:boolean;onAdd?:()=>void;onRemove?:(id:string)=>void};
function PrivateImage({modules,id,enabled=true,full=false}:{modules:RussianModules;id:string;enabled?:boolean;full?:boolean}){
 const [state,setState]=useState<{url:string;error:boolean}>({url:'',error:false}),[retry,setRetry]=useState(0);
 useEffect(()=>{
  setState({url:'',error:false});
  if(!enabled)return;
  const c=new AbortController();let owned='';
  modules.images.read(id,c.signal).then(blob=>{if(!c.signal.aborted){owned=URL.createObjectURL(blob);setState({url:owned,error:false});}}).catch(()=>{if(!c.signal.aborted)setState({url:'',error:true});});
  return()=>{c.abort();if(owned)URL.revokeObjectURL(owned);};
 },[modules,id,enabled,retry]);
 return state.url?<img src={state.url} alt={full?'Фото в полном размере':'Фото портфолио'} draggable={false}/>:<div className="stage-portfolio-placeholder">{state.error?<><ImageOff size={25}/><span>Фото недоступно</span><button type="button" onClick={()=>setRetry(n=>n+1)}>Повторить</button></>:<span role="status">{enabled?'Загружаем фото…':'Фото портфолио'}</span>}</div>;
}
function PhotoCard({modules,id,index,editable,busy,onOpen,onRemove,rail}:{modules:RussianModules;id:string;index:number;editable?:boolean;busy?:boolean;onOpen:()=>void;onRemove:()=>void;rail:HTMLDivElement|null}){
 const node=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
 useEffect(()=>{const el=node.current;if(!el||!rail)return;if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{root:rail,rootMargin:'0px 80px',threshold:0});observer.observe(el);return()=>observer.disconnect();},[rail]);
 return <div ref={node} className="stage-portfolio-card" data-photo-id={id} role="group" aria-label={'Фото '+(index+1)}>
  <PrivateImage modules={modules} id={id} enabled={visible}/>
  <div className="stage-portfolio-card-shade" aria-hidden="true"/>
  <button type="button" className="stage-portfolio-open" aria-label={'Открыть фото '+(index+1)} onClick={onOpen}><span><Maximize2 size={19}/></span></button>
  {editable&&<button type="button" className="stage-portfolio-remove" aria-label="Убрать фото" disabled={busy} onClick={onRemove}><Trash2 size={18}/></button>}
  <span className="stage-portfolio-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
 </div>;
}
export function StagePortfolio({modules,ids,editable=false,publicView=false,busy=false,onAdd,onRemove}:Props){
 const [rail,setRail]=useState<HTMLDivElement|null>(null),[active,setActive]=useState(0),[view,setView]=useState<string|null>(null);
 const previous=useRef(ids),touch=useRef<{x:number;y:number}|null>(null),trigger=useRef<HTMLElement|null>(null);
 const add=editable&&ids.length<5,slides=ids.length+(add?1:0),current=view?ids.indexOf(view):-1;
 useEffect(()=>{setActive(n=>Math.max(0,Math.min(n,slides-1)));},[slides]);
 const go=(index:number,instant=false)=>{const el=rail?.children.item(index) as HTMLElement|null;if(!rail||!el)return;rail.scrollTo({left:rail.scrollLeft+el.getBoundingClientRect().left-rail.getBoundingClientRect().left,behavior:instant||window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};
 useEffect(()=>{const old=previous.current;previous.current=ids;if(!rail)return;const next=ids.findIndex(id=>!old.includes(id));if(next>=0&&editable)go(next);},[ids,rail,editable]);
 useEffect(()=>{if(view&&!ids.includes(view))setView(null);},[ids,view]);
 function close(){
  const selected=current>=0?rail?.children.item(current) as HTMLElement|null:null;
  setView(null);
  requestAnimationFrame(()=>{
   const focus=selected?.querySelector<HTMLButtonElement>('.stage-portfolio-open')??trigger.current;
   if(!focus?.isConnected)return;
   if(selected){
    // Fixed navigation is not part of the browser's visible scroll rectangle.
    // Restore the selected portrait into the unobstructed area before focusing.
    selected.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   }
   focus.focus({preventScroll:true});
  });
 }
 function step(delta:number){const id=ids[current+delta];if(id){setView(id);go(current+delta);}}
 function sync(){if(!rail)return;const left=rail.getBoundingClientRect().left;let nearest=0,distance=Infinity;Array.from(rail.children).forEach((el,i)=>{const d=Math.abs(el.getBoundingClientRect().left-left);if(d<distance){distance=d;nearest=i;}});setActive(nearest);}
 return <section className="stage-portfolio" aria-label="Спортивное портфолио">
  <header className="stage-portfolio-head"><div><h3>Спортивное портфолио</h3><p>{publicView?'Спортивные моменты':'Твой спорт. Твои моменты.'}</p></div><span className="stage-portfolio-count">{publicView?ids.length+' фото':ids.length+'/5'}</span></header>
  {slides>0?<><div ref={setRail} className="stage-portfolio-rail" onScroll={sync} aria-label="Карусель фотографий" tabIndex={0} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(Math.max(0,Math.min(slides-1,active+(e.key==='ArrowRight'?1:-1))));}}}>
   {ids.map((id,index)=><PhotoCard key={id} modules={modules} id={id} index={index} rail={rail} editable={editable} busy={busy} onOpen={()=>{trigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setView(id);}} onRemove={()=>onRemove?.(id)}/>)}
   {add&&<button type="button" className="stage-portfolio-card stage-portfolio-add" disabled={busy} onClick={onAdd}><span className="stage-portfolio-add-icon"><ImagePlus size={27}/></span><strong>Добавить фото</strong><small>{ids.length?'Ещё один спортивный момент':'Начни свою историю'}</small><span className="stage-portfolio-add-format">JPEG · PNG · WebP</span></button>}
  </div><div className="stage-portfolio-controls"><button type="button" aria-label="Предыдущая карточка" disabled={active===0} onClick={()=>go(active-1)}><ChevronLeft size={20}/></button><div className="stage-portfolio-dots">{Array.from({length:slides},(_,i)=><button type="button" key={i} aria-label={i===ids.length?'Карточка добавления':'Перейти к фото '+(i+1)} aria-current={i===active?'true':undefined} onClick={()=>go(i)}><span/></button>)}</div><button type="button" aria-label="Следующая карточка" disabled={active>=slides-1} onClick={()=>go(active+1)}><ChevronRight size={20}/></button></div></>:<p className="stage-portfolio-empty">Здесь будут фотографии твоих спортивных моментов.</p>}
  {editable&&<p className="sb-elite-muted text-xs">До 5 фотографий по 10 МБ. Видимость для других пользователей зависит от согласия на распространение данных.</p>}
  {current>=0&&<Modal variant="elite" isOpen portal fullScreenOnMobile maxWidth="xl" title="Спортивное портфолио" subtitle={'Фото '+(current+1)+' из '+ids.length} onClose={close}>
   <div data-no-back-swipe className="stage-portfolio-viewer" onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}}} onTouchStart={e=>{const t=e.touches[0];touch.current=t?{x:t.clientX,y:t.clientY}:null;}} onTouchEnd={e=>{const start=touch.current,t=e.changedTouches[0];touch.current=null;if(start&&t&&Math.abs(t.clientX-start.x)>45&&Math.abs(t.clientX-start.x)>Math.abs(t.clientY-start.y)*1.5)step(t.clientX<start.x?1:-1);}} onTouchCancel={()=>{touch.current=null;}}>
    <div className="stage-portfolio-viewer-image"><PrivateImage key={ids[current]} modules={modules} id={ids[current]!} full/></div>
    <div className="stage-portfolio-viewer-nav"><button type="button" aria-label="Предыдущее фото" disabled={current===0} onClick={()=>step(-1)}><ChevronLeft size={22}/></button><span>{current+1} / {ids.length}</span><button type="button" aria-label="Следующее фото" disabled={current===ids.length-1} onClick={()=>step(1)}><ChevronRight size={22}/></button></div>
   </div>
  </Modal>}
 </section>;
}
