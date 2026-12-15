import {useEffect,useRef,useState} from 'react';
import {RussianAdminError,type RussianAdminClient} from '../services/russianAdmin';
type Props={source:RussianAdminClient;onExpired:()=>void;onGuardChange?:(blocked:boolean)=>void};
type User=Awaited<ReturnType<RussianAdminClient['moderationUsers']>>['items'][number];
type Post=Awaited<ReturnType<RussianAdminClient['moderationPosts']>>['items'][number];
type Selection={kind:'user';item:User}|{kind:'post';item:Post};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminModerationPanel({source,onExpired,onGuardChange}:Props){
 const [mode,setMode]=useState<'user'|'post'>('user'),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[cursor,setCursor]=useState<string|null>(null),[rev,setRev]=useState(0);
 const [userStatus,setUserStatus]=useState<'all'|'active'|'suspended'>('all'),[postStatus,setPostStatus]=useState<'all'|'active'|'hidden'|'removed'>('all');
 const [users,setUsers]=useState<Awaited<ReturnType<RussianAdminClient['moderationUsers']>>|null>(null),[posts,setPosts]=useState<Awaited<ReturnType<RussianAdminClient['moderationPosts']>>|null>(null);
 const [selection,setSelection]=useState<Selection|null>(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [conflict,setConflict]=useState(false);
 const dirty=!!selection&&!!reason.trim();
 const protectedEdit=dirty||busy;
 useEffect(()=>{onGuardChange?.(protectedEdit);return()=>onGuardChange?.(false);},[protectedEdit,onGuardChange]);
 useEffect(()=>{if(!protectedEdit)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[protectedEdit]);
 const mayLeave=()=>!busy&&(!dirty||window.confirm('Отказаться от несохранённого решения?'));
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 function fail(e:unknown){if(!source.getSession())onExpired();else if(e instanceof RussianAdminError&&e.status===409){setConflict(true);setError('Состояние объекта изменилось. Причина сохранена в редакторе. Обновите список и проверьте актуальные данные перед новым решением.');}else setError(e instanceof Error?e.message:'Ошибка модерации.');}
 useEffect(()=>{
  let live=true;const c=new AbortController();setUsers(null);setPosts(null);setSelection(null);setReason('');setConflict(false);
  const load=mode==='user'?source.moderationUsers({status:userStatus,search:query,cursor},c.signal).then(p=>{if(live)setUsers(p);}):source.moderationPosts({status:postStatus,search:query,cursor},c.signal).then(p=>{if(live)setPosts(p);});
  void load.catch(e=>{if(live)fail(e);});
  return()=>{live=false;c.abort();};
 },[source,mode,userStatus,postStatus,query,cursor,rev]);
 async function apply(){
  const c=life.current,s=selection;if(!c||!s||lock.current||conflict||reason.trim().length<5)return;
  if(!window.confirm('Подтвердить изменение доступа или видимости?'))return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(s.kind==='user')await source.setSuspension({userId:s.item.id,revision:s.item.revision,suspended:!s.item.suspended,reason},c.signal);
   else await source.setPostHidden({postId:s.item.id,revision:s.item.revision,hidden:s.item.status==='active',reason},c.signal);
   if(!c.signal.aborted){setSelection(null);setNotice('Изменение сохранено.');setRev(x=>x+1);}
  }catch(e){if(!c.signal.aborted)fail(e);}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 const page=mode==='user'?users:posts;
 return <section className="sb-elite-card p-4 space-y-3"><h2 className="text-xl font-black">Модерация</h2><p className="text-xs text-slate-400">Изменения доступа и видимости фиксируются в журнале. Удаление аккаунтов не предусмотрено.</p>
 <div className="flex gap-2"><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(mode==='user'||!mayLeave())return;setMode('user');setCursor(null);}}>Аккаунты</button><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(mode==='post'||!mayLeave())return;setMode('post');setCursor(null);}}>Публикации</button></div>
 <div className="flex gap-2"><input className={field} disabled={busy} maxLength={100} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по имени, ID или тексту"/><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!mayLeave())return;setCursor(null);setQuery(search.trim());setRev(x=>x+1);}}>Найти</button></div>
 {mode==='user'?<select className={field} disabled={busy} value={userStatus} onChange={e=>{if(!mayLeave())return;setCursor(null);setUserStatus(e.target.value as typeof userStatus);}}><option value="all">Все аккаунты</option><option value="active">Активные</option><option value="suspended">Заблокированные</option></select>:<select className={field} disabled={busy} value={postStatus} onChange={e=>{if(!mayLeave())return;setCursor(null);setPostStatus(e.target.value as typeof postStatus);}}><option value="all">Все публикации</option><option value="active">Активные</option><option value="hidden">Скрытые</option><option value="removed">Удалённые автором</option></select>}
 <button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!mayLeave())return;setError('');setRev(x=>x+1);}}>Обновить</button>
 {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-lime-300">{notice}</p>}
 {page?.items.length===0&&<p>Записей нет.</p>}
 {mode==='user'&&users?.items.map(u=><article key={u.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{u.name}</strong><p className="text-xs break-all">{u.id}</p><p className="text-sm">{u.suspended?'Заблокирован':'Активен'} · {u.verified?'Верифицирован':'Не верифицирован'}</p><p className="text-xs">Premium до: {u.premiumUntil?new Date(u.premiumUntil).toLocaleDateString('ru-RU'):'—'}</p><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!mayLeave())return;setConflict(false);setSelection({kind:'user',item:u});setReason('');}}>{u.suspended?'Восстановить доступ':'Заблокировать'}</button></article>)}
 {mode==='post'&&posts?.items.map(p=><article key={p.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{p.authorName}</strong><p className="text-xs break-all">{p.id} · {p.status==='active'?'Опубликовано':p.status==='hidden'?'Скрыто':'Удалено'}</p><p className="whitespace-pre-wrap break-words text-sm">{p.content}</p>{p.status!=='removed'&&<button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!mayLeave())return;setConflict(false);setSelection({kind:'post',item:p});setReason('');}}>{p.status==='active'?'Скрыть':'Восстановить'}</button>}</article>)}
 {selection&&<div className="rounded-xl border border-lime-300/30 p-3 space-y-2"><p className="break-all text-xs">Объект: {selection.item.id}</p><label className="text-xs">Причина (от 5 символов)<textarea className={field} disabled={busy} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="sb-elite-action" disabled={busy||conflict||reason.trim().length<5} onClick={()=>void apply()}>Подтвердить</button><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(mayLeave()){setSelection(null);setReason('');setConflict(false);}}}>Отмена</button></div>}
 <div className="flex gap-2">{cursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>{if(mayLeave())setCursor(null);}}>В начало</button>}{page?.nextCursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>{if(mayLeave())setCursor(page.nextCursor);}}>Следующая страница</button>}</div>
 </section>;
}
