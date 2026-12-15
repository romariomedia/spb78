export const CITY_EVENT_RETENTION_DAYS=7;
export function createRussianCityEventRetention({pool}={}){
 if(!pool)throw Error('EVENT_RETENTION_CONFIG_INVALID');
 const size=n=>{if(!Number.isInteger(n)||n<1||n>50)throw Error('EVENT_RETENTION_INVALID_LIMIT');return n;};
 return Object.freeze({
  async preview(limit=50){
   const {rows:[r]}=await pool.query(`WITH due AS (
    SELECT c.id FROM sb78.city_public_catalog c WHERE c.kind='event' AND c.event_media_retired_at IS NULL
    AND c.card->'retentionHold' IS DISTINCT FROM 'true'::jsonb
    AND ((c.published AND NOT c.archived AND c.starts_at<=statement_timestamp()-interval '7 days 6 hours')
    OR (c.archived AND NOT c.published AND c.card->>'eventStatus'='cancelled' AND c.updated_at<=statement_timestamp()-interval '7 days'))
    ORDER BY c.starts_at,c.id LIMIT $1
   ), unreferenced AS (
    SELECT a.id,octet_length(a.bytes) AS bytes FROM sb78.event_poster_candidates q JOIN sb78.catalog_photo_assets a ON a.id=q.asset_id
    WHERE q.last_touched_at<=statement_timestamp()-interval '7 days' AND a.partner_owner_user_id IS NULL
    AND NOT EXISTS(SELECT 1 FROM sb78.city_public_catalog c WHERE strpos(c.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
    AND NOT EXISTS(SELECT 1 FROM sb78.place_catalog c WHERE strpos(c.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
    AND NOT EXISTS(SELECT 1 FROM sb78.feed_partner_offers p WHERE strpos(p.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
    ORDER BY q.last_touched_at,a.id LIMIT $1
   ) SELECT (SELECT count(*)::int FROM due) AS due,(SELECT count(*)::int FROM unreferenced) AS posters,
    (SELECT COALESCE(sum(bytes),0)::bigint FROM unreferenced) AS bytes,
    (SELECT count(*)::int FROM sb78.event_static_poster_review) AS static_review`,[size(limit)]);
   return {dryRun:true,retentionDays:CITY_EVENT_RETENTION_DAYS,eventsDueInBatch:r.due,alreadyUnreferencedPostersInBatch:r.posters,alreadyUnreferencedBytesInBatch:Number(r.bytes),staticPosterReviewRecords:r.static_review};
  },
  async runBatch(limit=50){
   const {rows:[r]}=await pool.query('SELECT * FROM sb78.retire_city_event_media($1)',[size(limit)]);
   return {archivedEvents:r.archived_events,staticPostersDetached:r.detached_static_posters,postersDeleted:r.deleted_posters,bytesDeleted:Number(r.deleted_bytes),busy:r.busy};
  }
 });
}
