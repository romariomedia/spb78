BEGIN;
CREATE TABLE IF NOT EXISTS sb78.campaign_video_retirement_receipts (
 campaign_id varchar(180) NOT NULL REFERENCES sb78.feed_partner_offers(id),
 confirmation_id uuid PRIMARY KEY REFERENCES sb78.campaign_video_archive_confirmations(id),
 retired_at timestamptz NOT NULL,
 video_count integer NOT NULL CHECK(video_count BETWEEN 1 AND 2),
 content_bytes bigint NOT NULL CHECK(content_bytes BETWEEN 16 AND 16777216)
);
REVOKE ALL ON sb78.campaign_video_retirement_receipts FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT ON sb78.campaign_video_retirement_receipts TO sb78_runtime;
-- The only permitted retirement operation is whole, archived, expired advertising-video sets.
-- No caller-supplied timestamp, path, table, object ID, or arbitrary query.
CREATE OR REPLACE FUNCTION sb78.retire_archived_campaign_videos(batch_size integer)
RETURNS TABLE(campaign_id varchar, video_count integer, content_bytes bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE candidate record; removed_count integer; removed_bytes bigint;
BEGIN
 IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 2 THEN
  RAISE EXCEPTION 'CAMPAIGN_RETIREMENT_INVALID_LIMIT' USING ERRCODE='22023';
 END IF;
 IF NOT pg_try_advisory_xact_lock(hashtext('sb78-feed-video-worker')) THEN RETURN; END IF;
 -- Stabilize all known catalogue references during this short, bounded operation.
 LOCK TABLE sb78.feed_partner_offers,sb78.place_catalog,sb78.city_public_catalog IN SHARE MODE;
 FOR candidate IN
  WITH manifests AS (
   SELECT a.campaign_id,
    jsonb_agg(jsonb_build_object('id',a.id,'sha256',a.sha256,'bytes',octet_length(a.content),'isSelected',a.is_selected) ORDER BY a.id) AS manifest,
    count(*)::integer AS n,sum(octet_length(a.content))::bigint AS bytes
   FROM sb78.campaign_video_assets a GROUP BY a.campaign_id
  )
  SELECT p.id AS cid,r.id AS rid,m.n,m.bytes
  FROM manifests m JOIN sb78.feed_partner_offers p ON p.id=m.campaign_id
  JOIN sb78.campaign_video_archive_confirmations r ON r.campaign_id=p.id AND r.ends_at=p.ends_at AND r.manifest=m.manifest
  WHERE p.published AND p.ends_at<=statement_timestamp()-interval '7 days'
   AND p.card->'retentionHold' IS DISTINCT FROM 'true'::jsonb
   AND r.confirmed_at>=p.ends_at AND r.confirmed_at<=statement_timestamp()
   AND NOT EXISTS(SELECT 1 FROM sb78.campaign_video_retirement_receipts h WHERE h.confirmation_id=r.id)
   AND NOT EXISTS (
    SELECT 1 FROM sb78.campaign_video_assets a
    WHERE a.campaign_id=p.id AND (
     EXISTS(SELECT 1 FROM sb78.feed_partner_offers other WHERE other.id<>p.id AND strpos(other.card::text,a.id)>0)
     OR EXISTS(SELECT 1 FROM sb78.place_catalog c WHERE strpos(c.card::text,a.id)>0)
     OR EXISTS(SELECT 1 FROM sb78.city_public_catalog c WHERE strpos(c.card::text,a.id)>0)
    )
   )
  ORDER BY p.ends_at,p.id LIMIT batch_size
 LOOP
  WITH gone AS (
   DELETE FROM sb78.campaign_video_assets a WHERE a.campaign_id=candidate.cid
   RETURNING octet_length(a.content) AS bytes
  ) SELECT count(*)::integer,COALESCE(sum(bytes),0)::bigint INTO removed_count,removed_bytes FROM gone;
  IF removed_count<>candidate.n OR removed_bytes<>candidate.bytes THEN RAISE EXCEPTION 'CAMPAIGN_RETIREMENT_SNAPSHOT_CHANGED'; END IF;
  INSERT INTO sb78.campaign_video_retirement_receipts(campaign_id,confirmation_id,retired_at,video_count,content_bytes)
   VALUES(candidate.cid,candidate.rid,statement_timestamp(),removed_count,removed_bytes);
  campaign_id:=candidate.cid;video_count:=removed_count;content_bytes:=removed_bytes;RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION sb78.retire_archived_campaign_videos(integer) FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT EXECUTE ON FUNCTION sb78.retire_archived_campaign_videos(integer) TO sb78_runtime;
COMMIT;
