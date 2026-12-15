export type AdFormat='feed_card'|'feed_video'|'individual';
export type AdStatus='new'|'reviewing'|'agreed'|'declined';
export type AdRequest={id:string;subjectType:'venue'|'massage';subjectId:string;format:AdFormat;brief:string;status:AdStatus;response:string;revision:number;createdAt:string;updatedAt:string};
export type AdCursor={id:string;createdAt:string};
export const adLabels:Record<AdStatus,string>={new:'Отправлена',reviewing:'На рассмотрении',agreed:'Согласована',declined:'Отклонена'};
export const adFormats:Record<AdFormat,string>={feed_card:'Реклама в ленте',feed_video:'Видеореклама',individual:'Индивидуальная интеграция'};
const invalid=()=>Error('Некорректный ответ сервиса рекламных заявок.');
const str=(v:unknown,n:number,min=1)=>{if(typeof v!=='string'||v.length>n||v.trim().length<min)throw invalid();return v;};
export const adId=(v:unknown)=>{const s=str(v,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalid();return s;};
const date=(v:unknown)=>{const s=str(v,64);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
export function parseAdRequest(v:unknown):AdRequest{
 if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();
 const r=v as Record<string,unknown>,t=r.subjectType,f=r.format,st=r.status,n=r.revision,subjectId=str(r.subjectId,180);
 if(t!=='venue'&&t!=='massage'||f!=='feed_card'&&f!=='feed_video'&&f!=='individual'||st!=='new'&&st!=='reviewing'&&st!=='agreed'&&st!=='declined'||typeof n!=='number'||!Number.isSafeInteger(n)||n<1||!/^[A-Za-z0-9_:-]+$/.test(subjectId))throw invalid();
 return {id:adId(r.id),subjectType:t,subjectId,format:f,brief:str(r.brief,1500,10),status:st,response:str(r.response,1000,0),revision:n,createdAt:date(r.createdAt),updatedAt:date(r.updatedAt)};
}
