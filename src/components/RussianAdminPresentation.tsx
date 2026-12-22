import {cityPresentationImage,cityPresentationLabel} from '../services/cityPresentation';
import {useEffect,useState} from 'react';
import {type RussianAdminClient,RussianAdminError} from '../services/russianAdmin';
import {defaultItem,defaults,type Item} from '../services/presentation';

const photos:Record<string,string>={
 'banner.home':'/elite/home-hero.webp','banner.feed':'/elite/training-card.webp',
 'tour.activity':'/welcome/run.webp','tour.training':'/welcome/team.webp','tour.run':'/welcome/bike.webp',
 'tour.people':'/elite/entry-auth-team.webp','tour.city':'/elite/city-places.webp','tour.box':'/welcome/box.webp'
};
type Props={source:RussianAdminClient;onExpired:()=>void;onGuardChange:(blocked:boolean)=>void};
export function RussianAdminPresentation({source,onExpired,onGuardChange}:Props){
 const [items,setItems]=useState<Record<string,Item>>({}),[draft,setDraft]=useState(()=>defaultItem('banner.home'));
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[reload,setReload]=useState(0);
 const {slot,photoId}=draft,cityLabel=cityPresentationLabel(slot),tour=slot.startsWith('tour.'),banner=slot.startsWith('banner.');
 const current=items[slot]??defaultItem(slot),dirty=!!file||JSON.stringify(current)!==JSON.stringify(draft);
 const lines=slot.startsWith('banner.home')?3:2;
 const photo=cityLabel?cityPresentationImage(slot.slice(0,-3),slot.endsWith('Spb')?'spb':'khb'):photos[slot];
 const valid=draft.title.trim()&&draft.body.trim()&&(!tour||draft.tag.trim())&&
  (!banner||(draft.title.split('\n').length<=lines&&draft.title.split('\n').every(x=>x.trim()&&x.length<=16)));
 useEffect(()=>{onGuardChange(busy||dirty);return()=>onGuardChange(false);},[busy,dirty,onGuardChange]);
 useEffect(()=>{
  const c=new AbortController();
  source.presentation(c.signal).then(data=>{
   if(c.signal.aborted)return;
   setItems(data);setDraft(old=>data[old.slot]??defaultItem(old.slot));setReady(true);
  }).catch(()=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError('Не удалось загрузить оформление.');}});
  return()=>c.abort();
 },[source,reload]);
 useEffect(()=>{
  const c=new AbortController();let local='';
  function preview(blob:Blob){if(!c.signal.aborted){local=URL.createObjectURL(blob);setUrl(local);}}
  setUrl('');
  if(file)preview(file);
  else if(photoId)source.catalogPhotoPreview(photoId,c.signal).then(preview).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить изображение. Показана встроенная обложка.');});
  return()=>{c.abort();if(local)URL.revokeObjectURL(local);};
 },[source,file,photoId]);
 function edit(patch:Partial<Item>){setDraft({...draft,...patch});setMessage('');setError('');}
 function select(id:string){setDraft(items[id]??defaultItem(id));setFile(null);setMessage('');setError('');}
 async function publish(reset:boolean){
  if(busy||!ready||(!reset&&(!dirty||!valid)))return;
  if(!window.confirm(reset?'Вернуть встроенные текст и изображение: '+(cityLabel||'оба города')+'?':'Опубликовать изменения: '+(cityLabel||'оба города')+'?'))return;
  setBusy(true);setError('');setMessage('');
  try{
   const id=!reset&&file?(await source.uploadCatalogPhoto(file)).id:photoId;
   const saved=await source.savePresentation({...draft,photoId:id},reset);
   setItems({...items,[slot]:saved});setDraft(saved);setFile(null);
   setMessage(reset?'Встроенное оформление восстановлено.':'Изменения опубликованы.');
  }catch(e){
   if(!source.getSession())onExpired();
   else setError(e instanceof RussianAdminError&&e.status===409?'Материал уже изменён. Скопируйте свой текст и обновите данные.':e instanceof Error?e.message:'Ошибка публикации.');
  }finally{setBusy(false);}
 }
 return <section className="sb-presentation">
  <h2>Оформление приложения и сайта</h2>
  <p>Выберите общий материал или отдельный вариант для города. Городской вариант имеет приоритет; действия кнопок сохраняются.</p>
  <button type="button" disabled={busy} onClick={()=>{if(dirty&&!window.confirm('Отменить правки и загрузить свежую версию?'))return;select(slot);setReady(false);setReload(x=>x+1);}}>Обновить данные</button>
  {ready&&<fieldset disabled={busy}>
   <label>Материал<select value={slot} disabled={dirty} onChange={e=>select(e.target.value)}>
    {Object.entries({banner:'Баннеры',tour:'Обзор сервиса',guide:'Подсказки'}).map(([group,label])=><optgroup key={group} label={label}>
     {Object.entries(defaults).filter(([id])=>id.startsWith(group+'.')).map(([id,x])=><option key={id} value={id}>{id.startsWith('banner.home')?'Главная':id.startsWith('banner.feed')?'Лента':x.tag||x.title}{cityPresentationLabel(id)?' · '+cityPresentationLabel(id):' · оба города'}</option>)}
    </optgroup>)}
   </select></label>
   <div className="sb-presentation-grid"><div>
    {tour&&<label>Метка<input value={draft.tag} maxLength={32} onChange={e=>edit({tag:e.target.value})}/></label>}
    <label>Заголовок<textarea rows={banner?lines:2} maxLength={banner?56:72} value={draft.title} onChange={e=>edit({title:e.target.value})}/></label>
    {banner&&<small>Строк до {lines}, в каждой до 16 символов. Последняя выделяется цветом.</small>}
    <label>Описание<textarea rows={banner?3:6} maxLength={banner?100:480} value={draft.body} onChange={e=>edit({body:e.target.value})}/></label>
    {photo&&<><label>Обложка · JPEG, PNG или WebP до 10 МБ<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
     const f=e.target.files?.[0];e.target.value='';if(!f)return;
     if(!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>10485760){setError('Выберите изображение до 10 МБ.');return;}
     setFile(f);edit({});
    }}/></label>{(file||photoId)&&<button type="button" onClick={()=>{setFile(null);edit({photoId:null});}}>Встроенная обложка</button>}</>}
   </div><div><small>Предпросмотр · версия {draft.revision}</small>
    <article className={banner?'is-banner':''}>{photo&&<img src={url||photo} alt=""/>}
     <div>{tour&&<strong>{draft.tag}</strong>}<h3>{draft.title.split('\n').map((line,i,a)=><span key={i} style={{display:'block',color:banner&&i===a.length-1?'#c3fc38':'inherit'}}>{line}</span>)}</h3><p>{draft.body}</p></div>
    </article>
   </div></div>
   <button type="button" disabled={!dirty||!valid} onClick={()=>void publish(false)}>{busy?'Сохранение…':'Опубликовать изменения'}</button>
   <button type="button" disabled={!dirty} onClick={()=>select(slot)}>Отменить правки</button>
   <button type="button" disabled={!draft.revision} onClick={()=>void publish(true)}>Вернуть встроенное оформление</button>
  </fieldset>}
  {error&&<p role="alert" className="text-red-300">{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
