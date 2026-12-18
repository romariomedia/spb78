import type {RewardItem} from '../lib/types';
import type {BoxReviewDraft} from '../lib/boxReview';
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function BoxReviewFields({category,draft,onChange,lockedTerms=false}:{category:RewardItem['category'];draft:BoxReviewDraft;onChange:(v:BoxReviewDraft)=>void;lockedTerms?:boolean}){
 if(category==='premium')return null;
 return <div className="space-y-2 rounded-xl border border-slate-700 p-3">
  <h4 className="font-bold">Подтверждённая польза подарка</h4>
  {category==='coupon'&&<div className="grid grid-cols-2 gap-2"><label className="text-sm">Размер скидки<select className={field} disabled={lockedTerms} value={draft.kind} onChange={e=>onChange({...draft,kind:e.target.value as BoxReviewDraft['kind'],value:''})}><option value="percent">Процент</option><option value="rubles">Рубли</option></select></label><label className="text-sm">Значение<input className={field} type="number" min={1} max={draft.kind==='percent'?100:1000000} step={1} disabled={lockedTerms} value={draft.value} onChange={e=>onChange({...draft,value:e.target.value})}/></label></div>}
  <label className="text-sm">Что именно получает участник<textarea className={field} minLength={10} maxLength={300} disabled={lockedTerms} value={draft.summary} onChange={e=>onChange({...draft,summary:e.target.value})} placeholder="Например, билет на указанное событие или скидка на конкретную услугу с понятными условиями."/></label>
  <label className="text-sm">Основание проверки (только для админки)<input className={field} minLength={5} maxLength={200} value={draft.evidence} onChange={e=>onChange({...draft,evidence:e.target.value})} placeholder="Номер согласования или заявка в CRM"/></label>
  <p className="text-xs text-slate-300">Без имён, телефонов, секретных промокодов и иных персональных данных. Проверка актуальна до 14 дней, но не дольше срока получения подарка.</p>
 </div>;
}
