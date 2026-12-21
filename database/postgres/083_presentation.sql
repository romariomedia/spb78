BEGIN;
CREATE TABLE IF NOT EXISTS sb78.presentation (
 slot varchar(64) PRIMARY KEY CHECK(slot ~ '^(tour|guide|banner)[.][A-Za-z0-9]+$'),
 revision integer NOT NULL CHECK(revision>0),
 title varchar(80), body varchar(480), tag varchar(32),
 photo_id text CHECK(photo_id ~ '^[0-9a-f]{64}$'),
 CHECK ((title IS NULL AND body IS NULL AND tag IS NULL AND photo_id IS NULL) OR
        (title IS NOT NULL AND body IS NOT NULL))
);
REVOKE ALL ON sb78.presentation FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.presentation TO sb78_runtime;
COMMIT;
