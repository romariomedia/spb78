import {createHash} from 'node:crypto';
import {partnerAdComplianceReady,partnerIsPublished,advertisingTargetUrl} from './partners.js';
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const local=v=>typeof v==='string'&&/^\/catalog-photos\/partners\/[a-z0-9_-]+\.(webp|jpg|png)$/.test(v)?v:'';
function https(v){try{if(typeof v!=='string'||v.length>1800)return '';const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=1800?u.href:'';}catch{return '';}}
export function publicPartner(row,at=Date.now()){
 const c=row.card;
 if(typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(row.id)||!c||typeof c.isAdvertising!=='boolean'||row.published!==true||!partnerAdComplianceReady(c)||!partnerIsPublished({...c,isActive:true,startAt:new Date(row.starts_at).toISOString(),endAt:new Date(row.ends_at).toISOString()},at))return null;
 const name=str(c.name,100),offerTitle=str(c.offerTitle,120),description=str(c.description,700);
 if(!name||!offerTitle||!description)return null;
 return {id:row.id,name,offerTitle,description,promoCode:str(c.promoCode,60),ctaLabel:str(c.ctaLabel,50),ctaUrl:https(advertisingTargetUrl(c)),coverUrl:typeof row.cover_asset_id==='string'&&/^[a-f0-9]{64}$/.test(row.cover_asset_id)?'/campaign-images/'+row.id+'/'+row.cover_asset_id+'.webp':local(c.coverUrl),logoUrl:local(c.logoUrl),isAdvertising:c.isAdvertising,advertiserName:str(c.advertiserName,180),erid:str(c.erid,180),isFoundingPartner:c.isFoundingPartner===true,...(typeof row.video_asset_id==='string'&&/^[a-f0-9]{64}$/.test(row.video_asset_id)?{videoAssetId:row.video_asset_id,videoEndsAt:new Date(row.ends_at).toISOString()}:{})};
}
export function createRussianFeedPartners({pool,now=Date.now,allowManagedImages=false,allowManagedVideos=false}){
 const fail=()=>Object.assign(Error('MEDIA_NOT_FOUND'),{code:'MEDIA_NOT_FOUND',status:404});
 async function visible(campaignId,assetId){
  if(!allowManagedImages||typeof campaignId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(campaignId)||typeof assetId!=='string'||!/^[a-f0-9]{64}$/.test(assetId))throw fail();
  const at=now(),{rows:[r]}=await pool.query("SELECT p.*,a.id AS cover_asset_id FROM sb78.feed_partner_offers p JOIN sb78.campaign_image_assets a ON a.campaign_id=p.id AND a.is_cover WHERE p.id=$1 AND a.id=$2 AND p.published AND p.starts_at<=$3 AND p.ends_at>$3",[campaignId,assetId,new Date(at)]);
  if(!r||!publicPartner(r,at))throw fail();
 }
 async function visibleVideo(uid,campaignId,assetId){
  if(!allowManagedVideos||typeof campaignId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(campaignId)||typeof assetId!=='string'||!/^[a-f0-9]{64}$/.test(assetId))throw fail();
  const at=now(),{rows:[r]}=await pool.query("SELECT p.*,v.id AS video_asset_id FROM sb78.feed_partner_offers p JOIN sb78.campaign_video_assets v ON v.campaign_id=p.id AND v.is_selected WHERE p.id=$1 AND v.id=$2 AND p.published AND p.starts_at<=$3 AND p.ends_at>$3 AND EXISTS(SELECT 1 FROM sb78.users u WHERE u.id=$4 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb)",[campaignId,assetId,new Date(at),uid]);
  if(!r||!publicPartner(r,at))throw fail();
 }
 return Object.freeze({
  async list(uid){
   const at=now(),projection='p.*'+(allowManagedImages?',a.id AS cover_asset_id':'')+(allowManagedVideos?',v.id AS video_asset_id':''),join=(allowManagedImages?' LEFT JOIN sb78.campaign_image_assets a ON a.campaign_id=p.id AND a.is_cover':'')+(allowManagedVideos?' LEFT JOIN sb78.campaign_video_assets v ON v.campaign_id=p.id AND v.is_selected':'');
   const {rows}=await pool.query("SELECT "+projection+" FROM sb78.feed_partner_offers p"+join+" WHERE p.published AND p.starts_at<=$2 AND p.ends_at>$2 AND EXISTS(SELECT 1 FROM sb78.users u WHERE u.id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb) ORDER BY p.priority DESC,p.id LIMIT 20",[uid,new Date(at)]);
   const partners=rows.map(r=>publicPartner(r,at)).filter(Boolean);return {visible:partners.length>0,partners};
  },
  async readVideo(uid,campaignId,assetId){
   await visibleVideo(uid,campaignId,assetId);
   const {rows:[r]}=await pool.query('SELECT content,sha256 FROM sb78.campaign_video_assets WHERE campaign_id=$1 AND id=$2 AND is_selected',[campaignId,assetId]);
   if(!r||!Buffer.isBuffer(r.content)||r.content.length<16||r.content.length>8388608||r.content.toString('ascii',4,8)!=='ftyp'||createHash('sha256').update(r.content).digest('hex')!==r.sha256)throw fail();
   await visibleVideo(uid,campaignId,assetId);return r.content;
  },
  async readImage(campaignId,assetId){
   await visible(campaignId,assetId);
   const {rows:[r]}=await pool.query('SELECT content,sha256 FROM sb78.campaign_image_assets WHERE campaign_id=$1 AND id=$2 AND is_cover',[campaignId,assetId]);
   if(!r||!Buffer.isBuffer(r.content)||r.content.length<12||r.content.length>524288||r.content.toString('ascii',0,4)!=='RIFF'||r.content.toString('ascii',8,12)!=='WEBP'||createHash('sha256').update(r.content).digest('hex')!==r.sha256)throw fail();
   await visible(campaignId,assetId);return r.content;
  }
 });
}
/** Operator inventory; read-only, with explicit reasons why cards are not public. */
export function createRussianPartnerAdmin({pool,requireAdmin,now=Date.now}){
 return Object.freeze({async list(token,input={}){
  const session=await requireAdmin(token);
  if(session?.authorized!==true||!session.email)throw Object.assign(Error('ADMIN_ACCESS_DENIED'),{code:'ADMIN_ACCESS_DENIED',status:403});
  const {after=null,limit=20}=input??{};
  if(!Number.isInteger(limit)||limit<1||limit>50||after!==null&&(typeof after!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(after)))throw Object.assign(Error('ADMIN_INVALID_INPUT'),{code:'ADMIN_INVALID_INPUT',status:400});
  const {rows}=await pool.query("SELECT * FROM sb78.feed_partner_offers WHERE ($1::varchar IS NULL OR id>$1) ORDER BY id LIMIT $2",[after,limit+1]);
  const at=now(),items=rows.slice(0,limit).map(r=>{
   const live=publicPartner(r,at);
   const status=!r.published?'draft':Date.parse(r.ends_at)<=at?'expired':Date.parse(r.starts_at)>at?'scheduled':live?'active':'review';
   return {id:r.id,name:str(r.card?.name,100)||'Без названия',offerTitle:str(r.card?.offerTitle,120)||'Без заголовка',priority:r.priority,status,startsAt:new Date(r.starts_at).toISOString(),endsAt:new Date(r.ends_at).toISOString(),isAdvertising:r.card?.isAdvertising===true,complianceReady:partnerAdComplianceReady(r.card),visible:!!live};
  });
  return {items,nextCursor:rows.length>limit?items.at(-1).id:null};
 }});
}
