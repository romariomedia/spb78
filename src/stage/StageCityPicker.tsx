import {useEffect,useRef,useState} from 'react';
import {Check,MapPin} from 'lucide-react';
import {CITIES,type CityId} from '../../shared/cities.js';
import {Modal} from '../components/Modal';
import type {RussianModules} from '../services/russianModules';

export function StageCityPicker({current,modules,blocked,onSaved,onClose}:{
 current:CityId;modules:RussianModules;blocked:string;onSaved:(city:CityId)=>void;onClose:()=>void;
}){
 const [selected,setSelected]=useState(current),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function save(){
  if(pending.current||blocked||selected===current)return;
  const c=new AbortController();
  pending.current=c;setBusy(true);setError('');
  try{
   const p=await modules.social.updateProfile({cityId:selected,districtId:''},c.signal);
   if(p.cityId!==selected)throw Error();
   if(!c.signal.aborted)onSaved(p.cityId);
  }catch{
   if(!c.signal.aborted)setError('Не удалось подтвердить смену города. Проверьте соединение и обновите профиль.');
  }finally{
   pending.current=null;
   if(!c.signal.aborted)setBusy(false);
  }
 }
 return <Modal portal variant="elite" isOpen title="Выберите город" onClose={()=>{if(!pending.current)onClose();}}>
  <div className="stage-city-picker">
   {Object.values(CITIES).map(city=><button type="button" key={city.id} disabled={busy||!!blocked} aria-pressed={selected===city.id} onClick={()=>{setSelected(city.id);setError('');}}>
    <MapPin size={18}/>{city.name}{selected===city.id&&<Check size={18}/>}
   </button>)}
   <p>{blocked||'Город определяет, какие тренировки, площадки и знакомства вы увидите. При смене города прежний район сбросится.'}</p>
   {error&&<p role="alert">{error}</p>}
   <button type="button" className="sb-elite-action" disabled={busy||!!blocked||selected===current} onClick={()=>void save()}>{busy?'Сохраняем…':'Сохранить город'}</button>
  </div>
 </Modal>;
}
