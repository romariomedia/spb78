BEGIN;
CREATE TABLE IF NOT EXISTS sb78.catalog_photo_assets (
 id varchar(64) PRIMARY KEY CHECK(id ~ '^[a-f0-9]{64}$'),
 bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 12 AND 524288),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 1600),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 1600),
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON sb78.catalog_photo_assets FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.catalog_photo_assets TO sb78_runtime;
COMMIT;
