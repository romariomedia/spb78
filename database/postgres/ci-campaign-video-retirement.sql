-- Disposable database only. All synthetic changes are rolled back.
BEGIN;
INSERT INTO sb78.feed_partner_offers(id,card,published,starts_at,ends_at)
SELECT id,card,published,statement_timestamp()-interval '30 days',statement_timestamp()+make_interval(days=>days)
FROM (VALUES
 ('ci-video-retire-ready','{}'::jsonb,true,-10),
 ('ci-video-retire-held','{"retentionHold":true}'::jsonb,true,-10),
 ('ci-video-retire-shared','{}'::jsonb,true,-10),
 ('ci-video-retire-unconfirmed','{}'::jsonb,true,-10),
 ('ci-video-retire-grace','{}'::jsonb,true,-3),
 ('ci-video-retire-active','{}'::jsonb,true,10),
 ('ci-video-retire-draft','{}'::jsonb,false,-10),
 ('ci-video-retire-stale','{}'::jsonb,true,-10)
) AS v(id,card,published,days);
INSERT INTO sb78.campaign_video_assets(id,campaign_id,sha256,content,is_selected)
SELECT repeat(v.hex,64),v.cid,a.sha256,a.content,true
FROM (VALUES ('a','ci-video-retire-ready'),('b','ci-video-retire-held'),('c','ci-video-retire-shared'),('d','ci-video-retire-unconfirmed'),('e','ci-video-retire-grace'),('f','ci-video-retire-active'),('1','ci-video-retire-draft'),('2','ci-video-retire-stale')) v(hex,cid)
CROSS JOIN LATERAL (SELECT sha256,content FROM sb78.campaign_video_assets WHERE campaign_id='ci-partner-valid' LIMIT 1) a;
INSERT INTO sb78.feed_partner_offers(id,card,published,starts_at,ends_at)
VALUES ('ci-video-retire-reference',jsonb_build_object('videoAssetId',repeat('c',64)),false,statement_timestamp(),statement_timestamp()+interval '10 days');
INSERT INTO sb78.campaign_video_archive_confirmations(id,campaign_id,ends_at,manifest,archive_reference,confirmed_by,confirmed_at)
SELECT gen_random_uuid(),p.id,p.ends_at,jsonb_agg(jsonb_build_object('id',a.id,'sha256',a.sha256,'bytes',octet_length(a.content),'isSelected',CASE WHEN p.id='ci-video-retire-stale' THEN false ELSE a.is_selected END) ORDER BY a.id),'synthetic-video-copy','fixture@example.test',statement_timestamp()-interval '1 day'
FROM sb78.feed_partner_offers p JOIN sb78.campaign_video_assets a ON a.campaign_id=p.id
WHERE p.id IN ('ci-video-retire-ready','ci-video-retire-held','ci-video-retire-shared','ci-video-retire-grace','ci-video-retire-draft','ci-video-retire-stale') GROUP BY p.id,p.ends_at;
SET LOCAL ROLE sb78_runtime;
DO $$
DECLARE result record; n integer;
BEGIN
 SELECT * INTO result FROM sb78.retire_archived_campaign_videos(1);
 IF result.campaign_id IS DISTINCT FROM 'ci-video-retire-ready' OR result.video_count IS DISTINCT FROM 1 OR result.content_bytes<=0 THEN RAISE EXCEPTION 'Unexpected video retirement result'; END IF;
 SELECT count(*) INTO n FROM sb78.retire_archived_campaign_videos(2);
 IF n<>0 THEN RAISE EXCEPTION 'Protected or already retired video selected'; END IF;
 IF (SELECT count(*) FROM sb78.campaign_video_assets WHERE campaign_id LIKE 'ci-video-retire-%')<>7 THEN RAISE EXCEPTION 'Protected video missing'; END IF;
 IF (SELECT count(*) FROM sb78.feed_partner_offers WHERE id LIKE 'ci-video-retire-%')<>9 OR (SELECT count(*) FROM sb78.campaign_video_archive_confirmations WHERE campaign_id LIKE 'ci-video-retire-%')<>6 OR (SELECT count(*) FROM sb78.campaign_video_retirement_receipts WHERE campaign_id='ci-video-retire-ready')<>1 THEN RAISE EXCEPTION 'Video campaign history missing'; END IF;
 BEGIN
  PERFORM sb78.retire_archived_campaign_videos(3);
  RAISE EXCEPTION 'Invalid video limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
END $$;
RESET ROLE;
ROLLBACK;
