import {StageGuide} from './StageGuide';
import {useEffect,useRef,useState} from 'react';
import {Eye,EyeOff,ShieldCheck} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
const groups=[['identity','Основные данные профиля','Имя, возраст, пол и аватар — чтобы вас могли узнать.'],['profile','Спортивная анкета','Интересы, цели, уровень и удобное время — для поиска подходящей компании.'],['portfolio','Фото портфолио','Спортивные фотографии, которые вы сами добавили в портфолио.'],['location','Район и поиск рядом','Ваш указанный район для поиска спортсменов рядом. Не точные GPS-координаты.'],['presence','Статус активности','Другие смогут видеть разрешённый статус вашей активности.'],['reputation','Спортивная статистика','Рейтинг, тренировки, медали и отметка верификации.'],['trainer','Профиль персонального тренера','Проверенные сведения о ваших тренерских услугах, если вы тренер.']] as const;
type Consent=Awaited<ReturnType<RussianModules['social']['consent']>>;
export function StageProfileConsent({modules}:{modules:RussianModules}){
 const [state,setState]=useState<Consent|null>(null),[selected,setSelected]=useState<string[]>([]),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 function apply(next:Consent){setState(next);setSelected(next.groups);setConfirmed(false);}
 async function act(fn:(s:AbortSignal)=>Promise<Consent>,success=''){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{const next=await fn(c.signal);if(!c.signal.aborted){apply(next);setNotice(success);}}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось обновить настройки.');}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 useEffect(()=>{const c=new AbortController();life.current=c;lock.current=false;void act(s=>modules.social.consent(s));return()=>{c.abort();life.current=null;lock.current=false;};},[modules]);
 const changed=!!state&&(selected.length!==state.groups.length||selected.some(id=>!state.groups.includes(id)));
 return <section className="stage-consent" aria-label="Видимость профиля">
  <StageGuide id="privacy"/><div className="stage-consent-head"><span className="stage-consent-icon">{state?.active?<Eye size={22}/>:<EyeOff size={22}/>}</span><div><h3>Кто видит мой профиль</h3><p className="stage-consent-note">Вы сами решаете, чем делиться с другими спортсменами SportBuddy78. Это помогает находить единомышленников и партнёров для тренировок.</p></div></div>
  <div className="stage-consent-state" role="status" data-active={state?.active===true}><ShieldCheck size={17}/>{state?state.active?'Публичный профиль включён':'Публичный профиль выключен':'Проверяем настройки…'}</div>
  <p className="stage-consent-note">Выбранные данные доступны авторизованным участникам сервиса. Остальные категории остаются закрытыми. Согласие не разрешает внешнюю публикацию или индексацию в поисковиках.</p>
  <fieldset className="stage-consent-options" disabled={busy||!state}>
   <legend className="text-sm font-bold">Что можно показать другим</legend>
   {groups.map(([id,label,description])=><label key={id} className="stage-consent-option" data-selected={selected.includes(id)}><input type="checkbox" checked={selected.includes(id)} onChange={()=>{setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);setConfirmed(false);}}/><span><strong>{label}</strong><small>{description}</small></span></label>)}
   <p className="stage-consent-note">Выбрано категорий: {selected.length} из {groups.length}. Можно изменить выбор или отозвать согласие в любое время.</p>
   <label className="stage-consent-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span><strong>Разрешаю распространение выбранных данных</strong><small>Это отдельное добровольное согласие. Оно относится только к отмеченным категориям, а не ко всем данным аккаунта.</small></span></label>
  </fieldset>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <div className="stage-consent-actions">
   <button type="button" disabled={busy||!state||!confirmed||!selected.length||(state.active&&!changed)} onClick={()=>void act(s=>modules.social.grantConsent(selected,confirmed,s),'Настройки видимости сохранены.')} className="sb-elite-action"><ShieldCheck size={18}/>{busy?'Обрабатываем…':state?.active?'Сохранить выбор':'Включить публичный профиль'}</button>
   {state?.active&&<button type="button" disabled={busy} onClick={()=>void act(s=>modules.social.revokeConsent(s),'Согласие отозвано. Публичный профиль выключен.')}>Отозвать согласие</button>}
   <button type="button" disabled={busy} onClick={()=>{if(!changed||window.confirm('Обновить настройки и отменить несохранённый выбор?'))void act(s=>modules.social.consent(s));}}>Обновить настройки</button>
  </div>
 </section>;

}
