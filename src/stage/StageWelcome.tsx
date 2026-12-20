import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarPlus,ChevronLeft,Footprints,History} from 'lucide-react';
import {Modal} from '../components/Modal';
import {isBetaActive} from '../../shared/access-policy.js';
import run from './welcome/run.webp?url';
import team from './welcome/team.webp?url';
import bike from './welcome/bike.webp?url';
import box from './welcome/box.webp?url';

const chapters=[
 {image:run,tag:'Активность',title:'Твой пульт на старте',body:'Внизу раздела «Активность» — три быстрые кнопки. Попробуй их прямо здесь. RUN откроет выбор бега или велосипеда без запуска записи.'},
 {image:team,tag:'Тренировки',title:'Собери свою команду',body:'Выбери вид спорта и место, укажи местное время и число участников. Проверь карточку перед публикацией. После записи у команды появится общий чат.',action:'create',label:'Создать тренировку'},
 {image:bike,tag:'RUN / BIKE',title:'Беги или крути педали',body:'Выбери пробежку или велопрогулку. Разреши доступ к геопозиции и дождись GPS. Сохранённые маршруты и результаты ищи в «Моей истории».',action:'run',label:'Выбрать бег или велосипед'},
 {image:'/elite/entry-auth-team.webp',tag:'Люди и лента',title:'Найди своих',body:'Отметь любимые виды спорта и добавь фотографии в профиль. Ищи напарников в разделе «Люди», общайся после взаимной симпатии и делись результатами в ленте.',action:'people',label:'Посмотреть анкеты'},
 {image:'/elite/city-places.webp',tag:'Город',title:'Выбери место встречи',body:'В Петербурге и Хабаровске загляни в «Места города», «Афишу» и «Восстановление». С площадки можно перейти к созданию тренировки. Бронь согласуй отдельно.',action:'city',label:'Открыть город'},
 {image:box,tag:'Прогресс и BOX',title:'Три цели на первые 30 дней',body:'За 7, 14 и 28 подтверждённых тренировок можно открыть по одному BOX при наличии призов. Засчитывается одна тренировка в день. Стартовый Premium действует 30 дней с первой регистрации. Продли его без перерыва, чтобы сохранить прогресс. Дни за медали и промокоды для BOX не подходят.',action:'economy',label:'Посмотреть награды'}
] as const;
export type WelcomeAction='history'|'run'|'create'|'people'|'city'|'economy';
const key=(uid:string)=>'sb78:tour:v1:'+uid;
export function shouldShowWelcome(uid:string){
 try{return localStorage.getItem(key(uid))!=='seen';}catch{return true;}
}
export function rememberWelcome(uid:string){
 try{localStorage.setItem(key(uid),'seen');}catch{/* optional per-device preference */}
}
export function StageWelcome({onClose,go}:{onClose:()=>void;go:(action:WelcomeAction)=>void}){
 const [index,setIndex]=useState(0),part=chapters[index]!,last=index===chapters.length-1;
 const root=useRef<HTMLDivElement>(null),touch=useRef<{x:number;y:number}|null>(null);
 function move(delta:number){setIndex(i=>Math.max(0,Math.min(chapters.length-1,i+delta)));}
 useEffect(()=>{
  const dialog=root.current?.closest<HTMLElement>('[role=dialog]');
  const previous=document.activeElement;
  dialog?.querySelector<HTMLButtonElement>('[aria-label="Закрыть"]')?.focus({preventScroll:true});
  return()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 useEffect(()=>{const body=root.current?.parentElement;if(body)body.scrollTop=0;},[index]);
 return <Modal portal isOpen variant="elite" title="Обзор SportBuddy78" onClose={onClose} footer={
  <div className="sb-tour-controls">
   <button type="button" aria-label="Назад по обзору" disabled={!index} onClick={()=>move(-1)}><ChevronLeft size={19}/></button>
   <span>{index+1} / {chapters.length}</span>
   <button className="sb-elite-action" type="button" onClick={()=>last?onClose():move(1)}>{last?'Готово':'Далее'}<ArrowRight size={17}/></button>
  </div>}>
  <div className="sb-tour" ref={root} onTouchStart={e=>{const t=e.touches[0];touch.current=e.touches.length===1&&t?{x:t.clientX,y:t.clientY}:null;}}
   onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{const t=e.changedTouches[0],s=touch.current;touch.current=null;if(!t||!s)return;const dx=t.clientX-s.x;if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(t.clientY-s.y))move(dx<0?1:-1);}}>
   <div className="sb-tour-steps" aria-hidden>{chapters.map((c,i)=><i key={c.tag} data-filled={i<=index}/>)}</div>
   <img key={part.image} src={part.image} alt="" decoding="async" draggable={false}/>
   <div aria-live="polite" aria-atomic="true"><small>{part.tag}</small><h2>{part.title}</h2><p>{part.body}</p>
   {last&&isBetaActive()&&<p>Зачёт BOX начнётся 1 января 2027 года. Тренировки во время беты не учитываются.</p>}</div>
   {'action' in part?<button type="button" className="sb-tour-link" onClick={()=>go(part.action)}>{part.label}<ArrowRight size={16}/></button>:
    <div className="sb-tour-dock">
     <button type="button" onClick={()=>go('history')}><History/>Моя история</button>
     <button type="button" onClick={()=>go('run')}><Footprints/>RUN</button>
     <button type="button" onClick={()=>go('create')}><CalendarPlus/>Создать тренировку</button>
    </div>}
  </div>
 </Modal>;
}
