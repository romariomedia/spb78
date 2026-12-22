import {usePresentation,imageFor} from './StagePresentation';
import {StageGuide} from './StageGuide';
import {CITIES,cityFromRecord,type CityId} from '../../shared/cities.js';
import {StageStories} from './StageStories';
import {StageFeedPartners} from './StageFeedPartners';
import {ChevronDown,ChevronRight,Ticket} from 'lucide-react';
import {StageEventCard,StageCityDirectory} from './StageCityDirectory';
import type {DirectoryCard} from '../../shared/city-directory-policy.js';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {EliteFeedIntro,EliteFeedEmpty} from '../components/EliteFeedIntro';
import {PostCard} from '../components/PostCard';
import {FeedComposerView,type FeedComposition} from '../components/FeedComposerView';
import {Modal} from '../components/Modal';
import type {FeedPost} from '../lib/types';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {FEED_RETENTION_NOTICE} from '../services/russianSocial';
type Post=Awaited<ReturnType<RussianModules['social']['feed']>>['posts'][number];
type Thread=Awaited<ReturnType<RussianModules['social']['feedComments']>>;
const msg=(e:unknown)=>e instanceof Error?e.message:'Не удалось выполнить запрос.';
function Asset({modules,id,video,expiresAt}:{modules:RussianModules;id:string;video:boolean;expiresAt?:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[requested,setRequested]=useState(0);
 useEffect(()=>{
  if(!requested)return;let live=true,owned='';const c=new AbortController();setLoading(true);setError('');setUrl('');
  const expire=expiresAt?Date.parse(expiresAt)-Date.now():Infinity;
  if(expire<=0){setLoading(false);setError('Срок хранения истёк.');return;}
  const timeout=Number.isFinite(expire)?setTimeout(()=>{live=false;c.abort();if(owned)URL.revokeObjectURL(owned);setUrl('');setLoading(false);setError('Срок хранения истёк.');},Math.min(expire,2147483647)):undefined;
  (video?modules.images.readVideo(id,c.signal):modules.images.read(id,c.signal)).then(blob=>{if(live){owned=URL.createObjectURL(blob);setUrl(owned);}}).catch(e=>{if(live)setError(msg(e));}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;c.abort();clearTimeout(timeout);if(owned)URL.revokeObjectURL(owned);};
 },[modules,id,video,requested,expiresAt]);
 return <div>{url?(video?<video controls playsInline preload="none" src={url}/>:<img className="post-image" src={url} alt="Фото публикации"/>):<button disabled={loading} onClick={()=>setRequested(n=>n+1)}>{loading?'Загрузка…':error?'Повторить загрузку':video?'Загрузить видео':'Показать фото'}</button>}{error&&<p role="alert">{error}</p>}</div>;
}

function FeedEvents({modules,onEvents,city}:{modules:RussianModules;onEvents:()=>void;city:CityId}){
 const [expanded,setExpanded]=useState(false),[items,setItems]=useState<DirectoryCard[]>([]),[loaded,setLoaded]=useState(false),[error,setError]=useState(false),[days,setDays]=useState<7|30>(30),[filter,setFilter]=useState('Все'),[selected,setSelected]=useState<string|undefined>(),[revision,setRevision]=useState(0);
 useEffect(()=>{if(!expanded)return;const c=new AbortController();setLoaded(false);setError(false);modules.cityDirectory.list('event',city,c.signal).then(r=>{if(!c.signal.aborted){setItems(r);setLoaded(true);}}).catch(()=>{if(!c.signal.aborted)setError(true);});return()=>c.abort();},[modules,expanded,revision,city]);
 const visible=items.filter(x=>(x.startsAt??0)>Date.now()&&(x.startsAt??0)<=Date.now()+days*86400000&&(filter==='Все'||(filter==='Медиалиги'?x.isMediaLeague:x.sport===filter)));
 return <section className="sb-feed-events stage-home-events">
  <button type="button" className="stage-home-events-toggle" aria-expanded={expanded} aria-controls="stage-home-events-content" onClick={()=>{setExpanded(x=>!x);setSelected(undefined);}}>
   <span className="stage-home-events-icon"><Ticket size={23} aria-hidden/></span>
   <span className="stage-home-events-copy"><strong>Спортивная афиша</strong><small>{CITIES[city].name} · события и компания</small></span>
   <span className="stage-home-events-chevron"><ChevronDown size={20} aria-hidden/></span>
  </button>
  <div id="stage-home-events-content" className="stage-home-events-panel" hidden={!expanded}>
   {expanded&&(selected?<StageCityDirectory key={selected} modules={modules} city={city} kind="event" initialId={selected} onClose={()=>{setSelected(undefined);setRevision(x=>x+1);}}/>:<>
    <div className="stage-home-events-period" role="group" aria-label="Период афиши">{([7,30] as const).map(d=><button type="button" key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} дней</button>)}</div>
    <div className="stage-home-events-sports" role="group" aria-label="Вид спорта в афише">{['Все','Хоккей','Футбол','Баскетбол','Волейбол','Медиалиги'].map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    <p className="stage-home-events-note">«Иду» — поиск компании; билет приобретается отдельно.</p>
    {error?<div className="stage-home-events-empty" role="alert">Не удалось загрузить афишу. <button onClick={()=>setRevision(x=>x+1)}>Повторить</button></div>:!loaded?<p role="status" className="stage-home-events-empty">Загружаем события…</p>:visible.length?<div className="stage-home-events-grid">{visible.slice(0,6).map((item,index)=><StageEventCard key={item.id} item={item} modules={modules} index={index} onOpen={()=>setSelected(item.id)}/>)}</div>:<div className="stage-home-events-empty"><Ticket size={22} aria-hidden/><p>На выбранный период событий пока нет.</p></div>}
    <button className="stage-home-events-all" onClick={onEvents}><span>Вся спортивная афиша</span><ChevronRight size={17} aria-hidden/></button>
   </>)}
  </div>
 </section>;
}
function present(p:Post,thread:Thread|null):FeedPost{return {...p,authorAvatar:'',authorPlan:p.authorPlan==='premium'?'premium':undefined,comments:(thread?.postId===p.id?[...thread.comments].reverse():p.comments).map(c=>({...c,authorAvatar:''}))};}
export function StageFeed({modules,account,premium,onProfile,onPremium,onEvents,children}:{modules:RussianModules;account:RussianAccount;premium:boolean|null;onProfile:()=>void;onPremium:()=>void;onEvents:()=>void;children?:ReactNode}){
 const banner=usePresentation('banner.feed');
 const [posts,setPosts]=useState<Post[]>([]),[cursor,setCursor]=useState<string|null>(null),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[clock,setClock]=useState(Date.now()),[comment,setComment]=useState(''),[commentFor,setCommentFor]=useState(''),[verified,setVerified]=useState<boolean|null>(null),[sports,setSports]=useState<string[]>([]),[avatar,setAvatar]=useState(''),[compose,setCompose]=useState<false|'text'|'media'>(false),[gate,setGate]=useState(false);
 const [thread,setThread]=useState<Thread|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 async function load(s:AbortSignal,more=false){const r=await modules.social.feed(more?cursor:null,s);if(s.aborted)return;setPosts(old=>more?[...new Map([...old,...r.posts].map(p=>[p.id,p])).values()]:r.posts);setCursor(r.nextCursor);setLoaded(true);if(!more){setCommentFor('');setThread(null);setComment('');}}
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(msg(e));}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 useEffect(()=>{const c=new AbortController();let owned='';life.current=c;lock.current=false;void act(s=>load(s));const timer=setInterval(()=>setClock(Date.now()),15000);
  modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted){const raw=p as Record<string,unknown>;setVerified(raw.publicationEligible===true||(raw.publicationEligible===undefined&&raw.isVerified===true));setSports(Array.isArray(raw.sports)?raw.sports.filter((s):s is string=>typeof s==='string'):[]);}}).catch(()=>{});
  modules.images.profile(c.signal).then(p=>p.avatarAssetId?modules.images.read(p.avatarAssetId,c.signal):null).then(b=>{if(b&&!c.signal.aborted){owned=URL.createObjectURL(b);setAvatar(owned);}}).catch(()=>{});
  return()=>{c.abort();life.current=null;lock.current=false;clearInterval(timer);if(owned)URL.revokeObjectURL(owned);};
 },[modules]);
 async function readThread(id:string,s:AbortSignal,more=false){const r=await modules.social.feedComments(id,more&&thread?.postId===id?thread.nextCursor:null,s);if(s.aborted)return;setThread(old=>more&&old?.postId===id?{...r,comments:[...new Map([...old.comments,...r.comments].map(c=>[c.id,c])).values()]}:r);}
 function toggleThread(p:Post){if(busy||lock.current)return;setComment('');setThread(null);if(commentFor===p.id){setCommentFor('');return;}setCommentFor(p.id);if(p.summary)void act(s=>readThread(p.id,s));}
 const [checking,setChecking]=useState(false);
 const [accessError,setAccessError]=useState('');
 const [checkedPremium,setCheckedPremium]=useState<boolean|null>(null);
 const accessBusy=useRef(false),gateOpen=useRef(false),gateIntent=useRef<'text'|'media'|'story'>('text');
 const accessPremium=checkedPremium??premium;
 const canPublish=accessPremium===true&&verified===true;
 useEffect(()=>setCheckedPremium(null),[premium,modules]);
 async function checkAccess(){
  const c=life.current;
  if(!c||accessBusy.current)return;
  accessBusy.current=true;setChecking(true);setAccessError('');
  try{
   const [profile,plan]=await Promise.all([modules.social.profile(c.signal),modules.economy.premium(c.signal)]);
   if(c.signal.aborted)return;
   const raw=profile as Record<string,unknown>;
   const confirmed=raw.publicationEligible===true||(raw.publicationEligible===undefined&&raw.isVerified===true);
   setVerified(confirmed);setCheckedPremium(plan.active);
   if(gateOpen.current&&confirmed&&plan.active){gateOpen.current=false;setGate(false);if(gateIntent.current!=='story')setCompose(gateIntent.current);}
  }catch{if(!c.signal.aborted)setAccessError('Не удалось проверить доступ. Проверьте соединение и повторите попытку.');}
  finally{accessBusy.current=false;if(!c.signal.aborted)setChecking(false);}
 }
 function open(mode:'text'|'media'|'story'){
  if(canPublish){if(mode!=='story')setCompose(mode);return;}
  gateOpen.current=true;gateIntent.current=mode;setGate(true);setAccessError('');
  void checkAccess();
 }
 const replace=(p:Post)=>setPosts(old=>old.map(x=>x.id===p.id?p:x));
 async function publish(d:FeedComposition,s:AbortSignal){
  if(!(canPublish||checkedPremium===true&&verified===true)||s.aborted)throw Error('Проверьте доступ к публикациям.');
  const payload={content:d.text,sportTag:d.sport==='Общее'?'':d.sport,confirmed:true};
  const p=d.mediaUrl?d.mediaType==='video'?await modules.social.createVideoPost({...payload,mediaAssetId:d.mediaUrl},s):await modules.social.createImagePost({...payload,mediaAssetId:d.mediaUrl},s):await modules.social.createPost(payload.content,payload.sportTag,true,s);
  if(!s.aborted){setPosts(old=>[p,...old.filter(x=>x.id!==p.id)]);setLoaded(true);setNotice('Публикация добавлена.');}
 }
 async function share(p:FeedPost){try{const text=p.content?'SportBuddy78 · '+p.authorName+'\n'+p.content:'SportBuddy78 · спортивная публикация '+p.authorName;if(navigator.share){await navigator.share({text});}else if(navigator.clipboard){await navigator.clipboard.writeText(text);setNotice('Текст записи скопирован.');}else setError('Поделиться на этом устройстве пока нельзя.');}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError('Не удалось поделиться записью.');}}
 const visible=posts.filter(p=>Date.parse(p.expiresAt)>clock);
 return <><StageStories modules={modules} uid={account.uid} avatar={avatar} canPublish={canPublish} onLocked={()=>open('story')}/>{children}<section className="sb-elite-feed space-y-3"><EliteFeedIntro banner={{...banner,image:imageFor(banner,'/elite/training-card.webp')}} userName={account.name} avatar={avatar} canPublish={canPublish} onCompose={()=>open('text')} onRecord={()=>open('media')}/><p className="sb-feed-status">{FEED_RETENTION_NOTICE}</p><FeedEvents key={account.city} modules={modules} city={cityFromRecord({locationName:account.city})} onEvents={onEvents}/><StageFeedPartners modules={modules}/><div className="sb-feed-stream-heading"><h2 className="sb-elite-heading">ПУБЛИКАЦИИ</h2><button disabled={busy||!!compose} onClick={()=>void act(s=>load(s))}>Обновить</button></div>
 {error&&<p role="alert">{error} При неопределённом результате обновите ленту перед повтором.</p>}{notice&&<p role="status">{notice}</p>}{busy&&!loaded&&<p role="status" className="sb-feed-status">Загружаем ленту…</p>}{loaded&&!error&&!visible.length&&!cursor&&<EliteFeedEmpty/>}
 {visible.map(p=><PostCard key={p.id} post={present(p,thread)} reactionCount={p.likesCount} commentsPending={commentFor===p.id&&p.summary&&thread?.postId!==p.id&&busy} onMoreComments={commentFor===p.id&&p.summary&&(thread?.postId!==p.id||thread.nextCursor)?()=>void act(s=>readThread(p.id,s,thread?.postId===p.id)):undefined} moreCommentsLabel={thread?.postId===p.id?'Ранее':'Загрузить комментарии'} currentUserId={account.uid} currentUserAvatar={avatar} localOnly busy={busy||!!compose} privateMedia={p.mediaAssetId?<Asset modules={modules} id={p.mediaAssetId} video={p.mediaType==='video'} expiresAt={p.expiresAt}/>:undefined} isCommentsOpen={commentFor===p.id} commentDraft={commentFor===p.id?comment:''} commentMaxLength={500} onToggleLike={()=>void act(async s=>{const r=await modules.social.toggleLike(p.id,s);if(!s.aborted)replace(r.post);})} onToggleComments={()=>toggleThread(p)} onShare={x=>void share(x)} onCommentDraftChange={setComment} onSendComment={()=>{if(!comment.trim()||!window.confirm('Опубликовать комментарий до истечения срока поста?'))return;void act(async s=>{const r=await modules.social.comment(p.id,comment,true,s);if(!s.aborted){replace(r.post);setComment('');if(r.post.summary){setThread(old=>old?.postId===p.id?{...old,comments:[r.comment,...old.comments.filter(c=>c.id!==r.comment.id)]}:old);if(thread?.postId!==p.id){try{await readThread(p.id,s);}catch{if(!s.aborted)setNotice('Комментарий опубликован. Откройте обсуждение повторно для обновления.');}}}}});}} onRemove={p.authorId===account.uid?()=>{if(window.confirm('Удалить публикацию?'))void act(async s=>{await modules.social.removePost(p.id,s);if(!s.aborted)setPosts(old=>old.filter(x=>x.id!==p.id));});}:undefined}/>)}
 {cursor&&<button disabled={busy} onClick={()=>void act(s=>load(s,true))}>Ещё публикации</button>}
 {gate&&<Modal portal variant="elite" isOpen onClose={()=>{gateOpen.current=false;setGate(false);}} title="Публикации SportBuddy78">
   <div className="stage-feed-access">
    {checking?<p role="status">Проверяем доступ к публикациям…</p>:accessError?<p role="alert">{accessError}</p>:<>
     {accessPremium===false&&<><p>Чтобы публиковать записи, подключите Premium.</p><button className="sb-elite-action" onClick={()=>{gateOpen.current=false;setGate(false);onPremium();}}>Premium</button></>}
     {verified===false&&<><p>Добавьте аватар, хотя бы одно фото в портфолио, вид спорта и несколько слов о себе (не менее 10 символов). После заполнения профиля доступ открывается автоматически.</p><button className="sb-profile-outline" onClick={()=>{gateOpen.current=false;setGate(false);onProfile();}}>Мой профиль</button></>}
    </>}
    {!checking&&<button type="button" onClick={()=>void checkAccess()}>Проверить доступ</button>}
   </div>
 </Modal>}
 {compose&&<FeedComposerView name={account.name} avatar={avatar} sports={sports} stage intro={<StageGuide id="feed"/>} initialMedia={compose==='media'} onClose={()=>setCompose(false)} upload={async(f,type,s)=>type==='video'?(await modules.images.uploadVideo(f,s)).id:(await modules.images.upload(f,'feed-image',s)).id} onPublish={publish}/>}
 </section></>;
}
