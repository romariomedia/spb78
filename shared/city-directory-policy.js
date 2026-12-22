import {CITIES} from './cities.js';
import {validVenueCoordinates} from './venue-location.js';
import {newEventPoster} from './new-event-poster.js';
import {catalogPhotos} from './catalog-photos.js';
export const CITY_DIRECTORY_KINDS=Object.freeze(['destination','rink','event']);
const invalid=()=>Object.assign(Error('CITY_DIRECTORY_INVALID'),{code:'CITY_DIRECTORY_INVALID',status:400});
const text=(v,max,required=false)=>{if(v==null&&!required)return '';if(typeof v!=='string'||v.length>max||required&&!v.trim())throw invalid();return v.trim();};
const url=(v,required=false)=>{const s=text(v,1800,required);if(!s)return '';try{const u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}throw invalid();};
const idOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(v);
const localPhoto=v=>{const s=text(v,1800);if(!s)return '';if(newEventPoster(s))return s;if(/^\/leisure\/(?:verified\/)?[a-z0-9-]+\.(webp|svg|jpg|png)$/.test(s)||/^\/event-(posters|covers)\/[a-z0-9/_-]+\.(webp|jpg|png)$/.test(s))return s;return url(s);};
export function normalizeCityDirectoryCard(kind,v,{draft=false,city='spb'}={}){
 if(!CITY_DIRECTORY_KINDS.includes(kind)||!v||typeof v!=='object'||Array.isArray(v)||!idOk(v.id))throw invalid();
 const id=v.id,coordinates=validVenueCoordinates(v.coordinates)?{lat:v.coordinates.lat,lng:v.coordinates.lng}:undefined;
 if(kind==='event'){
  if(!['Хоккей','Футбол','Баскетбол','Волейбол','Медиафутбол','Медиабаскетбол'].includes(v.sport)||v.category!=='spectator'||v.audienceMode!=='spectator')throw invalid();
  const startsAt=v.startsAt;if(!Number.isSafeInteger(startsAt)||startsAt<=0||startsAt>4102444800000)throw invalid();
  const dateKey=text(v.dateKey,10,true),time=text(v.time,5,true);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Object.hasOwn(CITIES,city)||Date.parse(dateKey+'T'+time+':00'+CITIES[city].offset)!==startsAt)throw invalid();
  const source=url(v.officialSourceUrl,true),media=v.isMediaLeague===true;
  // Ticket links require a positive editorial confirmation; media leagues use organizer only.
  const ticketUrl=!media&&v.ticketVerified===true?url(v.ticketUrl,true):'';
  return {id,kind,...(coordinates?{coordinates}:{}),title:text(v.title,180,true),address:text(v.address,300,true),description:text(v.description,3000,true),searchText:text(v.sport,80,true)+' '+text(v.league,120),photo:localPhoto(v.coverUrl),source,startsAt,dateKey,time,sport:v.sport,league:text(v.league,120),locationName:text(v.locationName,180,true),ticketUrl,organizerUrl:media?url(v.organizerUrl||source,true):'',isMediaLeague:media,checkedAt:text(v.checkedAt||v.ticketVerifiedAt,40)};
 }
 if(v.category!==kind||!['spb','lo','karelia','khb'].includes(v.region))throw invalid();
 const rink=kind==='rink';
 return {id,kind,...(coordinates?{coordinates}:{}),title:text(v.name,160,true),address:text(v.address,300),description:text(v.description,3000,!draft),searchText:text(v.format,100,!draft)+' '+text(v.region,20,true),photo:localPhoto(v.photo),photos:catalogPhotos(v.photos,v.photo||''),source:url(v.source,!draft),region:v.region,format:text(v.format,100,!draft),pace:text(v.pace,100,!draft),plan:text(v.plan,2000,!draft),access:text(v.access,2000,!draft),photoCredit:text(v.photoCredit,300),checkedAt:text(v.checkedAt,40),phone:text(v.phone,80),website:url(v.website),hours:text(v.hours,300),priceText:text(v.priceText,500),priceCheckedAt:text(v.priceCheckedAt,40),priceSource:url(v.priceSource),rating:typeof v.rating==='number'&&Number.isFinite(v.rating)&&v.rating>=0&&v.rating<=5?v.rating:undefined,reviews:Number.isSafeInteger(v.reviews)&&v.reviews>=0?v.reviews:undefined,ratingSource:url(v.ratingSource),seasonStatus:rink&&['open','closed','upcoming','unknown'].includes(v.seasonStatus)?v.seasonStatus:'unknown'};
}
