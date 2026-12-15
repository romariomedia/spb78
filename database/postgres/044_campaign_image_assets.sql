BEGIN;
CREATE TABLE IF NOT EXISTS sb78.campaign_image_assets (
 id varchar(64) PRIMARY KEY CHECK(id ~ '^[a-f0-9]{64}$'),
 campaign_id varchar(180) NOT NULL REFERENCES sb78.feed_partner_offers(id),
 sha256 varchar(64) NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 12 AND 524288),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 1600),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 1600),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(campaign_id,sha256)
);
CREATE INDEX IF NOT EXISTS campaign_image_assets_campaign_idx ON sb78.campaign_image_assets(campaign_id);
REVOKE ALL ON sb78.campaign_image_assets FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.campaign_image_assets TO sb78_runtime;
COMMIT;
