import {partnerAdComplianceReady,partnerIsPublished,advertisingTargetUrl} from './partners.js';
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const local=v=>typeof v==='string'&&/^\/catalog-photos\/partners\/[a-z0-9_-]+\.(webp|jpg|png)$/.test(v)?v:'';
function https(v){try{if(typeof v!=='string'||v.length>1800)return '';const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=1800?u.href:'';}catch{return '';}}
export function publicPartner(row,at=Date.now()){
 const c=row.card;
 if(typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(row.id)||!c||typeof c.isAdvertising!=='boolean'||row.published!==true||!partnerAdComplianceReady(c)||!partnerIsPublished({...c,isActive:true,startAt:new Date(row.starts_at).toISOString(),endAt:new Date(row.ends_at).toISOString()},at))return null;
 const name=str(c.name,100),offerTitle=str(c.offerTitle,120),description=str(c.description,700);
 if(!name||!offerTitle||!description)return null;
 return {id:row.id,name,offerTitle,description,promoCode:str(c.promoCode,60),ctaLabel:str(c.ctaLabel,50),ctaUrl:https(advertisingTargetUrl(c)),coverUrl:local(c.coverUrl),logoUrl:local(c.logoUrl),isAdvertising:c.isAdvertising,advertiserName:str(c.advertiserName,180),erid:str(c.erid,180),isFoundingPartner:c.isFoundingPartner===true};
}
export function createRussianFeedPartners({pool,now=Date.now}){
 return {async list(uid){const at=now();const {rows}=await pool.query("SELECT p.* FROM sb78.feed_partner_offers p WHERE p.published AND p.starts_at<=$2 AND p.ends_at>$2 AND EXISTS(SELECT 1 FROM sb78.users u WHERE u.id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb) ORDER BY p.priority DESC,p.id LIMIT 20",[uid,new Date(at)]);const partners=rows.map(r=>publicPartner(r,at)).filter(Boolean);return {visible:partners.length>0,partners};}};
}
