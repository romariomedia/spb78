import {exportCampaignVideoArchive} from '../services/campaignArchiveExport';
import {useEffect,useRef,useState} from 'react';
import {Video,Upload,X} from 'lucide-react';
import {RussianAdminError,type RussianAdminClient,type CampaignVideo,type CampaignVideoArchiveState} from '../services/russianAdmin';
export function AdminCampaignVideos({source,campaignId,expired,onExpired,onClose}:{source:RussianAdminClient;campaignId:string;expired:boolean;onExpired:()=>void;onClose:()=>void}){
 const [items,setItems]=useState<CampaignVideo[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<string|null>(null),[url,setUrl]=useState(''),[revision,setRevision]=useState(0),[available,setAvailable]=useState(false);
 const [archive,setArchive]=useState<CampaignVideoArchiveState|null>(null),[reference,setReference]=useState(''),[confirmed,setConfirmed]=useState(false),[downloadUrl,setDownloadUrl]=useState(''),[progress,setProgress]=useState('');
 useEffect(()=>()=>{if(downloadUrl)URL.revokeObjectURL(downloadUrl);},[downloadUrl]);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source,campaignId]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');setAvailable(false);Promise.all([source.campaignVideos(campaignId,c.signal),source.campaignVideoArchiveStatus(campaignId,c.signal)]).then(([r,ar])=>{if(!c.signal.aborted){setItems(r);setArchive(ar);setAvailable(true);}}).catch(e=>{if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Медиатека видео не подключена или недоступна.');}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,campaignId,revision,onExpired]);
 useEffect(()=>{setUrl('');if(!selected)return;const c=new AbortController();let objectUrl='';source.campaignVideoPreview(campaignId,selected,c.signal).then(blob=>{if(!c.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(e=>{if(!c.signal.aborted){setSelected(null);if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось открыть видео.');}});return()=>{c.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[source,campaignId,selected,onExpired]);
 async function exportArchive(){
  const c=life.current;if(!c||!archive?.eligible||lock.current)return;
  lock.current=true;setBusy(true);setError('');setDownloadUrl('');setProgress('Проверяем состав видеоархива…');setSelected(null);
  try{const blob=await exportCampaignVideoArchive(source,archive,c.signal,(done,total)=>{if(!c.signal.aborted)setProgress('Проверено '+done+' из '+total+' роликов');});if(!c.signal.aborted)setDownloadUrl(URL.createObjectURL(blob));}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось подготовить ZIP. Обновите кампанию и проверьте целостность роликов.');}}
  finally{lock.current=false;if(!c.signal.aborted){setBusy(false);setProgress('');}}
 }
 async function confirmArchive(){
  const c=life.current;if(!c||!archive?.eligible||archive.confirmation||!confirmed||reference.trim().length<5||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{const next=await source.confirmCampaignVideoArchive(archive,reference,c.signal);if(!c.signal.aborted){setArchive(next);setConfirmed(false);}}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось подтвердить архив. Обновите кампанию.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 async function selectVideo(assetId:string){
  const c=life.current;if(!c||lock.current||expired)return;
  lock.current=true;setBusy(true);setError('');
  try{const item=await source.selectCampaignVideo(campaignId,assetId,c.signal);if(!c.signal.aborted){setItems(old=>old.map(x=>({...x,isSelected:x.id===item.id})));setRevision(n=>n+1);}}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось назначить ролик. Обновите список.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 async function upload(file:File){
  const c=life.current;if(!c||lock.current||!available||expired||items.length>=2)return;
  if(file.type!=='video/mp4'||file.size<16||file.size>25*1024*1024){setError('Выберите MP4 до 25 МБ.');return;}
  lock.current=true;setBusy(true);setError('');setSelected(null);
  try{const item=await source.uploadCampaignVideo(campaignId,file,c.signal);if(!c.signal.aborted){setItems(old=>[item,...old.filter(x=>x.id!==item.id)].slice(0,2));setRevision(n=>n+1);}}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===401)onExpired();else setError('Не удалось загрузить видео. Проверьте длительность до 30 секунд и формат. Перед повтором обновите список.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="rounded-2xl border border-slate-700 p-3 space-y-3"><header className="flex items-center justify-between gap-2"><h3 className="font-bold">Видео кампании · {items.length}/2</h3><button className="sb-profile-outline" aria-label="Закрыть" disabled={busy} onClick={onClose}><X size={18}/></button></header><p className="text-xs break-all">{campaignId}</p><p className="text-xs text-slate-400">MP4 до 30 секунд. Выбранный ролик доступен в ленте только при включённом показе и в период кампании. После завершения кампании и семидневного резерва возможна очистка подтверждённого архива по правилам хранения.</p>
 {error&&<p role="alert">{error}</p>}{loading&&<p role="status">Загружаем медиатеку…</p>}{busy&&<p role="status">{progress||'Выполняем операцию…'}</p>}
 {available&&!loading&&!items.length&&<p className="text-xs">Видеороликов пока нет.</p>}
 {available&&items.map((x,i)=><div key={x.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-3"><Video size={24}/><div className="flex-1"><strong>Ролик {i+1}{x.isSelected?' · Для показа':''}</strong><p className="text-xs">{(x.bytes/1048576).toFixed(2)} МБ · MP4</p></div><div className="flex flex-col gap-1"><button className="sb-profile-outline" disabled={busy} onClick={()=>setSelected(x.id)}>Открыть</button>{!expired&&!x.isSelected&&<button className="sb-profile-outline" disabled={busy} onClick={()=>void selectVideo(x.id)}>Для показа</button>}</div></div>)}
 {selected&&<div className="space-y-2"><button className="sb-profile-outline" onClick={()=>setSelected(null)}>Закрыть плеер</button>{url?<video key={url} src={url} controls playsInline preload="metadata" className="w-full max-h-80 rounded-xl bg-black object-contain"/>:<p role="status">Загрузка видео…</p>}</div>}
 {available&&!loading&&!expired&&items.length<2&&<label className="sb-profile-outline inline-flex items-center gap-2"><Upload size={18}/>Добавить видео<input type="file" accept="video/mp4" className="sr-only" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);}}/></label>}
 {archive&&<div className="rounded-xl border border-slate-700 p-3 space-y-2"><h4 className="font-bold">Видеоархив кампании</h4>{archive.eligible&&<><button className="sb-profile-outline" disabled={busy||loading} onClick={()=>void exportArchive()}>Подготовить ZIP с видео</button>{downloadUrl&&<a className="sb-profile-outline inline-block" href={downloadUrl} download={'sb78-campaign-videos-'+campaignId+'.zip'}>Скачать ZIP</a>}</>}{archive.confirmation?<><p>Архив подтверждён</p><p className="text-xs break-words">{archive.confirmation.reference}</p><p className="text-xs">{new Date(archive.confirmation.confirmedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК · {archive.confirmation.confirmedBy}</p></>:archive.eligible?<><p className="text-xs">Сохраните ZIP вне VPS и проверьте доступность всех копий. Подтверждение не удаляет ролики.</p><label className="block text-xs">Идентификатор архива<input className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2" value={reference} maxLength={300} disabled={busy} onChange={e=>setReference(e.target.value)}/></label><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>Я проверил состав и доступность копий.</label><button className="sb-profile-outline" disabled={busy||loading||!confirmed||reference.trim().length<5} onClick={()=>void confirmArchive()}>Подтвердить видеоархив</button></>:<p className="text-xs">Архив доступен после завершения опубликованной кампании при отсутствии запрета на очистку.</p>}</div>}
 <button className="sb-profile-outline" disabled={loading||busy} onClick={()=>setRevision(n=>n+1)}>Обновить</button></section>;
}
