BEGIN;
CREATE TABLE IF NOT EXISTS sb78.campaign_video_archive_confirmations (
 id uuid PRIMARY KEY,
 campaign_id varchar(180) NOT NULL REFERENCES sb78.feed_partner_offers(id),
 ends_at timestamptz NOT NULL,
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='array' AND jsonb_array_length(manifest) BETWEEN 1 AND 2),
 archive_reference varchar(300) NOT NULL CHECK(char_length(archive_reference) BETWEEN 5 AND 300),
 confirmed_by varchar(320) NOT NULL,
 confirmed_at timestamptz NOT NULL,
 UNIQUE(campaign_id,ends_at,manifest)
);
REVOKE ALL ON sb78.campaign_video_archive_confirmations FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.campaign_video_archive_confirmations TO sb78_runtime;
COMMIT;
