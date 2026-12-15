import { useEffect, useRef, useState } from 'react';
import { RotateCw, Undo2, Check } from 'lucide-react';
import { defaultEdits, loadPhoto, renderPhoto, exportPhoto, createFilterPreviewSource, renderFilterPreview, photoPresets, type PhotoFilter, type PhotoEdits } from '../services/photoEditor';
import { MediaDialog } from './MediaDialog';
export function PhotoEditor({file,onSave,onClose,story=false}:{file:File;onSave:(file:File)=>void;onClose:()=>void;story?:boolean}) {
 const [edits,setEdits]=useState<PhotoEdits>({...defaultEdits,aspect:story?'story':'original'});
 const [img,setImg]=useState<HTMLImageElement|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[thumbnails,setThumbnails]=useState<Partial<Record<PhotoFilter,string>>>({});
 const preview=useRef<HTMLDivElement>(null);
 useEffect(()=>{let active=true;loadPhoto(file).then(value=>{if(active)setImg(value);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[file]);
 useEffect(()=>{if(!img)return;const frame=requestAnimationFrame(()=>{try{const canvas=renderPhoto(img,edits,640);canvas.setAttribute('aria-label','Предпросмотр фотографии');preview.current?.replaceChildren(canvas);}catch(e){setError(e instanceof Error?e.message:'Ошибка редактора');}});return()=>cancelAnimationFrame(frame);},[img,edits]);
 useEffect(()=>{setThumbnails({});if(!img)return;let source:HTMLCanvasElement|undefined;let frame=0,stopped=false,index=0;const urls:string[]=[];const ids=Object.keys(photoPresets) as PhotoFilter[];
  try{source=createFilterPreviewSource(img);}catch{return;}
  const next=async()=>{if(stopped||!source)return;const id=ids[index++];if(!id)return;try{const blob=await renderFilterPreview(source,id);if(stopped)return;const url=URL.createObjectURL(blob);urls.push(url);setThumbnails(old=>({...old,[id]:url}));}catch{/* Text option remains available. */}if(!stopped&&index<ids.length)frame=requestAnimationFrame(()=>void next());};
  frame=requestAnimationFrame(()=>void next());return()=>{stopped=true;cancelAnimationFrame(frame);urls.forEach(url=>URL.revokeObjectURL(url));if(source)source.width=source.height=1;};
 },[img]);
 const update=<K extends keyof PhotoEdits>(key:K,value:PhotoEdits[K])=>setEdits(old=>({...old,[key]:value}));
 async function save(){if(!img||busy)return;setBusy(true);setError('');try{const result=await exportPhoto(img,edits);onSave(result);}catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить');}finally{setBusy(false);}}
 return <MediaDialog title="Твой кадр. Твой момент." onClose={onClose} busy={busy}>
  <div className="sb-editor-content">
   <div className="sb-photo-preview" ref={preview}>{!img&&<p>Загружаем фотографию…</p>}</div>
   <div className="sb-editor-controls">
    <div className="sb-editor-row"><strong>Кадрирование</strong><button onClick={()=>update('turn',edits.turn+1)}><RotateCw size={16}/> Повернуть</button></div>
    <div className="sb-photo-options" aria-label="Формат кадра">{(['original','square','portrait','story','landscape'] as const).map((id,i)=><button key={id} aria-pressed={edits.aspect===id} onClick={()=>update('aspect',id)}>{['Оригинал','1:1','4:5','9:16','16:9'][i]}</button>)}</div>
    <div className="sb-photo-options" aria-label="Фильтры" style={{display:'flex',flexWrap:'nowrap',overflowX:'auto'}}>{(Object.keys(photoPresets) as PhotoFilter[]).map(id=><button key={id} className="flex shrink-0 flex-col items-center gap-1" style={{flexShrink:0,minWidth:84}} aria-pressed={edits.filter===id} onClick={()=>update('filter',id)}>{thumbnails[id]?<img src={thumbnails[id]} alt="" width={72} height={72} className="rounded-lg object-cover"/>:<span className="h-[72px] w-[72px] rounded-lg bg-slate-800" aria-hidden="true"/>}<span>{photoPresets[id].label}</span></button>)}</div>
    {edits.filter!=='original'&&<label className="sb-photo-slider"><span>Интенсивность фильтра · {edits.intensity??100}%</span><input type="range" min={0} max={100} step={1} value={edits.intensity??100} onChange={e=>update('intensity',Number(e.target.value))}/></label>}
    {([{key:'zoom',title:'Масштаб',min:1,max:3,step:.05},{key:'x',title:'Сдвиг по горизонтали',min:0,max:100,step:1},{key:'y',title:'Сдвиг по вертикали',min:0,max:100,step:1},{key:'brightness',title:'Яркость',min:60,max:140,step:1},{key:'contrast',title:'Контраст',min:60,max:140,step:1}] as const).map(c=><label key={c.key} className="sb-photo-slider"><span>{c.title}</span><input type="range" min={c.min} max={c.max} step={c.step} value={edits[c.key]} onChange={e=>update(c.key,Number(e.target.value))}/></label>)}
    <button className="sb-photo-reset" onClick={()=>setEdits({...defaultEdits,aspect:story?'story':'original'})}><Undo2 size={14}/> Сбросить изменения</button>
    <p className="sb-media-hint">Оригинал останется в галерее. Сохраним обработанную копию.</p>
   </div>
  </div>
  {error&&<p role="alert" className="sb-media-error">{error}</p>}
  <footer><button disabled={!img||busy} className="sb-media-primary" onClick={()=>void save()}><Check size={18}/>{busy?'Сохраняем…':'Готово — к публикации'}</button></footer>
 </MediaDialog>;
}
