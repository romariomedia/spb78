import {useEffect,useRef,useState} from 'react';
import {Image,Upload,X} from 'lucide-react';
import {RussianAdminError,type RussianAdminClient,type CampaignImage} from '../services/russianAdmin';
export function AdminCampaignImages({source,campaignId,onExpired,onClose}:{source:RussianAdminClient;campaignId:string;onExpired:()=>void;onClose:()=>void}){
 const [items,setItems]=useState<CampaignImage[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState<string|null>(null),[url,setUrl]=useState(''),[rev,setRev]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');source.campaignImages(campaignId,c.signal).then(r=>{if(!c.signal.aborted)setItems(r);}).catch(e=>{if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось загрузить медиатеку кампании.');}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,campaignId,rev,onExpired]);
 useEffect(()=>{setUrl('');if(!selected)return;const c=new AbortController();let objectUrl='';source.campaignImagePreview(campaignId,selected,c.signal).then(blob=>{if(!c.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(e=>{if(!c.signal.aborted){setSelected(null);if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось открыть изображение.');}});return()=>{c.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[source,campaignId,selected,onExpired]);
 async function selectCover(assetId:string){
  const c=life.current;if(!c||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{const item=await source.selectCampaignCover(campaignId,assetId,c.signal);if(!c.signal.aborted)setItems(old=>old.map(x=>({...x,isCover:x.id===item.id})));}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось подтвердить выбор обложки. Обновите список.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 async function upload(file:File){
  const c=life.current;if(!c||lock.current||items.length>=8)return;
  lock.current=true;setBusy(true);setError('');
  try{const item=await source.uploadCampaignImage(campaignId,file,c.signal);if(!c.signal.aborted)setItems(old=>[item,...old.filter(x=>x.id!==item.id)].slice(0,8));}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError(e instanceof RussianAdminError&&e.code==='ADMIN_PARTNER_CAMPAIGN_ENDED'?'Кампания завершена. Загрузка недоступна.':'Не удалось загрузить изображение. Обновите список перед повтором.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="rounded-2xl border border-slate-700 p-3 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-bold">Медиа кампании · {items.length}/8</h3><button className="sb-profile-outline" aria-label="Закрыть" disabled={busy} onClick={onClose}><X size={18}/></button></div><p className="text-xs break-all">{campaignId}</p><p className="text-xs text-slate-400">Загрузка в отдельное хранилище. Назначьте обложку для показа в ленте. Статус и сроки кампании при этом не меняются.</p>
 {error&&<p role="alert">{error}</p>}{loading&&<p role="status">Загрузка…</p>}{busy&&<p role="status">Оптимизируем изображение…</p>}
 {items.map((x,i)=><div key={x.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2"><Image size={20}/><div className="flex-1"><strong>Изображение {i+1}{x.isCover?' · Обложка':''}</strong><p className="text-xs">{x.width} × {x.height} · {(x.bytes/1024).toFixed(1)} КБ</p></div><div className="flex flex-col gap-1"><button className="sb-profile-outline" disabled={busy} onClick={()=>setSelected(x.id)}>Открыть</button>{!x.isCover&&<button className="sb-profile-outline" disabled={busy} onClick={()=>void selectCover(x.id)}>На обложку</button>}</div></div>)}
 {selected&&<div className="space-y-2"><button className="sb-profile-outline" onClick={()=>setSelected(null)}>Закрыть превью</button>{url?<img src={url} alt="Рекламное изображение" className="w-full max-h-80 object-contain rounded-xl"/>:<p role="status">Загрузка изображения…</p>}</div>}
 {!loading&&items.length<8&&<label className="sb-profile-outline inline-flex items-center gap-2"><Upload size={18}/>Добавить фото<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);}}/></label>}
 <button className="sb-profile-outline" disabled={busy||loading} onClick={()=>setRev(n=>n+1)}>Обновить</button></section>;
}
