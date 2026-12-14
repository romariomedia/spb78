import {CalendarDays} from 'lucide-react';
import type {ActivityScope,ActivitySource} from '../lib/eliteActivity';

export function EliteActivityScope({scope,onChange,source,onSource}: {scope:ActivityScope;onChange:(value:ActivityScope)=>void;source?:ActivitySource;onSource?:(value:ActivitySource)=>void}){
 return <div className="sb-activity-scope">
   <div className="sb-elite-segments sb-activity-segments" aria-label="Период тренировок">
     {([['all','Все'],['upcoming','Предстоящие'],['history','Завершённые']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={scope===id} onClick={()=>onChange(id)}>{label}</button>)}
   </div>
   {source&&onSource&&<div className="sb-activity-chips" aria-label="Организатор тренировок">
     {([['all','Все организаторы'],['official','Официальные SB78'],['community','Сообщество']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={source===id} onClick={()=>onSource(id)}>{label}</button>)}
   </div>}
 </div>;
}

export function EliteActivityEmpty({title,description,onReset}: {title:string;description:string;onReset?:()=>void}){
 return <div className="sb-elite-card sb-activity-empty"><CalendarDays size={32}/><h3 className="sb-elite-heading">{title}</h3><p>{description}</p>{onReset&&<button type="button" className="sb-elite-action" onClick={onReset}>Сбросить фильтры</button>}</div>;
}

