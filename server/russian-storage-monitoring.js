import {MAINTENANCE_JOBS} from './russian-maintenance-status.js';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const num=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw fail('ADMIN_STAGE_UNAVAILABLE',503);return n;};
export function createRussianStorageMonitoring({pool,requireAdmin}={}){
 return Object.freeze({async dashboard(token){
  const session=await requireAdmin(token);if(session?.authorized!==true||!session.email)throw fail('ADMIN_ACCESS_DENIED',403);
  // One snapshot; no object reads or storage enumeration, no cross-project sizes.
  const {rows:[r]}=await pool.query(`WITH media AS (
   SELECT cleanup_state, count(*)::bigint AS count,COALESCE(sum(bytes) FILTER(WHERE bytes>=0),0)::bigint AS bytes,
    count(*) FILTER(WHERE bytes IS NULL OR bytes<0)::bigint AS unknown,
    count(*) FILTER(WHERE cleanup_state='queued' AND cleanup_attempts>0)::bigint AS attempted,
    count(*) FILTER(WHERE cleanup_state='queued' AND cleanup_next_at<=statement_timestamp())::bigint AS due
   FROM sb78.media_assets WHERE provider='supabase_storage' GROUP BY cleanup_state
  ), groups AS (
   SELECT 'catalog' AS kind,count(*)::bigint AS count,COALESCE(sum(octet_length(bytes)),0)::bigint AS bytes FROM sb78.catalog_photo_assets
   UNION ALL SELECT 'campaign_image',count(*)::bigint,COALESCE(sum(octet_length(content)),0)::bigint FROM sb78.campaign_image_assets
   UNION ALL SELECT 'campaign_video',count(*)::bigint,COALESCE(sum(octet_length(content)),0)::bigint FROM sb78.campaign_video_assets
  ), event AS (
   SELECT COALESCE(sum(archived_events),0)::bigint AS archived,COALESCE(sum(deleted_posters),0)::bigint AS posters,COALESCE(sum(deleted_bytes),0)::bigint AS bytes,
    COALESCE(sum(detached_static_posters),0)::bigint AS static_detached FROM sb78.event_retention_daily
  ), feed AS (
   SELECT COALESCE(sum(posts),0)::bigint AS posts FROM sb78.feed_expired_daily
  ), retired_ads AS (
   SELECT COALESCE((SELECT sum(content_bytes) FROM sb78.campaign_image_retirement_receipts),0)::bigint AS images,
    COALESCE((SELECT sum(content_bytes) FROM sb78.campaign_video_retirement_receipts),0)::bigint AS videos
  )
  SELECT statement_timestamp() AS at,
   COALESCE((SELECT sum(pg_total_relation_size(c.oid)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sb78' AND c.relkind='r'),0)::bigint AS allocated,
   (SELECT jsonb_agg(groups ORDER BY kind) FROM groups) AS groups,
   COALESCE((SELECT jsonb_agg(media ORDER BY cleanup_state) FROM media),'[]'::jsonb) AS media,
   (SELECT row_to_json(event) FROM event) AS event,(SELECT row_to_json(feed) FROM feed) AS feed,(SELECT row_to_json(retired_ads) FROM retired_ads) AS ads,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('job',job,'status',status,'started',started_at,'finished',finished_at)) FROM sb78.maintenance_status),'[]'::jsonb) AS jobs`);
  if(!r)throw fail('ADMIN_STAGE_UNAVAILABLE',503);
  const external=['live','queued','deleted'].map(state=>{const x=r.media.find(m=>m.cleanup_state===state);return {state,count:num(x?.count??0),knownBytes:num(x?.bytes??0),unknownSize:num(x?.unknown??0),attempted:num(x?.attempted??0),due:num(x?.due??0)};});
  return {asOf:new Date(r.at).toISOString(),mode:'read_only',allocatedDatabaseBytes:num(r.allocated),vpsDiskBytes:null,
   groups:r.groups.map(x=>({kind:x.kind,count:num(x.count),bytes:num(x.bytes)})),external,
   retired:{events:num(r.event.archived),eventPosters:num(r.event.posters),eventBytes:num(r.event.bytes),staticDetached:num(r.event.static_detached),feedPosts:num(r.feed.posts),campaignImageBytes:num(r.ads.images),campaignVideoBytes:num(r.ads.videos)},
   jobs:MAINTENANCE_JOBS.map(job=>{const x=r.jobs.find(j=>j.job===job);return x?{job,status:x.status,startedAt:new Date(x.started).toISOString(),finishedAt:x.finished?new Date(x.finished).toISOString():null}:{job,status:'unknown',startedAt:null,finishedAt:null};})};
 }});
}
