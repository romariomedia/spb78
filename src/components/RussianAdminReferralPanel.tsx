import {RussianAdminAmbassadorPanel} from './RussianAdminAmbassadorPanel';
import {useEffect,useRef,useState} from 'react';
import {formatReferralRate,parseReferralSettingsDraft,referralSettingsDraft,type ReferralSettingsDraft,type ReferralSettingKey} from '../../shared/referral-settings.js';
import type {RussianAdminClient} from '../services/russianAdmin';
const fields:ReadonlyArray<readonly [ReferralSettingKey,string]>= [
 ['bonusDays','Бонус, дней'],['inviterCapDays','Лимит дней за 30 дней'],['qualificationDays','Дней с медалью за вход'],
 ['windowDays','Окно квалификации, дней'],['minPortfolio','Минимум фото'],['milestoneCount','Приглашений для годового бонуса'],
 ['milestoneDays','Целевое число дней Premium'],['b2cBps','Комиссия за Premium пользователей, %'],
 ['b2bBps','Комиссия за подписки бизнеса, %'],['commissionMonths','Срок комиссии, месяцев']
];
type Dashboard=Awaited<ReturnType<RussianAdminClient['referralDashboard']>>;
export function RussianAdminReferralPanel({source,onExpired,onGuardChange}:{source:RussianAdminClient;onExpired:()=>void;onGuardChange:(v:boolean)=>void}){
 const [data,setData]=useState<Dashboard|null>(null),[draft,setDraft]=useState<ReferralSettingsDraft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[ambassadors,setAmbassadors]=useState(false);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 const dirty=!!draft&&!!data&&JSON.stringify(draft)!==JSON.stringify(referralSettingsDraft(data.settings));
 const parsed=draft?parseReferralSettingsDraft(draft):null,valid=parsed?.settings??null;
 useEffect(()=>{onGuardChange(dirty||busy);return()=>onGuardChange(false);},[dirty,busy,onGuardChange]);
 useEffect(()=>{const c=new AbortController();life.current=c;setData(null);setDraft(null);setBusy(true);setError('');source.referralDashboard(c.signal).then(r=>{if(!c.signal.aborted){setData(r);setDraft(referralSettingsDraft(r.settings));}}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Программа недоступна на стенде.');}}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>{c.abort();life.current=null;lock.current=false;};},[source,onExpired]);
 async function act(save:boolean){const c=life.current;if(!c||lock.current||save&&!valid)return;lock.current=true;setBusy(true);setError('');setNotice('');try{const next=save?await source.saveReferralSettings(valid!,c.signal):await source.referralDashboard(c.signal);if(!c.signal.aborted){setData(next);setDraft(referralSettingsDraft(next.settings));if(save)setNotice('Настройки сохранены.');}}catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось сохранить настройки.');}}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 return <section className="sb-elite-card p-4 space-y-3" aria-label="Реферальные настройки"><h2 className="font-bold text-xl">Реферальная программа</h2><p>Управление закрытым тестовым контуром. Денежные начисления и выплаты отключены.</p>
 {data&&draft&&<><div className="grid grid-cols-2 gap-3"><div>Приглашено: <strong>{data.total}</strong></div><div>Подтверждено: <strong>{data.qualified}</strong></div><div>Годовых бонусов: <strong>{data.years}</strong></div><div>Заявок: <strong>{data.applications}</strong></div></div>
 <div className="text-sm opacity-80">Действующие условия · редакция {data.settings.revision}: {formatReferralRate(data.settings.b2cBps)}% за Premium, {formatReferralRate(data.settings.b2bBps)}% за подписки бизнеса, {data.settings.milestoneCount} участников → {data.settings.milestoneDays} дней Premium.</div>
 <fieldset disabled={busy} className="space-y-3"><label className="flex items-center gap-2"><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/>Включить на тестовом стенде</label><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{fields.map(([k,label])=>{
  const rate=k==='b2cBps'||k==='b2bBps',errorId='referral-settings-'+k+'-error',problem=parsed?.errors[k];
  return <div key={k} className="min-w-0"><label className="block text-xs">{label}<input className="w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 p-2" type="text" inputMode={rate?'decimal':'numeric'} maxLength={rate?6:5} autoComplete="off" aria-invalid={!!problem} aria-describedby={problem?errorId:undefined} value={draft.values[k]} onChange={e=>setDraft({...draft,values:{...draft.values,[k]:e.target.value}})}/></label>{problem&&<p id={errorId} className="text-xs text-rose-300">{problem}</p>}</div>;
 })}</div>
 {valid&&dirty&&<div className="rounded-xl border border-slate-600/50 p-3 text-sm space-y-1"><strong>После сохранения</strong><p>{valid.milestoneCount} подтверждённых приглашений → целевые {valid.milestoneDays} дней Premium. B2C {formatReferralRate(valid.b2cBps)}%, B2B {formatReferralRate(valid.b2bBps)}%, {valid.commissionMonths} месяцев.</p></div>}
 <p>Новые условия сохраняются для последующих регистраций. Ранее зафиксированные условия приглашений и выданные бонусы не пересчитываются.</p></fieldset>
 <button className="sb-elite-action" disabled={busy||!dirty||!valid} onClick={()=>{if(window.confirm('Сохранить новую редакцию условий для последующих приглашений?'))void act(true);}}>Сохранить изменения</button></>}
 <button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Сбросить несохранённые изменения?'))void act(false);}}>Обновить</button>
 {data&&<div><button className="sb-profile-outline" disabled={busy} onClick={()=>setAmbassadors(v=>!v)}>{ambassadors?'Скрыть заявки и тестовый журнал':'Заявки и тестовый журнал'}</button>{ambassadors&&<RussianAdminAmbassadorPanel source={source} onExpired={onExpired}/>}</div>}{busy&&<p role="status">Загрузка…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</section>;
}
