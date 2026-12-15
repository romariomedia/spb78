// Inventory only: no storage client, mutation, or deletion privileges.
export const PARTNER_DRAFT_GRACE_DAYS=30;
const DAY=86400000;
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const classification=`WITH assets AS (
   SELECT 'image'::text AS kind,id::text AS id,partner_owner_user_id AS owner_id,partner_subject_type AS subject_type,partner_subject_id AS subject_id,
    octet_length(bytes)::bigint AS bytes,created_at,'live'::text AS cleanup_state
   FROM sb78.catalog_photo_assets WHERE partner_owner_user_id IS NOT NULL OR partner_subject_type IS NOT NULL OR partner_subject_id IS NOT NULL
   UNION ALL
   SELECT 'video',id::text,owner_user_id,metadata->>'partnerSubjectType',metadata->>'partnerSubjectId',bytes::bigint,created_at,cleanup_state
   FROM sb78.media_assets WHERE metadata->>'purpose'='partner-video' AND cleanup_state<>'deleted'
  ), classified AS (
   SELECT a.kind,a.id,a.bytes,a.created_at,det.detached_at,CASE
    WHEN EXISTS(SELECT 1 FROM sb78.place_catalog c WHERE strpos(c.card::text,a.id)>0)
      OR EXISTS(SELECT 1 FROM sb78.city_public_catalog c WHERE strpos(c.card::text,a.id)>0)
      OR EXISTS(SELECT 1 FROM sb78.feed_partner_offers c WHERE strpos(c.card::text,a.id)>0)
      OR (a.kind='video' AND (
        EXISTS(SELECT 1 FROM sb78.users u WHERE strpos(u.raw_profile::text,a.id)>0)
        OR EXISTS(SELECT 1 FROM sb78.feed_posts f WHERE f.media_asset_id::text=a.id)
        OR EXISTS(SELECT 1 FROM sb78.chat_messages m WHERE m.media_asset_id::text=a.id)
        OR EXISTS(SELECT 1 FROM sb78.stories st WHERE st.media_asset_id::text=a.id)
      )) THEN 'referenced'
    WHEN a.cleanup_state<>'live' OR a.owner_id IS NULL OR c.subject_id IS NULL OR b.owner_user_id IS DISTINCT FROM a.owner_id
      OR b.admin_paused IS DISTINCT FROM false OR c.archived OR c.card->'retentionHold'='true'::jsonb
      OR u.status IS DISTINCT FROM 'active' OR u.raw_profile->'isSuspended'='true'::jsonb
      OR a.created_at IS NULL OR c.updated_at IS NULL THEN 'protected'
    WHEN GREATEST(a.created_at,COALESCE(det.detached_at,c.updated_at))>$1 THEN 'grace'
    ELSE 'review_candidate' END AS state
   FROM assets a
   LEFT JOIN sb78.place_catalog c ON c.subject_type=a.subject_type AND c.subject_id=a.subject_id
   LEFT JOIN sb78.business_listing_accounts b ON b.subject_type=a.subject_type AND b.subject_id=a.subject_id
   LEFT JOIN sb78.users u ON u.id=a.owner_id
   LEFT JOIN sb78.partner_media_detachments det ON det.kind=a.kind AND det.asset_id=a.id
  )`;
const kindsAllowed=['image','video'],statesAllowed=['referenced','protected','grace','review_candidate'];
const assetId=(kind,id)=>typeof id==='string'&&(kind==='image'?/^[a-f0-9]{64}$/:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/).test(id);
export function createRussianPartnerDraftInventory({pool,requireAdmin,now=Date.now}={}){
 async function authorize(token){
  const session=await requireAdmin(token);
  if(session?.authorized!==true||!session.email)throw fail('ADMIN_ACCESS_DENIED',403);
  const at=now();if(!Number.isFinite(at))throw fail('ADMIN_STAGE_UNAVAILABLE',503);return at;
 }
 return Object.freeze({async summary(token){
  const at=await authorize(token);
  const {rows}=await pool.query(classification+` SELECT kind,state,count(*)::int AS count,COALESCE(sum(bytes),0)::bigint AS bytes FROM classified GROUP BY kind,state`,[new Date(at-PARTNER_DRAFT_GRACE_DAYS*DAY)]);
  const kinds=Object.fromEntries(['image','video'].map(kind=>[kind,{count:0,bytes:0,states:Object.fromEntries(['referenced','protected','grace','review_candidate'].map(state=>[state,{count:0,bytes:0}]))}]));
  for(const row of rows){const k=kinds[row.kind],bytes=Number(row.bytes);if(!k?.states[row.state]||!Number.isSafeInteger(bytes)||bytes<0||!Number.isSafeInteger(row.count)||row.count<0)throw fail('ADMIN_STAGE_UNAVAILABLE',503);k.states[row.state]={count:row.count,bytes};k.count+=row.count;k.bytes+=bytes;}
  return {asOf:new Date(at).toISOString(),graceDays:PARTNER_DRAFT_GRACE_DAYS,mode:'read_only',automaticDeletion:false,kinds};
 },
 async list(token,input={}){
  const at=await authorize(token),{kind='video',state='review_candidate',after=null,limit=20}=input??{};
  if(!kindsAllowed.includes(kind)||!statesAllowed.includes(state)||!Number.isInteger(limit)||limit<1||limit>50||after!==null&&!assetId(kind,after))throw fail('ADMIN_INVALID_INPUT',400);
  const {rows}=await pool.query(classification+` SELECT kind,id,bytes,created_at,detached_at,state FROM classified WHERE kind=$2 AND state=$3 AND ($4::text IS NULL OR id COLLATE "C">$4::text COLLATE "C") ORDER BY id COLLATE "C" LIMIT $5`,[new Date(at-PARTNER_DRAFT_GRACE_DAYS*DAY),kind,state,after,limit+1]);
  const items=rows.slice(0,limit).map(r=>{const bytes=Number(r.bytes);if(r.kind!==kind||r.state!==state||!assetId(kind,r.id)||!Number.isSafeInteger(bytes)||bytes<0)throw fail('ADMIN_STAGE_UNAVAILABLE',503);return {kind,id:r.id,state,bytes,createdAt:new Date(r.created_at).toISOString(),detachedAt:r.detached_at?new Date(r.detached_at).toISOString():null};});
  return {asOf:new Date(at).toISOString(),mode:'read_only',automaticDeletion:false,items,nextCursor:rows.length>limit?items.at(-1).id:null};
 }
 });
}
