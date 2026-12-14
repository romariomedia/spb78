BEGIN;
CREATE TABLE IF NOT EXISTS sb78.feed_expired_daily (
 day date PRIMARY KEY,
 posts bigint NOT NULL DEFAULT 0 CHECK(posts>=0),
 image_posts bigint NOT NULL DEFAULT 0 CHECK(image_posts>=0),
 video_posts bigint NOT NULL DEFAULT 0 CHECK(video_posts>=0),
 likes bigint NOT NULL DEFAULT 0 CHECK(likes>=0),
 comments bigint NOT NULL DEFAULT 0 CHECK(comments>=0)
);
REVOKE ALL ON sb78.feed_expired_daily FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.feed_expired_daily TO sb78_runtime;
CREATE INDEX IF NOT EXISTS feed_retention_created_idx ON sb78.feed_posts(created_at,id);
COMMIT;
