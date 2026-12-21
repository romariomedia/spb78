import {usePresentation} from './StagePresentation';
import {createContext,useContext,useEffect,useId,useState,type ReactNode} from 'react';
import {Check,ChevronDown,Info} from 'lucide-react';

// Version the guide independently of permissions and legal agreements.
const guides = {home:true,profile:true,profileEdit:true,privacy:true,people:true,matches:true,friends:true,messages:true,invitation:true,meeting:true,feed:true,city:true,activity:true,createTraining:true,joinTraining:true,run:true,routes:true,sportId:true,premium:true,box:true} as const;
type GuideId=keyof typeof guides;

type GuideState={seen:readonly GuideId[];dismiss:(id:GuideId)=>void};
const GuideContext=createContext<GuideState|null>(null);
const storageKey=(uid:string)=>'sb78_stage_guides_v1:'+uid;
function readSeen(uid:string):GuideId[]{
 try{
  const raw:unknown=JSON.parse(localStorage.getItem(storageKey(uid))??'[]');
  return Array.isArray(raw)?[...new Set(raw.filter((x):x is GuideId=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(guides,x)))]:[];
 }catch{return [];}
}
export function StageGuideProvider({uid,children}:{uid:string;children:ReactNode}){
 return <GuideSession key={uid} uid={uid}>{children}</GuideSession>;
}
function GuideSession({uid,children}:{uid:string;children:ReactNode}){
 const [seen,setSeen]=useState<GuideId[]>(()=>readSeen(uid));
 useEffect(()=>{try{localStorage.setItem(storageKey(uid),JSON.stringify(seen));}catch{/* Guidance still works in memory when storage is unavailable. */}},[uid,seen]);
 const dismiss=(id:GuideId)=>setSeen(old=>old.includes(id)?old:[...old,id]);
 return <GuideContext.Provider value={{seen,dismiss}}>{children}</GuideContext.Provider>;
}

/** Non-blocking, contextual help; never substitutes for consent or a confirmation. */
export function StageGuide({id}:{id:GuideId}){
 const context=useContext(GuideContext),bodyId=useId();
 const [reopened,setReopened]=useState<GuideId|null>(null);
 const {title,body}=usePresentation('guide.'+id);
 if(!context)return null;
 const expanded=!context.seen.includes(id)||reopened===id;
 function toggle(){
  if(expanded){context?.dismiss(id);setReopened(null);}
  else setReopened(id);
 }
 return <aside className={'stage-guide'+(expanded?' is-expanded':'')} data-guide={id} aria-label={title}>
  <div className="stage-guide-copy" id={bodyId} hidden={!expanded}>
   <Info size={20} aria-hidden="true"/>
   <div><h3>{title}</h3><p>{body}</p></div>
  </div>
  <button type="button" className="stage-guide-toggle" aria-label={(expanded?'Понятно: ':'Как это работает: ')+title} aria-expanded={expanded} aria-controls={bodyId} onClick={toggle}>
   {expanded?<><Check size={16} aria-hidden="true"/>Понятно</>:<><Info size={16} aria-hidden="true"/><span>Как это работает</span><ChevronDown size={16} aria-hidden="true"/></>}
  </button>
 </aside>;
}
