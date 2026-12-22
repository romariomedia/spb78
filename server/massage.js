import {parseRecoveryKinds} from '../shared/recovery-catalog.js';
import {validVenueCoordinates} from '../shared/venue-location.js';
import {catalogPhoto} from '../shared/catalog-photos.js';
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
function url(value,booking=false){
 const raw=text(value,1800);if(!raw)return '';
 if(booking&&/^tel:\+?[\d ()-]{5,25}$/.test(raw))return raw;
 try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}
 fail(booking?'Укажите ссылку https:// на запись или tel:+7…':'Медиа должно использовать https://');
}
export function sanitizeMassage(input={},existing={}, {localImages=false}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Некорректное объявление');
 const value={...existing,...input};
 const providerType=value.providerType??'salon';if(!['salon','private'].includes(providerType))fail('Выберите салон или частного специалиста');
 const media=value.media??[];if(!Array.isArray(media)||media.length>8)fail('Не более 8 медиафайлов');
 let kinds;try{kinds=parseRecoveryKinds(value.recoveryKinds);}catch{fail('Выберите категории восстановления');}
 const result={
  providerType,recoveryKinds:kinds,name:text(value.name,100),description:text(value.description,5000),
  services:text(value.services,2000),priceText:text(value.priceText,1500),
  address:text(value.address,300),district:text(value.district,100),hours:text(value.hours,300),
  phone:text(value.phone,40),bookingUrl:url(value.bookingUrl,true),
  media:media.map(item=>{if(!item||!['image','video'].includes(item.type))fail('Неизвестный тип медиа');let src;try{src=localImages&&item.type==='image'?catalogPhoto(item.url):url(item.url);}catch{fail('Некорректная ссылка фото');}if(!src)fail('Добавьте ссылку медиа');return {type:item.type,url:src};}),
  photoNote:text(value.photoNote,300),isPublished:value.isPublished===true
 };
 if(providerType==='salon'&&validVenueCoordinates(value.coordinates))result.coordinates={lat:value.coordinates.lat,lng:value.coordinates.lng};
 if(kinds.includes('hyperbaric')){
  const m=value.medicalLicense;
  if(m!=null){
   if(typeof m!=='object'||Array.isArray(m)||!text(m.number,100)||!/^\d{4}-\d{2}-\d{2}$/.test(m.checkedAt||'')||!url(m.url))fail('Проверьте документы медицинской организации');
   result.medicalLicense={number:text(m.number,100),url:url(m.url),checkedAt:m.checkedAt,verified:m.verified===true};
  }
  if(result.isPublished&&(providerType!=='salon'||!result.medicalLicense?.verified||!value.research))fail('Для опубликованной барокамеры укажите проверенную лицензию, официальный источник услуги и рейтинг');
 }
 if(result.name.length<2)fail('Укажите название салона или имя специалиста');
 if(result.isPublished&&(!result.bookingUrl||result.description.length<10||!result.priceText||!result.address))fail('Для публикации заполните описание, цены, адрес/условия выезда и ссылку на запись');
 if(value.research!=null){
  const r=value.research;
  if(typeof r!=='object'||!Number.isFinite(r.rating)||r.rating<0||r.rating>5||!Number.isInteger(r.reviewCount)||r.reviewCount<0||!/^\d{4}-\d{2}-\d{2}$/.test(r.checkedAt||''))fail('Проверьте рейтинг, количество отзывов и дату источника');
  const reviewUrl=url(r.reviewUrl),officialUrl=url(r.officialUrl),photoSourceUrl=url(r.photoSourceUrl);
  if(!reviewUrl||!officialUrl)fail('Добавьте источники подборки');
  const priceSourceUrl=url(r.priceSourceUrl),priceCheckedAt=text(r.priceCheckedAt,10);
  if((priceSourceUrl||priceCheckedAt)&&(!priceSourceUrl||!/^\d{4}-\d{2}-\d{2}$/.test(priceCheckedAt)))fail('Укажите источник и дату цены');
  if(r.reviewCountKind!=null&&!['ratings','reviews'].includes(r.reviewCountKind))fail('Проверьте тип оценок');
  result.research={rating:r.rating,reviewCount:r.reviewCount,checkedAt:r.checkedAt,reviewUrl,officialUrl,photoSourceUrl,...(r.reviewCountKind?{reviewCountKind:r.reviewCountKind}:{}),...(priceSourceUrl?{priceSourceUrl,priceCheckedAt}:{})};
 }
 return result;
}
export function publicMassage(id,data){
 if(data.isPublished!==true)return null;
 const clean=sanitizeMassage(data);
 return {id,...clean};
}
