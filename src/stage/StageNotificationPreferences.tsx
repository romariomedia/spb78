import {useEffect,useRef,useState} from 'react';
import {Moon} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
import type {RussianNotificationPreferences as Settings} from '../services/russianMessaging';
const labels={messages:'Сообщения',friends:'Друзья и совпадения',trainings:'Заявки к тренерам'} as const;
export function StageNotificationPreferences({modules}:{modules:RussianModules}){
 const [settings,setSettings]=useState<Settings|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[rev,setRev]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;lock.current=true;setBusy(true);setError('');setSettings(null);modules.messaging.notificationSettings(c.signal).then(r=>{if(!c.signal.aborted)setSettings(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить настройки уведомлений.');}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});return()=>{c.abort();life.current=null;lock.current=false;};},[modules,rev]);
 async function update(patch:Partial<Settings>){const c=life.current;if(!c||lock.current||!settings)return;lock.current=true;setBusy(true);setError('');setNotice('');try{const next=await modules.messaging.updateNotificationSettings(patch,c.signal);if(!c.signal.aborted){setSettings(next);setNotice('Настройки сохранены.');}}catch{if(!c.signal.aborted){setSettings(null);setError('Сохранение не подтверждено. Обновите настройки перед повтором.');}}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 return <div className="sb-elite-card sb-notification-settings"><h3>Уведомления аккаунта</h3><p>Настройки действуют на подключённых устройствах. История уведомлений сохраняется независимо от push.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {settings?<><div className="sb-notification-prefs">{(Object.keys(labels) as Array<keyof typeof labels>).map(key=><label key={key}><input type="checkbox" checked={settings[key]} disabled={busy} onChange={e=>void update({[key]:e.target.checked})}/>{labels[key]}</label>)}</div>
 <label className="sb-notification-option"><Moon size={20}/><span>Тихий режим<small>По часовому поясу города профиля</small></span><input type="checkbox" checked={settings.quiet} disabled={busy} onChange={e=>void update({quiet:e.target.checked})}/></label>
 {settings.quiet&&<div className="grid grid-cols-2 gap-2">{(['quietStart','quietEnd'] as const).map(key=><label key={key}>{key==='quietStart'?'Начало':'Окончание'}<select disabled={busy} value={settings[key]} onChange={e=>void update({[key]:Number(e.target.value)})}>{Array.from({length:24},(_,i)=><option key={i} value={i}>{String(i).padStart(2,'0')}:00</option>)}</select></label>)}</div>}
 {settings.quiet&&settings.quietStart===settings.quietEnd&&<p className="text-xs">При одинаковом времени тихий интервал не действует.</p>}</>:busy?<p role="status">Загружаем настройки…</p>:null}
 <button className="sb-profile-outline" disabled={busy} onClick={()=>{setNotice('');setRev(n=>n+1);}}>Обновить настройки</button><p className="text-xs">Подключение push на устройстве проверяется отдельно. Новые события города и подбор тренировок по радиусу пока не подключены к этой очереди.</p></div>;
}
