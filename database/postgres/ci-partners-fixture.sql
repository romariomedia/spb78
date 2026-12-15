-- Synthetic partner cards for disposable PostgreSQL CI only.
WITH base AS (SELECT '{"name":"Synthetic partner","offerTitle":"Synthetic offer","description":"Test offer","isAdvertising":true,"advertiserName":"Synthetic advertiser","advertiserInn":"1234567890","erid":"test-erid","ordName":"Test ORD","ctaUrl":"https://example.test/offer","coverUrl":"/catalog-photos/partners/test.webp"}'::jsonb AS card)
INSERT INTO sb78.feed_partner_offers(id,card,published,priority,starts_at,ends_at)
SELECT v.id,base.card || v.patch,v.published,v.priority,v.starts_at::timestamptz,v.ends_at::timestamptz
FROM base CROSS JOIN (VALUES
 ('ci-partner-valid','{}'::jsonb,true,90,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-unsafe','{"ctaUrl":"http://example.test","coverUrl":"https://example.test/track.png"}',true,80,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-unmarked','{"erid":""}',true,100,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-future','{}',true,100,'2026-12-25T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-expired','{}',true,100,'2026-12-01T00:00:00Z','2026-12-20T12:00:00Z'),
 ('ci-partner-draft','{}',false,100,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-unreviewed','{"businessOwnerId":"synthetic"}',true,100,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z'),
 ('ci-partner-approved','{"businessOwnerId":"synthetic","reviewStatus":"approved","rulesVersion":"test","rulesAcceptedAt":"2026-12-01","moderationConfirmedAt":"2026-12-01","reportingConfirmedAt":"2026-12-01","adContractDate":"2026-12-01"}',true,70,'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z')
) AS v(id,patch,published,priority,starts_at,ends_at)
ON CONFLICT(id) DO NOTHING;
