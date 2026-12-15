BEGIN;
CREATE TABLE IF NOT EXISTS sb78.stories (
 id varchar(64) PRIMARY KEY,
 author_user_id varchar(128) NOT NULL REFERENCES sb78.users(id),
 media_asset_id uuid NOT NULL UNIQUE REFERENCES sb78.media_assets(id),
 caption varchar(240) NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at=created_at+interval '24 hours'),
 removed_at timestamptz
);
CREATE INDEX IF NOT EXISTS stories_expiry_idx ON sb78.stories(expires_at);
REVOKE ALL ON sb78.stories FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON sb78.stories TO sb78_runtime;
COMMIT;
