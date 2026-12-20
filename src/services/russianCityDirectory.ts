import {validVenueCoordinates} from '../../shared/venue-location.js';
import {catalogPhoto,catalogPhotos} from '../../shared/catalog-photos.js';
import {createRussianSessionTransport} from './russianSessionTransport';
import {CITY_DIRECTORY_KINDS,type DirectoryCard,type DirectoryKind} from '../../shared/city-directory-policy.js';
import {CITIES,type CityId} from '../../shared/cities.js';
import {object,string,identifier,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
function parse(v:unknown,kind:DirectoryKind,city:CityId):DirectoryCard{
 const r=object(v);
 if(r.kind!==kind)throw invalidSocial();
 const link=(x:unknown,required=false)=>{const s=string(x,1800,!required);if(!s)return '';const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw invalidSocial();return u.href;};
 const photo=string(r.photo,1800,true);
 const safePhoto=photo?catalogPhoto(photo):'';
 const coordinates=validVenueCoordinates(r.coordinates)?r.coordinates as {lat:number;lng:number}:undefined;
 const base={coordinates,id:identifier(r.id,180),kind,title:string(r.title,180),address:string(r.address,300,true),description:string(r.description,3000),searchText:string(r.searchText,250,true),photo:safePhoto,source:link(r.source,true),checkedAt:string(r.checkedAt,40,true)};
 if(kind==='event'){
  if(typeof r.startsAt!=='number'||!Number.isSafeInteger(r.startsAt)||r.startsAt<=0||r.startsAt>4102444800000||typeof r.isMediaLeague!=='boolean')throw invalidSocial();
  const dateKey=string(r.dateKey,10),time=string(r.time,5);
  if(Date.parse(dateKey+'T'+time+':00'+CITIES[city].offset)!==r.startsAt)throw invalidSocial();
  const ticketUrl=link(r.ticketUrl),organizerUrl=link(r.organizerUrl);if(r.isMediaLeague&&ticketUrl)throw invalidSocial();
  const eventStatus=r.eventStatus??'published';if(eventStatus!=='published'&&eventStatus!=='cancelled'&&eventStatus!=='completed'||eventStatus!=='published'&&ticketUrl)throw invalidSocial();
  return {...base,city,eventStatus,startsAt:r.startsAt,dateKey,time,sport:string(r.sport,80),league:string(r.league,120,true),locationName:string(r.locationName,180),ticketUrl,organizerUrl,isMediaLeague:r.isMediaLeague};
 }
 const region=r.region;if(region!=='spb'&&region!=='lo'&&region!=='karelia'&&region!=='khb')throw invalidSocial();
 return {...base,photos:catalogPhotos(r.photos,safePhoto),region,format:string(r.format,100),pace:string(r.pace,100),plan:string(r.plan,2000),access:string(r.access,2000),photoCredit:string(r.photoCredit,300,true),phone:string(r.phone,80,true),website:link(r.website),hours:string(r.hours,300,true),priceText:string(r.priceText,500,true),priceCheckedAt:string(r.priceCheckedAt,40,true),seasonStatus:string(r.seasonStatus,20),priceSource:link(r.priceSource),rating:typeof r.rating==='number'&&Number.isFinite(r.rating)&&r.rating>=0&&r.rating<=5?r.rating:undefined,reviews:typeof r.reviews==='number'&&Number.isSafeInteger(r.reviews)&&r.reviews>=0?r.reviews:undefined,ratingSource:link(r.ratingSource)};
}
export function createRussianCityDirectoryClient(options:RussianClientOptions){
 const api=createRussianSessionTransport(options);
 return Object.freeze({async eventDetail(eventId:string,signal?:AbortSignal,preferredCity:CityId='spb'){
  const id=identifier(eventId,180);
  for(const city of [preferredCity,preferredCity==='spb'?'khb':'spb'] as const){
   const r=object(await api.post(options.uid,options.sessionId,'/city/catalog',{kind:'event',city,eventId:id,limit:1},signal));
   if(r.authoritative!==true||r.kind!=='event'||r.city!==city||r.nextCursor!==null)throw invalidSocial();
   const items=array(r.items,1,v=>parse(v,'event',city));if(items.some(x=>x.id!==id))throw invalidSocial();if(items[0])return items[0];
  }return null;
 },async list(kind:DirectoryKind,city:CityId,signal?:AbortSignal){
  if(!CITY_DIRECTORY_KINDS.includes(kind)||!['spb','khb'].includes(city))throw invalidSocial();
  const rows:DirectoryCard[]=[],seen=new Set<string>();let cursor:string|null=null;
  for(let page=0;page<20;page++){
   const r=object(await api.post(options.uid,options.sessionId,'/city/catalog',{kind,city,cursor,limit:100},signal));
   if(r.authoritative!==true||r.kind!==kind||r.city!==city)throw invalidSocial();
   const items=array(r.items,100,v=>parse(v,kind,city));
   for(const x of items){if(x.eventStatus&&x.eventStatus!=='published'||seen.has(x.id)||cursor&&x.id<=cursor)throw invalidSocial();seen.add(x.id);rows.push(x);}
   if(r.nextCursor===null)return kind==='event'?rows.sort((a,b)=>(a.startsAt??0)-(b.startsAt??0)):rows;
   const next=identifier(r.nextCursor,180);if(next!==items.at(-1)?.id||next===cursor)throw invalidSocial();cursor=next;
  }
  throw Error('Каталог изменился. Обновите список.');
 }});
}

