// Shared bounds for server validation and administrator editing. Keep money
// rates as integer basis points; human input uses percent, never floats.
export const REFERRAL_SETTING_BOUNDS=Object.freeze(Object.fromEntries(Object.entries({
 bonusDays:[1,30],inviterCapDays:[1,365],qualificationDays:[2,30],windowDays:[3,90],minPortfolio:[2,5],
 milestoneCount:[1,1000],milestoneDays:[1,730],b2cBps:[0,10000],b2bBps:[0,10000],commissionMonths:[1,120]
}).map(([k,v])=>[k,Object.freeze(v)])));
const keys=Object.keys(REFERRAL_SETTING_BOUNDS);
const rates=new Set(['b2cBps','b2bBps']);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function validReferralTerms(v){
 return record(v)&&Number.isSafeInteger(v.revision)&&v.revision>=1&&keys.every(k=>Number.isSafeInteger(v[k])&&v[k]>=REFERRAL_SETTING_BOUNDS[k][0]&&v[k]<=REFERRAL_SETTING_BOUNDS[k][1])&&v.windowDays>=v.qualificationDays;
}
export function validReferralSettings(v){
 return validReferralTerms(v)&&typeof v.enabled==='boolean'&&Object.keys(v).every(k=>k==='enabled'||k==='revision'||keys.includes(k));
}
export function formatReferralRate(bps){
 if(!Number.isSafeInteger(bps)||bps<0||bps>10000)throw Error('INVALID_REFERRAL_RATE');
 const fraction=String(bps%100).padStart(2,'0').replace(/0+$/,'');
 return String(Math.floor(bps/100))+(fraction?','+fraction:'');
}
export function parseReferralRate(value){
 if(typeof value!=='string')return null;
 const match=/^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value.trim());
 if(!match)return null;
 const bps=Number(match[1])*100+Number((match[2]??'').padEnd(2,'0'));
 return bps<=10000?bps:null;
}
export function referralSettingsDraft(settings){
 if(!validReferralSettings(settings))throw Error('INVALID_REFERRAL_SETTINGS');
 return {enabled:settings.enabled,revision:settings.revision,values:Object.fromEntries(keys.map(k=>[k,rates.has(k)?formatReferralRate(settings[k]):String(settings[k])]))};
}
export function parseReferralSettingsDraft(draft){
 const errors={},settings={enabled:draft.enabled,revision:draft.revision};
 for(const k of keys){
  const value=draft.values[k],raw=typeof value==='string'?value.trim():'',rate=rates.has(k);
  const n=rate?parseReferralRate(raw):/^\d{1,4}$/.test(raw)?Number(raw):null;
  const [min,max]=REFERRAL_SETTING_BOUNDS[k];
  if(n===null||n<min||n>max)errors[k]=rate?'Введите от 0 до 100%, не более двух знаков после запятой.':'Введите целое число от '+min+' до '+max+'.';
  else settings[k]=n;
 }
 if(!errors.windowDays&&!errors.qualificationDays&&settings.windowDays<settings.qualificationDays)errors.windowDays='Окно должно быть не меньше числа дней с медалью.';
 return {settings:Object.keys(errors).length===0&&validReferralSettings(settings)?settings:null,errors};
}
