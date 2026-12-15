import {useEffect,useRef,useState} from 'react';
import {Image,Video,Handshake,CheckCircle2,Send} from 'lucide-react';
import type {PartnerCard,RussianBusinessClient} from '../services/russianBusiness';
import {adFormats,adLabels,type AdFormat,type AdRequest} from '../services/partnerAdRequests';
import {RussianClientError} from '../services/russianSessionTransport';
const options=[{id:'feed_card',Icon:Image,description:'Брендированная карточка предложения'},{id:'feed_video',Icon:Video,description:'Презентация услуг и возможностей'},{id:'individual',Icon:Handshake,description:'Совместные акции и специальные проекты'}] as const;
const key=(r:{subjectType:string;subjectId:string})=>r.subjectType+':'+r.subjectId;
export function PartnerAdPanel({source}:{source:RussianBusinessClient}){
 const [cards,setCards]=useState<PartnerCard[]>([]),[items,setItems]=useState<AdRequest[]>([]),[selected,setSelected]=useState(''),[format,setFormat]=useState<AdFormat>('feed_card'),[brief,setBrief]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
 const life=useRef<AbortController|null>(null),pending=useRef<{signature:string;id:string}|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');Promise.all([source.cards(c.signal),source.adRequests(c.signal)]).then(([p,r])=>{if(c.signal.aborted)return;setCards(p.items);setItems(r);setSelected(old=>p.items.some(x=>key(x)===old)?old:p.items[0]?key(p.items[0]):'');}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить заявки. Обновите раздел.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,revision]);
 const card=cards.find(x=>key(x)===selected);
 async function send(){
  const c=life.current;if(!c||!card||lock.current||brief.trim().length<10)return;
  const signature=JSON.stringify([selected,format,brief.trim()]);
  if(pending.current&&pending.current.signature!==signature){setError('Предыдущая заявка могла быть отправлена. Верните её исходные данные для безопасного повтора.');return;}
  if(!pending.current)pending.current={signature,id:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{const next=await source.createAdRequest(card,format,brief,pending.current.id,c.signal);if(c.signal.aborted)return;pending.current=null;setItems(old=>[next,...old.filter(x=>x.id!==next.id)].slice(0,50));setBrief('');setNotice('Заявка отправлена. Ответ появится в истории.');}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&[400,403,409,429].includes(e.status))pending.current=null;setError(e instanceof RussianClientError&&e.status===429?'Лимит: 3 заявки за 7 дней.':e instanceof RussianClientError&&e.status===403?'Размещение недоступно для подачи заявки.':'Не удалось подтвердить отправку. Повторите с теми же данными.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <div className="sb-business-stack"><header><p className="sb-business-eyebrow">SB78 / ADVERTISING</p><h3>Расширяйте аудиторию</h3><p className="sb-business-muted">Выберите формат. Стоимость и условия согласовываются индивидуально.</p></header>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status" className="sb-business-success"><CheckCircle2 size={16}/>{notice}</p>}
 {loading?<p role="status">Загружаем данные…</p>:cards.length===0?<div className="sb-business-empty"><Handshake size={30}/><strong>Подключите карточку бизнеса</strong><p className="sb-business-muted">Для рекламной заявки требуется привязанное размещение.</p></div>:<fieldset disabled={busy} className="sb-business-stack"><label className="sb-business-field">Ваше размещение<select value={selected} onChange={e=>setSelected(e.target.value)}>{cards.map(x=><option key={key(x)} value={key(x)}>{String(x.card.name)}</option>)}</select></label><div className="sb-business-stack" aria-label="Рекламный формат">{options.map(({id,Icon,description})=><button type="button" className="sb-business-ad-option" key={id} aria-pressed={format===id} onClick={()=>setFormat(id)}><Icon size={22}/><span><strong>{adFormats[id]}</strong><small>{description}</small></span></button>)}</div><label className="sb-business-field">Расскажите о задаче<textarea rows={5} maxLength={1500} placeholder="Что хотите продвигать, желаемые сроки, цели и условия…" value={brief} onChange={e=>setBrief(e.target.value)}/><small>{brief.length}/1500 · минимум 10 символов</small></label><button className="sb-business-primary" disabled={busy||!card||brief.trim().length<10} onClick={()=>void send()}><Send size={17}/>{busy?'Отправляем…':'Отправить заявку'}</button><p className="sb-business-muted">Заявка не является оплатой, договором или публикацией рекламы. До 3 заявок за 7 дней.</p></fieldset>}
 <div className="sb-business-heading"><h4>История заявок</h4><button className="sb-business-link" disabled={busy||loading} onClick={()=>setRevision(n=>n+1)}>Обновить</button></div>
 {!loading&&!items.length&&<p className="sb-business-muted">Заявок пока нет.</p>}
 {items.map(x=><article className="sb-business-pilot" key={x.id}><div className="sb-business-heading"><strong>{adFormats[x.format]}</strong><span className="sb-business-status">{adLabels[x.status]}</span></div><p className="sb-business-muted">{cards.find(r=>key(r)===key(x))?.card.name as string||x.subjectId} · {new Date(x.createdAt).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})}</p><p className="sb-business-description">{x.brief}</p>{x.response&&<div><small>Ответ SportBuddy78</small><p className="sb-business-description">{x.response}</p></div>}</article>)}</div>;
}
