import {PARTNER_MEDIA_GRACE_DAYS} from './russian-partner-media-inventory.js';
const specs=Object.freeze({
 image:Object.freeze({assets:'campaign_image_assets',confirmations:'campaign_archive_confirmations',receipts:'campaign_image_retirement_receipts',flag:'is_cover',key:'isCover'}),
 video:Object.freeze({assets:'campaign_video_assets',confirmations:'campaign_video_archive_confirmations',receipts:'campaign_video_retirement_receipts',flag:'is_selected',key:'isSelected'})
});
// Read-only, whole-campaign classification. SQL identifiers are fixed internal constants.
export async function summarizeCampaignStorage(pool,kind,at,quotaBytes){
 if(kind!=='image'&&kind!=='video')throw Error('INVALID_CAMPAIGN_MEDIA_KIND');
 const {assets,confirmations,receipts,flag,key}=specs[kind];
 const {rows}=await pool.query(`WITH manifests AS (
  SELECT a.campaign_id,count(*)::int AS count,sum(octet_length(a.content))::bigint AS bytes,
   jsonb_agg(jsonb_build_object('id',a.id,'sha256',a.sha256,'bytes',octet_length(a.content),'${key}',a.${flag}) ORDER BY a.id) AS manifest
  FROM sb78.${assets} a GROUP BY a.campaign_id
 ), classified AS (
  SELECT m.count,m.bytes,CASE
   WHEN p.card->'retentionHold'='true'::jsonb OR NOT p.published OR p.ends_at>$1 THEN 'protected'
   WHEN EXISTS(SELECT 1 FROM sb78.${assets} a WHERE a.campaign_id=p.id AND (
    EXISTS(SELECT 1 FROM sb78.feed_partner_offers other WHERE other.id<>p.id AND strpos(other.card::text,a.id)>0)
    OR EXISTS(SELECT 1 FROM sb78.place_catalog c WHERE strpos(c.card::text,a.id)>0)
    OR EXISTS(SELECT 1 FROM sb78.city_public_catalog c WHERE strpos(c.card::text,a.id)>0)
   )) THEN 'protected'
   WHEN p.ends_at>$2 THEN 'grace'
   WHEN NOT EXISTS(SELECT 1 FROM sb78.${confirmations} r
    WHERE r.campaign_id=p.id AND r.ends_at=p.ends_at AND r.manifest=m.manifest
     AND r.confirmed_at>=p.ends_at AND r.confirmed_at<=$1
     AND NOT EXISTS(SELECT 1 FROM sb78.${receipts} h WHERE h.confirmation_id=r.id)
   ) THEN 'awaiting_archive'
   ELSE 'review_candidate' END AS state
  FROM manifests m JOIN sb78.feed_partner_offers p ON p.id=m.campaign_id
 ) SELECT state,sum(count)::int AS count,COALESCE(sum(bytes),0)::bigint AS bytes FROM classified GROUP BY state`,[new Date(at),new Date(at-PARTNER_MEDIA_GRACE_DAYS*86400000)]);
 const states=Object.fromEntries(['protected','grace','awaiting_archive','review_candidate'].map(state=>[state,{count:0,bytes:0}]));
 for(const r of rows)states[r.state]={count:r.count,bytes:Number(r.bytes)};
 const totals=Object.values(states).reduce((a,r)=>({count:a.count+r.count,bytes:a.bytes+r.bytes}),{count:0,bytes:0});
 return {...totals,quotaBytes,graceDays:PARTNER_MEDIA_GRACE_DAYS,asOf:new Date(at).toISOString(),states,automaticDeletion:false};
}
