import {useEffect,useRef,useState} from 'react';
import {Bell, BellOff, Moon, MapPin} from 'lucide-react';
import {DEFAULT_SETTINGS,NotificationSettings as Settings,loadNotificationSettings,saveNotificationSettings,enablePush,disablePush,pushEnabled,testPush} from '../services/notifications';
export type NotificationSettingsService={load:typeof loadNotificationSettings;save:typeof saveNotificationSettings;enable:typeof enablePush;disable:typeof disablePush;enabled:typeof pushEnabled;test:typeof testPush};
const defaults:NotificationSettingsService={load:loadNotificationSettings,save:saveNotificationSettings,enable:enablePush,disable:disablePush,enabled:pushEnabled,test:testPush};
export function NotificationSettings({service=defaults}:{service?:NotificationSettingsService}={}) {
  const [prefs,setPrefs]=useState<Settings>(DEFAULT_SETTINGS),[enabled,setEnabled]=useState(()=>service.enabled()),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[feedback,setFeedback]=useState('');
  const lock=useRef(false);
  useEffect(()=>{let live=true;service.load().then(r=>{if(live){setPrefs(r.settings);setReady(true);}}).catch(()=>{if(live)setFeedback('Не удалось загрузить настройки. Откройте окно повторно.');});return()=>{live=false;};},[service]);
  const begin=()=>{if(lock.current)return false;lock.current=true;setBusy(true);return true;};
  const finish=()=>{lock.current=false;setEnabled(service.enabled());setBusy(false);};
  const update=async(next:Settings)=>{if(!begin())return;try{const r=await service.save(next);setPrefs(r.settings);setFeedback('Настройки сохранены');}catch{setFeedback('Не удалось сохранить настройки');}finally{finish();}};
  const toggle=async()=>{if(!begin())return;try{if(enabled)await service.disable();else await service.enable();setFeedback(enabled?'Push на этом устройстве выключены':'Устройство подключено. Новые уведомления будут приходить сюда.');}catch(e){setFeedback(e instanceof Error?e.message:'Ошибка подключения');}finally{finish();}};
  const test=async()=>{if(!begin())return;try{await service.test();setFeedback('Проверка поставлена в очередь. Должно появиться уведомление «SportBuddy на связи».');}catch(e){setFeedback(e instanceof Error?e.message:'Не удалось отправить проверку');}finally{finish();}};
  return <div className="sb-elite-card sb-notification-settings">
    <div className="sb-notification-push-status"><span className="sb-notification-icon">{enabled?<Bell size={23}/>:<BellOff size={23}/>}</span><div><h3>Push на этом устройстве</h3><p>{enabled?'Подключены':'Не подключены'}</p></div></div>
    <p>История сохраняется в аккаунте; push включаются отдельно на каждом устройстве.</p>
    <button type="button" disabled={busy} onClick={()=>void toggle()} className="sb-elite-action">{busy?'Подождите…':enabled?'Выключить push на этом устройстве':'Включить уведомления на устройстве'}</button>
    {enabled&&<button type="button" disabled={busy} onClick={()=>void test()} className="sb-notification-test">Отправить проверочное уведомление</button>}
    <h3>Что получать</h3>
    <div className="sb-notification-prefs">{(['messages','friends','trainings','events'] as const).map((key,i)=><label key={key}><input type="checkbox" checked={prefs[key]} disabled={busy||!ready} onChange={e=>void update({...prefs,[key]:e.target.checked})}/>{['Сообщения','Друзья и совпадения','Тренировки','События'][i]}</label>)}</div>
    <label className="sb-notification-option"><Moon size={20}/><span>Тихий режим<small>Без push с 23:00 до 08:00 по Москве</small></span><input type="checkbox" checked={prefs.quiet} disabled={busy||!ready} onChange={e=>void update({...prefs,quiet:e.target.checked})}/></label>
    <label className="sb-notification-option"><MapPin size={20}/><span>Новые тренировки в радиусе</span><select value={prefs.radiusKm} disabled={busy||!ready} onChange={e=>void update({...prefs,radiusKm:Number(e.target.value)})}>{[5,10,25,50,100].map(n=><option key={n} value={n}>{n} км</option>)}</select></label>
    <p>Подбор по видам спорта и месту из профиля. Текст личных сообщений скрыт в push.</p>
    {feedback&&<p role="status" className="sb-notification-feedback">{feedback}</p>}
  </div>;
}
