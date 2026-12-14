import {useEffect,useRef,useState} from 'react';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {StageCity} from './StageCity';
import type {SportVenue} from '../lib/venues';
import {StageActivity} from './StageActivity';
import {StageCommunity} from './StageCommunity';
import {FEED_RETENTION_NOTICE} from '../services/russianSocial';
type Post=Awaited<ReturnType<RussianModules['social']['feed']>>['posts'][number];
type Profile=Awaited<ReturnType<RussianModules['social']['profile']>>;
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
function StageProfile({modules}:{modules:RussianModules}){
 const [profile,setProfile]=useState<Profile|null>(null),[bio,setBio]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[rev,setRev]=useState(0),[photo,setPhoto]=useState<Awaited<ReturnType<RussianModules['images']['profile']>>|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[modules]);
 useEffect(()=>{let live=true;const c=new AbortController();setProfile(null);setPhoto(null);setError('');Promise.all([modules.social.profile(c.signal),modules.images.profile(c.signal)]).then(([p,ph])=>{if(live){setProfile(p);setBio(typeof p.bio==='string'?p.bio:'');setPhoto(ph);}}).catch(e=>{if(live)setError(msg(e));});return()=>{live=false;c.abort();};},[modules,rev]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn(c.signal);if(!c.signal.aborted)setRev(x=>x+1);}catch(e){if(!c.signal.aborted)setError(msg(e));}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 return <section className="panel"><h2>Профиль</h2>{error&&<p role="alert">{error}</p>}{profile&&<><h3>{profile.name}</h3><p>{profile.cityId==='spb'?'Санкт-Петербург':'Хабаровск'}</p><label>О себе<textarea maxLength={1000} value={bio} disabled={busy} onChange={e=>setBio(e.target.value)}/></label><button disabled={busy} onClick={()=>void act(async s=>{await modules.social.updateProfile({bio},s);})}>Сохранить</button></>}
 {photo&&<><h3>Аватар</h3>{photo.avatarAssetId&&<Asset key={photo.avatarAssetId} modules={modules} id={photo.avatarAssetId} video={false}/>}<label>Выбрать новое фото<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const p=photo;void act(async s=>{const a=await modules.images.upload(file,'avatar',s);await modules.images.setProfile({...p,avatarAssetId:a.id},s);});}}/></label><p className="muted">Фото не становится общедоступным без отдельного согласия.</p></>}
 <button disabled={busy} onClick={()=>setRev(x=>x+1)}>Обновить</button></section>;
}
function StageFeed({modules,account}:{modules:RussianModules;account:RussianAccount}){
 const [posts,setPosts]=useState<Post[]>([]),[cursor,setCursor]=useState<string|null>(null),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[content,setContent]=useState(''),[file,setFile]=useState<File|null>(null),[confirmed,setConfirmed]=useState(false),[clock,setClock]=useState(Date.now()),[comment,setComment]=useState(''),[commentFor,setCommentFor]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;const timer=setInterval(()=>setClock(Date.now()),15000);return()=>{c.abort();life.current=null;clearInterval(timer);};},[modules]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(msg(e));}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 async function load(s:AbortSignal,more=false){const r=await modules.social.feed(more?cursor:null,s);if(s.aborted)return;setPosts(old=>more?[...new Map([...old,...r.posts].map(p=>[p.id,p])).values()]:r.posts);setCursor(r.nextCursor);setLoaded(true);}
 useEffect(()=>{const c=new AbortController();setBusy(true);lock.current=true;modules.social.feed(null,c.signal).then(r=>{if(!c.signal.aborted){setPosts(r.posts);setCursor(r.nextCursor);setLoaded(true);}}).catch(e=>{if(!c.signal.aborted)setError(msg(e));}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});return()=>{c.abort();lock.current=false;};},[modules]);
 function publish(){if(!confirmed||(!file&&!content.trim()))return;const draft={content,sportTag:'',confirmed:true},selected=file;void act(async s=>{if(selected){const video=selected.type==='video/mp4',asset=video?await modules.images.uploadVideo(selected,s):await modules.images.upload(selected,'feed-image',s);if(video)await modules.social.createVideoPost({...draft,mediaAssetId:asset.id},s);else await modules.social.createImagePost({...draft,mediaAssetId:asset.id},s);}else await modules.social.createPost(content,'',true,s);if(s.aborted)return;setContent('');setFile(null);setConfirmed(false);await load(s);});}
 const replace=(p:Post)=>setPosts(old=>old.map(x=>x.id===p.id?p:x));
 return <section className="panel"><h2>Лента</h2><p className="notice">{FEED_RETENTION_NOTICE}</p>{error&&<p role="alert">{error} После неопределённого результата обновите ленту перед повтором.</p>}
 <fieldset disabled={busy}><label>Новая публикация<textarea value={content} maxLength={2000} onChange={e=>setContent(e.target.value)}/></label><label>Фото или MP4<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={e=>{setFile(e.target.files?.[0]??null);e.target.value='';}}/></label>{file&&<p>{file.name} <button onClick={()=>setFile(null)}>Убрать</button></p>}<label className="check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Подтверждаю публикацию данных и срок хранения 30 дней.</label><button disabled={!confirmed||(!file&&!content.trim())} onClick={publish}>{busy?'Обработка…':'Опубликовать'}</button></fieldset>
 <button disabled={busy} onClick={()=>void act(s=>load(s))}>Обновить</button>
 {loaded&&!posts.filter(p=>Date.parse(p.expiresAt)>clock).length&&<p className="muted">Нет доступных публикаций на этой странице.</p>}
 {posts.filter(p=>Date.parse(p.expiresAt)>clock).map(p=><article className="post" key={p.id}><div className="post-head"><b>{p.authorName}</b><small>{new Date(p.createdAt).toLocaleString('ru-RU')}</small></div><p className="muted">До {new Date(p.expiresAt).toLocaleDateString('ru-RU')}</p><p className="bodytext">{p.content}</p>{p.mediaAssetId&&<Asset modules={modules} id={p.mediaAssetId} video={p.mediaType==='video'} expiresAt={p.expiresAt}/>}<div className="actions"><button disabled={busy} onClick={()=>void act(async s=>{const r=await modules.social.toggleLike(p.id,s);if(!s.aborted)replace(r.post);})}>{p.likes.includes(account.uid)?'Убрать лайк':'Лайк'} · {p.likes.length}</button><button disabled={busy} onClick={()=>{setCommentFor(p.id);setComment('');}}>Комментарии · {p.commentsCount}</button>{p.authorId===account.uid&&<button disabled={busy} onClick={()=>{if(window.confirm('Удалить публикацию?'))void act(async s=>{await modules.social.removePost(p.id,s);if(!s.aborted)setPosts(old=>old.filter(x=>x.id!==p.id));});}}>Удалить</button>}</div>{commentFor===p.id&&<div>{p.comments.map(c=><p className="bodytext" key={c.id}><b>{c.authorName}: </b>{c.content}</p>)}<textarea aria-label="Комментарий" value={comment} maxLength={500} disabled={busy} onChange={e=>setComment(e.target.value)}/><button disabled={busy||!comment.trim()} onClick={()=>{if(window.confirm('Опубликовать комментарий до истечения срока поста?'))void act(async s=>{const r=await modules.social.comment(p.id,comment,true,s);if(!s.aborted){replace(r.post);setComment('');}});}}>Отправить</button></div>}</article>)}
 {cursor&&<button disabled={busy} onClick={()=>void act(s=>load(s,true))}>Ещё публикации</button>}</section>;
}
export function StageWorkspace({account,modules}:{account:RussianAccount;modules:RussianModules}){
 const [section,setSection]=useState<'feed'|'profile'|'people'|'activity'|'city'>('feed');
 const [venue,setVenue]=useState<SportVenue|null>(null);
 return <><nav className="tabs"><button aria-pressed={section==='feed'} onClick={()=>setSection('feed')}>Лента</button><button aria-pressed={section==='people'} onClick={()=>setSection('people')}>Люди</button><button aria-pressed={section==='activity'} onClick={()=>setSection('activity')}>Активность</button><button aria-pressed={section==='city'} onClick={()=>setSection('city')}>Город</button><button aria-pressed={section==='profile'} onClick={()=>setSection('profile')}>Профиль</button></nav>{section==='feed'?<StageFeed account={account} modules={modules}/>:section==='profile'?<StageProfile modules={modules}/>:section==='people'?<StageCommunity account={account} modules={modules}/>:section==='activity'?<StageActivity account={account} modules={modules} initialVenue={venue} onVenueConsumed={()=>setVenue(null)}/>:<StageCity modules={modules} onCreateTraining={v=>{setVenue(v);setSection('activity');}}/>}</>;
}
