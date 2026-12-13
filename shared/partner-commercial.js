export const PLAN_DEFAULTS={start:1190,pro:2490,elite:5490};
export const AD_PLANS=[{id:'start',name:'Business Start',description:'Одна рекламная кампания и базовая статистика'},{id:'pro',name:'Business Pro',description:'До трёх кампаний и приоритет размещения'},{id:'elite',name:'Business Elite',description:'До пяти кампаний, премиальные позиции и расширенная статистика'}];
const fail=(message,status=400)=>Object.assign(Error(message),{status});
export function pilotDay(now=Date.now()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));}
export function validDay(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function plusThreeMonths(day){
 if(!validDay(day))throw fail('Некорректная дата.');
 const d=new Date(day+'T00:00:00Z'),number=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+3);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(number,last));return d.toISOString().slice(0,10);
}
export function publicCommercialSettings(raw={},now=Date.now()){
 const prices=Object.fromEntries(Object.entries(PLAN_DEFAULTS).map(([id,price])=>[id,Number.isInteger(raw.prices?.[id])&&raw.prices[id]>=100&&raw.prices[id]<=1000000?raw.prices[id]:price]));
 const pilotFrom=validDay(raw.pilotFrom)?raw.pilotFrom:'',pilotUntil=validDay(raw.pilotUntil)&&raw.pilotUntil>pilotFrom?raw.pilotUntil:'',today=pilotDay(now);
 const pilotActive=!!pilotFrom&&!!pilotUntil&&today>=pilotFrom&&today<pilotUntil;
 return {prices,pilotFrom,pilotUntil,pilotActive,founderDiscountPercent:Number.isInteger(raw.founderDiscountPercent)&&raw.founderDiscountPercent>=0&&raw.founderDiscountPercent<=50?raw.founderDiscountPercent:15,paidEnabled:false,revision:Number.isInteger(raw.revision)?raw.revision:0};
}
export function updateCommercialSettings(raw,input,operation,now=Date.now()){
 const prior=publicCommercialSettings(raw,now);
 const prices=input.prices||prior.prices;
 if(!prices||Object.keys(PLAN_DEFAULTS).some(id=>!Number.isInteger(prices[id])||prices[id]<100||prices[id]>1000000)||!(prices.start<prices.pro&&prices.pro<prices.elite))throw fail('Укажите возрастающие целые цены от 100 до 1 000 000 ₽.');
 const cleanPrices={start:prices.start,pro:prices.pro,elite:prices.elite};
 const discount=input.founderDiscountPercent??prior.founderDiscountPercent;if(!Number.isInteger(discount)||discount<0||discount>50)throw fail('Скидка Founding Partner должна быть целым числом от 0 до 50%.');
 if(input.revision!==prior.revision)throw fail('Настройки изменились. Обновите данные.',409);
 if(operation==='startPilot'){
  if(prior.pilotFrom)throw fail('Пилот уже запускался. При необходимости продлите его.',409);
  const from=pilotDay(now);return {prices:cleanPrices,founderDiscountPercent:discount,pilotFrom:from,pilotUntil:plusThreeMonths(from),revision:prior.revision+1};
 }
 if(operation!=='saveCommercial')throw fail('Неизвестная операция.');
 if(!input.prices)throw fail('Укажите цены.');
 const until=input.pilotUntil;
 if(prior.pilotFrom&&(!validDay(until)||until<prior.pilotUntil))throw fail('Период можно продлить, но не сокращать уже обещанный срок.');
 if(!prior.pilotFrom&&until)throw fail('Сначала запустите пилот.');
 return {prices:cleanPrices,founderDiscountPercent:discount,pilotFrom:prior.pilotFrom,pilotUntil:prior.pilotFrom?until:'',revision:prior.revision+1};
}
export function assertPilotPublication(raw,item,now=Date.now()){
 const config=publicCommercialSettings(raw,now);
 if(!config.pilotActive)throw fail('Бесплатный период не активен. Платные размещения пока не подключены.',409);
 const cutoff=Date.parse(config.pilotUntil+'T00:00:00+03:00');
 if(!Number.isFinite(Date.parse(item.endAt))||Date.parse(item.endAt)>cutoff)throw fail('Окончание кампании должно быть не позднее завершения бесплатного периода.',409);
 return {placementMode:'pilot',placementPriceRub:0,pilotUntil:config.pilotUntil};
}
