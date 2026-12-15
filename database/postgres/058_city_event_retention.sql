BEGIN;
-- Only event-linked media is eligible; shared catalogue storage keeps its
-- existing least-privilege boundary (no general DELETE for the runtime).
ALTER TABLE sb78.city_public_catalog ADD COLUMN IF NOT EXISTS event_media_retired_at timestamptz;
CREATE TABLE IF NOT EXISTS sb78.event_poster_candidates (
 asset_id varchar(64) PRIMARY KEY REFERENCES sb78.catalog_photo_assets(id) ON DELETE CASCADE,
 last_touched_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS sb78.event_static_poster_review (
 event_id varchar(180) PRIMARY KEY,
 path text NOT NULL CHECK(path LIKE '/catalog-photos/events/%'),
 detached_at timestamptz NOT NULL
);
REVOKE ALL ON sb78.event_static_poster_review FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT ON sb78.event_static_poster_review TO sb78_runtime;
CREATE TABLE IF NOT EXISTS sb78.event_retention_daily (
 day date PRIMARY KEY,
 archived_events bigint NOT NULL DEFAULT 0 CHECK(archived_events>=0),
 detached_static_posters bigint NOT NULL DEFAULT 0 CHECK(detached_static_posters>=0),
 deleted_posters bigint NOT NULL DEFAULT 0 CHECK(deleted_posters>=0),
 deleted_bytes bigint NOT NULL DEFAULT 0 CHECK(deleted_bytes>=0)
);
REVOKE ALL ON sb78.event_poster_candidates,sb78.event_retention_daily FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.event_poster_candidates TO sb78_runtime;
GRANT UPDATE(last_touched_at) ON sb78.event_poster_candidates TO sb78_runtime;
GRANT SELECT ON sb78.event_retention_daily TO sb78_runtime;
CREATE INDEX IF NOT EXISTS city_event_retention_due_idx ON sb78.city_public_catalog(starts_at,id) WHERE kind='event' AND published AND NOT archived AND event_media_retired_at IS NULL;
CREATE INDEX IF NOT EXISTS city_event_retention_cancelled_idx ON sb78.city_public_catalog(updated_at,id) WHERE kind='event' AND archived AND NOT published AND event_media_retired_at IS NULL;
CREATE INDEX IF NOT EXISTS event_poster_candidate_age_idx ON sb78.event_poster_candidates(last_touched_at,asset_id);
-- Backfill only assets actually referenced by reviewed event cards. Never
-- enrol arbitrary old catalogue uploads or partner-owned photos.
INSERT INTO sb78.event_poster_candidates(asset_id)
SELECT DISTINCT a.id FROM sb78.city_public_catalog c JOIN sb78.catalog_photo_assets a
 ON c.card->>'photo'='/catalog-photos/asset-'||a.id||'.webp'
WHERE c.kind='event' AND a.partner_owner_user_id IS NULL ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION sb78.retire_city_event_media(batch_size integer)
RETURNS TABLE(archived_events integer,detached_static_posters integer,deleted_posters integer,deleted_bytes bigint,busy boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE at_time timestamptz:=statement_timestamp(); n integer:=0; statics integer:=0; photos integer:=0; bytes bigint:=0;
BEGIN
 IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'EVENT_RETENTION_INVALID_LIMIT' USING ERRCODE='22023'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtext('catalog-photo-upload')) THEN
  RETURN QUERY SELECT 0,0,0,0::bigint,true; RETURN;
 END IF;
 -- Avoid blocking interactive requests. Catalogue writers lock rows before
 -- asset checks, so EXCLUSIVE blocks their ROW SHARE and write locks as well.
 -- Ordinary SELECTs remain available. No filesystem paths are deleted.
 BEGIN
  LOCK TABLE sb78.feed_partner_offers,sb78.place_catalog,sb78.city_public_catalog IN EXCLUSIVE MODE NOWAIT;
 EXCEPTION WHEN lock_not_available THEN
  RETURN QUERY SELECT 0,0,0,0::bigint,true; RETURN;
 END;
 WITH selected AS MATERIALIZED (
  SELECT c.id,c.card,c.published,c.archived FROM sb78.city_public_catalog c
  WHERE c.kind='event' AND c.event_media_retired_at IS NULL
   AND c.card->'retentionHold' IS DISTINCT FROM 'true'::jsonb
   AND ((c.published AND NOT c.archived AND c.starts_at<=at_time-interval '7 days 6 hours')
    OR (c.archived AND NOT c.published AND c.card->>'eventStatus'='cancelled' AND c.updated_at<=at_time-interval '7 days'))
  ORDER BY c.starts_at,c.id LIMIT batch_size
 ), enrolled AS (
  INSERT INTO sb78.event_poster_candidates(asset_id)
  SELECT DISTINCT a.id FROM selected s JOIN sb78.catalog_photo_assets a ON s.card->>'photo'='/catalog-photos/asset-'||a.id||'.webp'
  WHERE a.partner_owner_user_id IS NULL ON CONFLICT DO NOTHING RETURNING asset_id
 ), static_review AS (
  INSERT INTO sb78.event_static_poster_review(event_id,path,detached_at)
  SELECT s.id,s.card->>'photo',at_time FROM selected s
  WHERE s.card->>'photo' LIKE '/catalog-photos/events/%'
  ON CONFLICT DO NOTHING
 ), retired AS (
  UPDATE sb78.city_public_catalog c SET published=false,archived=true,
   card=(c.card - 'photos')||jsonb_build_object('eventStatus',CASE WHEN s.archived THEN 'cancelled' ELSE 'completed' END,'photo','','ticketUrl','','organizerUrl',''),
   revision=c.revision+1,updated_at=at_time,event_media_retired_at=at_time
  FROM selected s WHERE c.kind='event' AND c.id=s.id RETURNING s.card->>'photo' AS old_photo
 )
 SELECT count(*)::int,count(*) FILTER(WHERE old_photo LIKE '/catalog-photos/events/%')::int INTO n,statics FROM retired;
 -- The catalogue update is visible to the following statement. A referenced
 -- asset is protected even by a draft, archive or hidden partner offer.
 WITH candidates AS MATERIALIZED (
  SELECT a.id FROM sb78.event_poster_candidates q JOIN sb78.catalog_photo_assets a ON a.id=q.asset_id
  WHERE q.last_touched_at<=at_time-interval '7 days' AND a.partner_owner_user_id IS NULL
   AND NOT EXISTS(SELECT 1 FROM sb78.city_public_catalog c WHERE strpos(c.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
   AND NOT EXISTS(SELECT 1 FROM sb78.place_catalog c WHERE strpos(c.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
   AND NOT EXISTS(SELECT 1 FROM sb78.feed_partner_offers p WHERE strpos(p.card::text,'/catalog-photos/asset-'||a.id||'.webp')>0)
  ORDER BY q.last_touched_at,a.id LIMIT batch_size FOR UPDATE OF a SKIP LOCKED
 ), gone AS (
  DELETE FROM sb78.catalog_photo_assets a USING candidates c WHERE a.id=c.id AND a.partner_owner_user_id IS NULL RETURNING octet_length(a.bytes) AS size
 )
 SELECT count(*)::int,COALESCE(sum(size),0)::bigint INTO photos,bytes FROM gone;
 IF n>0 OR photos>0 THEN
  INSERT INTO sb78.event_retention_daily(day,archived_events,detached_static_posters,deleted_posters,deleted_bytes)
  VALUES((at_time AT TIME ZONE 'Europe/Moscow')::date,n,statics,photos,bytes)
  ON CONFLICT(day) DO UPDATE SET archived_events=sb78.event_retention_daily.archived_events+EXCLUDED.archived_events,
   detached_static_posters=sb78.event_retention_daily.detached_static_posters+EXCLUDED.detached_static_posters,
   deleted_posters=sb78.event_retention_daily.deleted_posters+EXCLUDED.deleted_posters,
   deleted_bytes=sb78.event_retention_daily.deleted_bytes+EXCLUDED.deleted_bytes;
 END IF;
 RETURN QUERY SELECT n,statics,photos,bytes,false;
END $$;
REVOKE ALL ON FUNCTION sb78.retire_city_event_media(integer) FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT EXECUTE ON FUNCTION sb78.retire_city_event_media(integer) TO sb78_runtime;
COMMIT;
