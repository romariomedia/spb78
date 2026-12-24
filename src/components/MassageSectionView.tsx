import {useStageVisibleRefresh} from '../stage/useStageVisibleRefresh';
import '../stage/stageCityCatalog.css';
import {parseRecoveryKinds,recoveryLabels,ratingSourceLabel,type RecoveryKind} from '../../shared/recovery-catalog.js';
import {stageImage} from '../stage/deviceTestImage';
import {PartnerCatalogVideo} from './PartnerCatalogVideo';
import {CatalogPhotoGallery} from './CatalogPhotoGallery';
import {CatalogContacts,CatalogDescription} from './CatalogPresentation';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,MapPin,Sparkles,Clock3,ImageOff} from 'lucide-react';
import type {MassageListing} from '../services/massage';
import {Modal} from './Modal';
import type {CityId} from '../../shared/cities.js';
import type {PlaceCatalogSource} from '../services/russianPlaces';
function RecoveryCover({item}:{item:MassageListing}){
 const source=item.media.find(m=>m.type==='image')?.url;
 const [failed,setFailed]=useState(false);
 const thematic=!!item.photoNote||!!source?.includes('/editorial-recovery-');
 return <div className="sb-recovery-cover">{source&&!failed?<img src={stageImage(source)} alt={thematic?'Тематическое фото восстановления':item.name} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<div className="sb-city-image-fallback"><ImageOff size={28}/><span>Фото уточняются</span></div>}{thematic&&source&&!failed&&<span className="sb-recovery-photo-label">Тематическое фото</span>}</div>;
}
function RecoveryChips({item}:{item:MassageListing}){return <div className="sb-catalog-chips">{(item.providerType==='private'?['Частный специалист']:parseRecoveryKinds(item.recoveryKinds).map(k=>recoveryLabels[k])).map(label=><span key={label}>{label}</span>)}{item.isPromoted&&<span>В приоритете</span>}</div>;}
export type MassageViewProps={initialItemId?:string;city?:CityId;catalogSource:PlaceCatalogSource;authoritative?:boolean};
export function MassageSectionView({initialItemId,city='spb',catalogSource,authoritative=true}:MassageViewProps){
 const track=catalogSource.track;
 const migrated=catalogSource.scopeKey.startsWith('supabase:');
 const openedInitial=useRef(false);
 const [initialMissing,setInitialMissing]=useState(false);
 const [items,setItems]=useState<MassageListing[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [revision,setRevision]=useState(0),[query,setQuery]=useState(''),[kind,setKind]=useState('all'),[selected,setSelected]=useState<MassageListing|null>(null);
 useEffect(()=>{const controller=new AbortController();let active=true;setLoading(true);setError('');
 if(authoritative){setItems([]);setSelected(null);openedInitial.current=false;setInitialMissing(false);}
 const timer=setTimeout(()=>controller.abort(),15000);
 catalogSource.loadMassage(city,controller.signal).then(rows=>{if(active){setItems(rows);if(initialItemId&&!openedInitial.current){openedInitial.current=true;const item=rows.find(row=>row.id===initialItemId);if(item){setSelected(item);void track('massage',item.id,'view','profile');}else setInitialMissing(true);}}}).catch(()=>{if(active)setError('Не удалось загрузить объявления. Попробуйте ещё раз.');}).finally(()=>{clearTimeout(timer);if(active)setLoading(false);});
 return()=>{active=false;clearTimeout(timer);controller.abort();};},[revision,initialItemId,city,catalogSource]);
 useStageVisibleRefresh(authoritative&&!loading&&!error,catalogSource.scopeKey+':recovery:'+city,60000,async signal=>{
  const next=await catalogSource.loadMassage(city,signal);if(signal.aborted)return;
  setItems(next);setSelected(old=>old?next.find(x=>x.id===old.id)??null:null);
 });
 const filtered=useMemo(()=>items.filter(item=>(kind==='all'||kind==='private'&&item.providerType==='private'||parseRecoveryKinds(item.recoveryKinds).includes(kind as RecoveryKind))&&`${item.name} ${item.address} ${item.district} ${item.services}`.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))),[items,kind,query]);
 return <section className="space-y-4 sb-recovery-catalog">
  <div className="sb-recovery-intro"><Sparkles className="text-lime-300 h-7 w-7"/><h3 className="mt-3 text-2xl font-black">Время для себя</h3><p className="mt-2 text-sm text-slate-300">Бассейны, SPA, термы, массаж, холодные купели и барокамеры. Выберите восстановление после спорта или спокойный отдых и запишитесь напрямую.</p></div>
  {initialMissing&&<p role="status" className="sb-elite-card p-3 text-sm">Услуга больше недоступна. Выберите другой вариант.</p>}
  {loading?<p role="status" className="p-5 text-slate-400">Загружаем услуги…</p>:error?<div role="alert" className="rounded-2xl border border-rose-500/30 p-4"><p>{error}</p><button className="min-h-11 text-lime-300" onClick={()=>setRevision(v=>v+1)}>Повторить</button></div>:items.length===0?<div className="rounded-3xl border border-dashed border-slate-700 p-8 text-center"><h4 className="text-lg font-bold">Здесь появятся места восстановления</h4><p className="mt-3 text-sm text-slate-400">Готовим раздел бассейнов, SPA и массажных центров. Скоро здесь можно будет выбрать услугу и записаться напрямую.</p></div>:<>
   <div className="sb-recovery-filter-buttons" role="group" aria-label="Категории восстановления">{[['all','Все'],['pool','Бассейны'],['massage','Массаж'],['spa','SPA / термы'],['cold','Холодные купели'],['hyperbaric','Барокамеры'],['private','Специалисты']].map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>setKind(id!)} className={`min-h-11 rounded-xl border px-4 ${kind===id?'bg-lime-300 text-slate-950 border-lime-300':'border-slate-700 text-slate-300'}`}>{label}</button>)}</div>
   <input aria-label="Поиск услуг восстановления" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Название, услуга или район" className="w-full min-h-11 rounded-xl border border-slate-700 bg-slate-950 p-3"/>
   <div className="sb-recovery-grid">{filtered.map(item=><article key={item.id} className="sb-recovery-list-card">
    <button type="button" className="sb-city-cover-button" aria-label={'Подробнее: '+item.name} onClick={()=>{setSelected(item);void track('massage',item.id,'view','profile');}}><RecoveryCover item={item}/></button>
    <div className="sb-city-list-body"><RecoveryChips item={item}/>
    <div className="sb-city-name-row"><h4><button type="button" className="sb-city-name-link" onClick={()=>{setSelected(item);void track('massage',item.id,'view','profile');}}>{item.name}</button></h4>{item.research&&<strong className="sb-city-rating">★ {item.research.rating.toFixed(1)}</strong>}</div>
    {item.research&&<div className="sb-city-rating-source"><span>{ratingSourceLabel(item.research.reviewUrl)} · {item.research.reviewCount} {item.research.reviewCountKind==='ratings'?'оценок':'отзывов'}</span><small>Данные на {item.research.checkedAt.split('-').reverse().join('.')}</small></div>}
    <p className="sb-catalog-meta"><MapPin size={16}/><span>{[item.district,item.address].filter(Boolean).join(' · ')}</span></p>
    {item.description&&<p className="sb-catalog-list-description">{item.description}</p>}
    <div className="sb-city-price"><small>{item.priceManagedByPartner?'Стоимость · от партнёра':'Стоимость'}</small><strong>{item.priceText||'Цена по запросу'}</strong></div>
    <CatalogContacts phone={item.phone} mapUrl={item.address?'https://yandex.ru/maps/?text='+encodeURIComponent(item.name+' '+item.address):undefined} onContact={target=>{if(target==='phone'){void track('massage',item.id,'click','phone');void track('massage',item.id,'lead','phone');}}}/>
    <button type="button" className="sb-city-main-action" onClick={()=>{setSelected(item);void track('massage',item.id,'view','profile');}}>Услуги и запись <ArrowUpRight size={17}/></button></div>
   </article>)}</div>{!filtered.length&&<p className="p-5 text-slate-400">Нет объявлений по вашему запросу.</p>}
  </>}
  <Modal portal={migrated} fullScreenOnMobile={migrated} variant="elite" isOpen={!!selected} onClose={()=>setSelected(null)} title={selected?.name||'Восстановление'} maxWidth="lg">
   {selected&&<div className="sb-recovery-detail">
    <RecoveryChips item={selected}/>
    <div className="sb-recovery-media"><CatalogPhotoGallery title={selected.name} photos={selected.media.filter(m=>m.type==='image').map(m=>m.url)} localOnly={migrated} className="aspect-[16/10] min-h-[200px] max-h-96 rounded-2xl"/>{selected.photoNote&&<p className="text-xs text-slate-400">{selected.photoNote}</p>}<PartnerCatalogVideo key={selected.id} source={catalogSource} type="massage" subjectId={selected.id} ids={selected.partnerVideoIds}/>{!migrated&&selected.media.filter(m=>m.type==='video').map((media,i)=><video key={i} src={media.url} controls playsInline preload="none" className="max-h-96 w-full rounded-2xl bg-slate-950"/>)}</div>
    {selected.research&&<div className="sb-city-research"><p className="font-bold text-amber-200">★ {selected.research.rating.toFixed(1)} / 5 · {ratingSourceLabel(selected.research.reviewUrl)} · {selected.research.reviewCount} {selected.research.reviewCountKind==='ratings'?'оценок':'отзывов'}</p><p className="mt-2 text-xs text-slate-400">Подборка SportBuddy. Рейтинг и отзывы — снимок открытого источника на {selected.research.checkedAt.split('-').reverse().join('.')}; показатели могут измениться.{parseRecoveryKinds(selected.recoveryKinds).includes('hyperbaric')?' Рейтинг относится к организации в целом, не к процедуре.':''}</p><a href={selected.research.reviewUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-lime-300">Читать отзывы <ArrowUpRight size={16}/></a></div>}
    {parseRecoveryKinds(selected.recoveryKinds).includes('hyperbaric')&&<section className="sb-city-research"><strong>Медицинская услуга</strong><p>Имеются противопоказания. Необходима консультация специалиста; режим процедуры определяет врач. Не является рекомендацией к лечению.</p>{selected.medicalLicense&&<a href={selected.medicalLicense.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-lime-300">Лицензия {selected.medicalLicense.number} <ArrowUpRight size={14}/></a>}</section>}
    {parseRecoveryKinds(selected.recoveryKinds).includes('cold')&&<p className="text-sm text-slate-400">Холодовые процедуры имеют противопоказания. Возможность посещения и условия уточните у специалиста.</p>}
    <CatalogDescription title="О месте" description={selected.description}/>
    {selected.services&&<CatalogDescription title="Услуги" description={selected.services}/>}
    <div className="sb-city-price"><h4 className="font-bold text-lime-300">{selected.priceManagedByPartner?'Цены от партнёра':'Цены'}</h4><p className="mt-2 whitespace-pre-wrap text-sm">{selected.priceText}</p>{selected.research?.priceSourceUrl&&<a href={selected.research.priceSourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-lime-300">Источник цены · {selected.research.priceCheckedAt?.split('-').reverse().join('.')}</a>}</div>
    <p className="sb-catalog-meta"><MapPin size={17}/><span>{[selected.district,selected.address].filter(Boolean).join(' · ')}</span></p>{selected.hours&&<p className="sb-catalog-meta"><Clock3 size={17}/><span>Приём: {selected.hours}</span></p>}
    <CatalogContacts phone={selected.phone} mapUrl={selected.address?'https://yandex.ru/maps/?text='+encodeURIComponent(selected.name+' '+selected.address):undefined} onContact={target=>{if(target==='phone'){void track('massage',selected.id,'click','phone');void track('massage',selected.id,'lead','phone');}}}/>
    <a href={selected.bookingUrl} onClick={()=>{void track('massage',selected.id,'click','booking');void track('massage',selected.id,'lead','booking');}} target="_blank" rel="noopener noreferrer" className="sb-city-main-action">{parseRecoveryKinds(selected.recoveryKinds).includes('hyperbaric')?'Связаться с медцентром':'Записаться'} <ArrowUpRight size={18}/></a>
    <p className="text-xs leading-relaxed text-slate-400">Вы перейдёте к исполнителю. Время, стоимость и подтверждение записи согласовываются напрямую. SportBuddy не принимает оплату и не оформляет бронирование.</p>
   </div>}
  </Modal>
 </section>;
}
