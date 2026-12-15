import {PARTNER_MEDIA_GRACE_DAYS} from './russian-partner-media-inventory.js';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
export function createRussianCampaignRetirementHistory({pool,requireAdmin,now=Date.now}={}){
 return Object.freeze({async list(token,input={}){
  const session=await requireAdmin(token);
  if(session?.authorized!==true||!session.email)throw fail('ADMIN_ACCESS_DENIED',403);
  const {after=null,limit=20}=input??{};
  if(after!==null&&!uuid(after)||!Number.isInteger(limit)||limit<1||limit>50)throw fail('ADMIN_INVALID_INPUT',400);
  const {rows:[data]}=await pool.query(`WITH totals AS (
   SELECT count(*)::int AS campaigns,COALESCE(sum(image_count),0)::bigint AS images,COALESCE(sum(content_bytes),0)::bigint AS bytes
   FROM sb78.campaign_image_retirement_receipts
  ), page AS (
   SELECT h.confirmation_id,h.campaign_id,h.retired_at,h.image_count,h.content_bytes,
    COALESCE(NULLIF(left(p.card->>'name',100),''),h.campaign_id) AS campaign_name
   FROM sb78.campaign_image_retirement_receipts h JOIN sb78.feed_partner_offers p ON p.id=h.campaign_id
   WHERE $1::uuid IS NULL OR (h.retired_at,h.confirmation_id)<(SELECT r.retired_at,r.confirmation_id FROM sb78.campaign_image_retirement_receipts r WHERE r.confirmation_id=$1)
   ORDER BY h.retired_at DESC,h.confirmation_id DESC LIMIT $2
  ) SELECT totals.*,COALESCE((SELECT jsonb_agg(page ORDER BY retired_at DESC,confirmation_id DESC) FROM page),'[]'::jsonb) AS items FROM totals`,[after,limit+1]);
  if(!data)throw fail('ADMIN_STAGE_UNAVAILABLE',503);
  const items=data.items.slice(0,limit).map(r=>({confirmationId:r.confirmation_id,campaignId:r.campaign_id,campaignName:r.campaign_name,retiredAt:new Date(r.retired_at).toISOString(),imageCount:r.image_count,contentBytes:Number(r.content_bytes)}));
  return {asOf:new Date(now()).toISOString(),graceDays:PARTNER_MEDIA_GRACE_DAYS,totals:{campaigns:data.campaigns,images:Number(data.images),contentBytes:Number(data.bytes)},items,nextCursor:data.items.length>limit?items.at(-1).confirmationId:null};
 }});
}
