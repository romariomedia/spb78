import {useBackLayer} from '../hooks/useMobileNavigation';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
import {useEffect,useRef,useState} from 'react';
import {EliteChatConversation} from '../components/EliteChatViews';
import {Modal} from '../components/Modal';
import {StageCityReport} from './StageCityReport';
import {groupMessage,type GroupEntry} from './stageGroupPresentation';
import type {ChatMessage} from '../lib/types';
import type {RussianModules} from '../services/russianModules';
import {deniedChat,rejectedSend} from './stageSendFailure';
type TrainingCursor=Awaited<ReturnType<RussianModules['trainings']['messages']>>['nextCursor'];
type CityCursor=Awaited<ReturnType<RussianModules['cityMeetings']['history']>>['nextCursor'];
type PageCursor={source:'training';value:NonNullable<TrainingCursor>}|{source:'city';value:NonNullable<CityCursor>};
export function StageGroupConversation({entry,uid,modules,onBack,onUnread}:{entry:GroupEntry;uid:string;modules:RussianModules;onBack:()=>void;onUnread:(n:number)=>void}){
 const [rows,setRows]=useState<ChatMessage[]>([]),[cursor,setCursor]=useState<PageCursor|null>(null),[archived,setArchived]=useState(entry.archived),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[draft,setDraft]=useState(''),[report,setReport]=useState<string|null>(null);
 const background=useRef<AbortController|null>(null),[refreshError,setRefreshError]=useState(false);
 const life=useRef<AbortController|null>(null),lock=useRef(false),pending=useRef<{key:string;text:string}|null>(null),scrollRef=useRef<HTMLDivElement|null>(null);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;background.current?.abort();lock.current=true;setBusy(true);setError('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted){if(deniedChat(e)){pending.current=null;setDraft('');setRows([]);setLoaded(false);setCursor(null);setReport(null);}setError(e instanceof Error?e.message:'Не удалось выполнить запрос.');}}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 async function load(s:AbortSignal,before:PageCursor|null=null){
  let page:ChatMessage[],next:PageCursor|null,readOnly:boolean;
  if(entry.source==='training'){
   const r=await modules.trainings.messages(entry.id,before?.source==='training'?before.value:null,s);
   page=r.messages.map(m=>groupMessage(entry.thread.id,m,m.senderId===uid,uid));next=r.nextCursor?{source:'training',value:r.nextCursor}:null;readOnly=r.archived;
   if(!before&&r.readThroughId&&document.visibilityState==='visible'){try{const n=await modules.trainings.read(entry.id,r.readThroughId,s);if(!s.aborted)onUnread(n);}catch{if(!s.aborted)setError('Не удалось обновить отметку прочтения.');}}
  }else{
   const r=await modules.cityMeetings.history(entry.id,before?.source==='city'?before.value:null,s);
   page=r.messages.map(m=>groupMessage(entry.thread.id,m,m.mine,uid));next=r.nextCursor?{source:'city',value:r.nextCursor}:null;readOnly=r.archived;
   if(!before&&r.readThroughId&&document.visibilityState==='visible'){try{const n=await modules.cityMeetings.read(entry.id,r.readThroughId,s);if(!s.aborted)onUnread(n);}catch{if(!s.aborted)setError('Не удалось обновить отметку прочтения.');}}
  }
  if(s.aborted)return;
  setRows(old=>[...new Map((before?[...page,...old]:page).map(m=>[m.id,m])).values()].sort((a,b)=>a.timestamp-b.timestamp||a.id.localeCompare(b.id)));
  setCursor(next);setArchived(readOnly);if(readOnly&&pending.current){setError('Чат архивирован. Отправка не подтверждена; проверьте историю.');pending.current=null;setDraft('');}setLoaded(true);setRefreshError(false);
 }
 useEffect(()=>{const c=new AbortController();life.current=c;void act(s=>load(s));return()=>{c.abort();life.current=null;lock.current=false;};},[modules,entry.id,entry.source]);
 useStageVisibleRefresh(loaded,modules.scopeKey+':'+entry.thread.id,archived?30000:8000,async outer=>{
  const box=scrollRef.current;
  if(lock.current||pending.current||report||rows.length>50||box&&box.scrollHeight-box.scrollTop-box.clientHeight>=96)return;
  const ctrl=new AbortController();background.current=ctrl;
  const abort=()=>ctrl.abort();if(outer.aborted)abort();else outer.addEventListener('abort',abort,{once:true});
  try{await load(ctrl.signal);if(!ctrl.signal.aborted&&box)requestAnimationFrame(()=>{if(!ctrl.signal.aborted&&scrollRef.current===box)box.scrollTop=box.scrollHeight;});}
  catch(e){if(!ctrl.signal.aborted){setRefreshError(true);if(deniedChat(e)){pending.current=null;setDraft('');setRows([]);setLoaded(false);setCursor(null);setReport(null);setError('Доступ к переписке изменился.');}}}
  finally{outer.removeEventListener('abort',abort);if(background.current===ctrl)background.current=null;}
 });
 function send(){if(!loaded||archived||lock.current||!draft.trim())return;const p=pending.current??{key:crypto.randomUUID(),text:draft.trim()};if(p.text!==draft.trim())return;pending.current=p;void act(async s=>{try{if(entry.source==='training')await modules.trainings.sendMessage(entry.id,p.key,p.text,s);else await modules.cityMeetings.send(entry.id,p.key,p.text,s);}catch(e){if(!s.aborted&&rejectedSend(e))pending.current=null;throw e;}if(!s.aborted){pending.current=null;setDraft('');await load(s);}});}
 function back(){if(lock.current||pending.current){setError('Сначала подтвердите отправку сообщения.');return;}if(draft.trim()&&!window.confirm('Выйти из диалога без сохранения сообщения?'))return;onBack();}
 useBackLayer(true,back,40);
 useEffect(()=>{if(!draft.trim()&&!busy&&!pending.current)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[draft,busy]);
 const thread={...entry.thread,messages:rows,archivedAt:archived?(entry.thread.archivedAt??entry.thread.createdAt):undefined};
 return <section className="space-y-3">{error&&<p role="alert">{error}</p>}{!loaded?<><button disabled={busy} onClick={back}>К диалогам</button><button disabled={busy} onClick={()=>void act(s=>load(s))}>Загрузить переписку</button>{busy&&<p role="status">Загрузка сообщений…</p>}</>:<EliteChatConversation thread={thread} user={{id:uid,matchIds:[]}} users={[]} scrollRef={scrollRef} offline={refreshError} safetyWarning={null} typingNames={[]} draft={draft} sending={busy} draftLocked={!!pending.current} replyTarget={null} deleteTarget={null} trainings={[]} allowInvitations={false} allowReply={false} allowDelete={false} allowGroupReport hideReceipt onReportMessage={setReport} onBack={back} onReport={()=>{}} onDraft={v=>{if(!lock.current&&!pending.current)setDraft(v);}} onSend={send} onReply={()=>{}} onDeleteTarget={()=>{}} onDelete={()=>{}} onDismissWarning={()=>{}} onTraining={()=>{}}/>}{rows.length>50&&<p className="sb-chat-note">Просмотр ранней истории. Обновите переписку для возврата к последним сообщениям.</p>}{cursor&&<button disabled={busy||!!pending.current} onClick={()=>void act(s=>load(s,cursor))}>Ранние сообщения</button>}<button disabled={busy} onClick={()=>void act(s=>load(s))}>Обновить переписку</button>{pending.current&&<p role="status">Отправка не подтверждена. Повтор использует исходный идентификатор.</p>}{report&&<Modal variant="elite" isOpen onClose={()=>setReport(null)} title="Пожаловаться на сообщение"><StageCityReport modules={modules} meetingId={entry.id} messageId={report} source={entry.source}/></Modal>}</section>;
}
