-- Disposable integration test; no production data.
BEGIN;
INSERT INTO sb78.feed_partner_offers(id,card,published,starts_at,ends_at)
SELECT id,card,true,statement_timestamp()-interval '20 days',statement_timestamp()-interval '10 days'
FROM (VALUES ('ci-retire-ready','{}'::jsonb),('ci-retire-held','{"retentionHold":true}'::jsonb),('ci-retire-shared','{}'::jsonb),('ci-retire-unconfirmed','{}'::jsonb)) AS v(id,card);
INSERT INTO sb78.campaign_image_assets(id,campaign_id,sha256,content,width,height)
SELECT repeat(v.hex,64),v.cid,a.sha256,a.content,a.width,a.height
FROM (VALUES ('a','ci-retire-ready'),('b','ci-retire-held'),('c','ci-retire-shared'),('d','ci-retire-unconfirmed')) v(hex,cid)
CROSS JOIN LATERAL (SELECT sha256,content,width,height FROM sb78.campaign_image_assets WHERE campaign_id='ci-partner-valid' LIMIT 1) a;
INSERT INTO sb78.feed_partner_offers(id,card,published,starts_at,ends_at)
VALUES ('ci-retire-reference',jsonb_build_object('coverUrl','/campaign-images/ci-retire-shared/'||repeat('c',64)||'.webp'),false,statement_timestamp(),statement_timestamp()+interval '10 days');
INSERT INTO sb78.campaign_archive_confirmations(id,campaign_id,ends_at,manifest,archive_reference,confirmed_by,confirmed_at)
SELECT gen_random_uuid(),p.id,p.ends_at,jsonb_agg(jsonb_build_object('id',a.id,'sha256',a.sha256,'bytes',octet_length(a.content),'isCover',a.is_cover) ORDER BY a.id),'synthetic-external-copy','fixture@example.test',statement_timestamp()-interval '1 day'
FROM sb78.feed_partner_offers p JOIN sb78.campaign_image_assets a ON a.campaign_id=p.id
WHERE p.id IN ('ci-retire-ready','ci-retire-held','ci-retire-shared') GROUP BY p.id,p.ends_at;
SET LOCAL ROLE sb78_runtime;
DO $$
DECLARE result record; n integer;
BEGIN
 SELECT * INTO result FROM sb78.retire_archived_campaign_images(1);
 IF result.campaign_id IS DISTINCT FROM 'ci-retire-ready' OR result.image_count IS DISTINCT FROM 1 OR result.content_bytes<=0 THEN RAISE EXCEPTION 'Unexpected retirement result'; END IF;
 SELECT count(*) INTO n FROM sb78.retire_archived_campaign_images(5);
 IF n<>0 THEN RAISE EXCEPTION 'Protected or already retired campaign selected'; END IF;
 IF (SELECT count(*) FROM sb78.campaign_image_assets WHERE campaign_id LIKE 'ci-retire-%')<>3 THEN RAISE EXCEPTION 'Protected image missing'; END IF;
 IF (SELECT count(*) FROM sb78.feed_partner_offers WHERE id LIKE 'ci-retire-%')<>5 OR (SELECT count(*) FROM sb78.campaign_archive_confirmations WHERE campaign_id LIKE 'ci-retire-%')<>3 OR (SELECT count(*) FROM sb78.campaign_image_retirement_receipts WHERE campaign_id='ci-retire-ready')<>1 THEN RAISE EXCEPTION 'Campaign history missing'; END IF;
 BEGIN
  PERFORM sb78.retire_archived_campaign_images(6);
  RAISE EXCEPTION 'Invalid limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
END $$;
RESET ROLE;
ROLLBACK;
