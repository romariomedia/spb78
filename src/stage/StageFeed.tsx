import {useEffect,useRef,useState} from 'react';
import {EliteFeedIntro,EliteFeedEmpty} from '../components/EliteFeedIntro';
import {PostCard} from '../components/PostCard';
import {FeedComposerView,type FeedComposition} from '../components/FeedComposerView';
import {Modal} from '../components/Modal';
import type {FeedPost} from '../lib/types';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {FEED_RETENTION_NOTICE} from '../services/russianSocial';
type Post=Awaited<ReturnType<RussianModules['social']['feed']>>['posts'][number];
const msg=(e:unknown)=>e instanceof Error?e.message:'Не удалось выполнить запрос.';
function Asset({modules,id,video,expiresAt}:{modules:RussianModules;id:string;video:boolean;expiresAt?:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[requested,setRequested]=useState(false);
 useEffect(()=>{
  if(!requested)return;let live=true,owned='';const c=new AbortController();setLoading(true);setError('');setUrl('');
  const expire=expiresAt?Date.parse(expiresAt)-Date.now():Infinity;
  if(expire<=0){setLoading(false);setError('Срок хранения истёк.');return;}
  const timeout=Number.isFinite(expire)?setTimeout(()=>{live=false;c.abort();if(owned)URL.revokeObjectURL(owned);setUrl('');setLoading(false);setError('Срок хранения истёк.');},Math.min(expire,2147483647)):undefined;
  (video?modules.images.readVideo(id,c.signal):modules.images.read(id,c.signal)).then(blob=>{if(live){owned=URL.createObjectURL(blob);setUrl(owned);}}).catch(e=>{if(live)setError(msg(e));}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;c.abort();clearTimeout(timeout);if(owned)URL.revokeObjectURL(owned);};
 },[modules,id,video,requested,expiresAt]);
 return <div>{url?(video?<video controls playsInline preload="none" src={url}/>:<img className="post-image" src={url} alt="Фото публикации"/>):<button disabled={loading} onClick={()=>setRequested(true)}>{loading?'Загрузка…':video?'Загрузить видео':'Показать фото'}</button>}{error&&<p role="alert">{error}</p>}</div>;
}

function present(p:Post):FeedPost{return {...p,authorAvatar:'',authorPlan:p.authorPlan==='premium'?'premium':undefined,comments:p.comments.map(c=>({...c,authorAvatar:''}))};}
export function StageFeed({modules,account,premium,onProfile,onPremium,onEvents}:{modules:RussianModules;account:RussianAccount;premium:boolean;onProfile:()=>void;onPremium:()=>void;onEvents:()=>void}){
 const [posts,setPosts]=useState<Post[]>([]),[cursor,setCursor]=useState<string|null>(null),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[clock,setClock]=useState(Date.now()),[comment,setComment]=useState(''),[commentFor,setCommentFor]=useState(''),[verified,setVerified]=useState<boolean|null>(null),[sports,setSports]=useState<string[]>([]),[avatar,setAvatar]=useState(''),[compose,setCompose]=useState<false|'text'|'media'>(false),[gate,setGate]=useState(false);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 async function load(s:AbortSignal,more=false){const r=await modules.social.feed(more?cursor:null,s);if(s.aborted)return;setPosts(old=>more?[...new Map([...old,...r.posts].map(p=>[p.id,p])).values()]:r.posts);setCursor(r.nextCursor);setLoaded(true);}
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(msg(e));}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 useEffect(()=>{const c=new AbortController();let owned='';life.current=c;lock.current=false;void act(s=>load(s));const timer=setInterval(()=>setClock(Date.now()),15000);
  modules.social.profile(c.signal).then(p=>{if(!c.signal.aborted){const raw=p as Record<string,unknown>;setVerified(raw.isVerified===true);setSports(Array.isArray(raw.sports)?raw.sports.filter((s):s is string=>typeof s==='string'):[]);}}).catch(()=>{});
  modules.images.profile(c.signal).then(p=>p.avatarAssetId?modules.images.read(p.avatarAssetId,c.signal):null).then(b=>{if(b&&!c.signal.aborted){owned=URL.createObjectURL(b);setAvatar(owned);}}).catch(()=>{});
  return()=>{c.abort();life.current=null;lock.current=false;clearInterval(timer);if(owned)URL.revokeObjectURL(owned);};
 },[modules]);
 const canPublish=premium&&verified===true;
 function open(mode:'text'|'media'){if(busy)return;if(canPublish)setCompose(mode);else setGate(true);}
 const replace=(p:Post)=>setPosts(old=>old.map(x=>x.id===p.id?p:x));
 async function publish(d:FeedComposition,s:AbortSignal){
  if(!canPublish||s.aborted)throw Error('Проверьте доступ к публикациям.');
  const payload={content:d.text,sportTag:d.sport==='Общее'?'':d.sport,confirmed:true};
  const p=d.mediaUrl?d.mediaType==='video'?await modules.social.createVideoPost({...payload,mediaAssetId:d.mediaUrl},s):await modules.social.createImagePost({...payload,mediaAssetId:d.mediaUrl},s):await modules.social.createPost(payload.content,payload.sportTag,true,s);
  if(!s.aborted){setPosts(old=>[p,...old.filter(x=>x.id!==p.id)]);setLoaded(true);setNotice('Публикация добавлена.');}
 }
 async function share(p:FeedPost){try{const text=p.content?'SportBuddy78 · '+p.authorName+'\n'+p.content:'SportBuddy78 · спортивная публикация '+p.authorName;if(navigator.share){await navigator.share({text});}else if(navigator.clipboard){await navigator.clipboard.writeText(text);setNotice('Текст записи скопирован.');}else setError('Поделиться на этом устройстве пока нельзя.');}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError('Не удалось поделиться записью.');}}
 const visible=posts.filter(p=>Date.parse(p.expiresAt)>clock);
 return <section className="sb-elite-feed space-y-3"><EliteFeedIntro userName={account.name} avatar={avatar} canPublish={canPublish} onCompose={()=>open('text')} onRecord={()=>open('media')}/><p className="sb-feed-status">{FEED_RETENTION_NOTICE}</p><button className="sb-profile-outline w-full" onClick={onEvents}>Спортивная афиша города</button><div className="sb-feed-stream-heading"><h2 className="sb-elite-heading">ПУБЛИКАЦИИ</h2><button disabled={busy||!!compose} onClick={()=>void act(s=>load(s))}>Обновить</button></div>
 {error&&<p role="alert">{error} При неопределённом результате обновите ленту перед повтором.</p>}{notice&&<p role="status">{notice}</p>}{busy&&!loaded&&<p role="status" className="sb-feed-status">Загружаем ленту…</p>}{loaded&&!visible.length&&!cursor&&<EliteFeedEmpty/>}
 {visible.map(p=><PostCard key={p.id} post={present(p)} currentUserId={account.uid} currentUserAvatar={avatar} localOnly busy={busy||!!compose} privateMedia={p.mediaAssetId?<Asset modules={modules} id={p.mediaAssetId} video={p.mediaType==='video'} expiresAt={p.expiresAt}/>:undefined} isCommentsOpen={commentFor===p.id} commentDraft={commentFor===p.id?comment:''} commentMaxLength={500} onToggleLike={()=>void act(async s=>{const r=await modules.social.toggleLike(p.id,s);if(!s.aborted)replace(r.post);})} onToggleComments={()=>{setCommentFor(old=>old===p.id?'':p.id);setComment('');}} onShare={x=>void share(x)} onCommentDraftChange={setComment} onSendComment={()=>{if(!comment.trim()||!window.confirm('Опубликовать комментарий до истечения срока поста?'))return;void act(async s=>{const r=await modules.social.comment(p.id,comment,true,s);if(!s.aborted){replace(r.post);setComment('');}});}} onRemove={p.authorId===account.uid?()=>{if(window.confirm('Удалить публикацию?'))void act(async s=>{await modules.social.removePost(p.id,s);if(!s.aborted)setPosts(old=>old.filter(x=>x.id!==p.id));});}:undefined}/>)}
 {cursor&&<button disabled={busy} onClick={()=>void act(s=>load(s,true))}>Ещё публикации</button>}
 {gate&&<Modal variant="elite" isOpen onClose={()=>setGate(false)} title="Публикации SportBuddy78"><p>Для публикаций необходимы активный Premium и верифицированный профиль. Просмотр, реакции и комментарии доступны по действующим правилам.</p>{!premium&&<button onClick={()=>{setGate(false);onPremium();}}>Premium</button>}{verified!==true&&<button onClick={()=>{setGate(false);onProfile();}}>Мой профиль</button>}</Modal>}
 {compose&&<FeedComposerView name={account.name} avatar={avatar} sports={sports} stage initialMedia={compose==='media'} onClose={()=>setCompose(false)} upload={async(f,type,s)=>type==='video'?(await modules.images.uploadVideo(f,s)).id:(await modules.images.upload(f,'feed-image',s)).id} onPublish={publish}/>}
 </section>;
}
