-- Stage-only social primitives; no legacy or production data import.
BEGIN;
CREATE TABLE IF NOT EXISTS sb78.feed_likes (
  post_id varchar(180) NOT NULL REFERENCES sb78.feed_posts(id) ON DELETE CASCADE,
  user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS sb78.public_consent_events (
  id uuid PRIMARY KEY,
  user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
  action varchar(16) NOT NULL CHECK(action IN ('grant','revoke')),
  version varchar(80) NOT NULL,
  groups jsonb NOT NULL,
  evidence jsonb NOT NULL,
  occurred_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS public_consent_events_user_idx ON sb78.public_consent_events(user_id,occurred_at DESC);
ALTER TABLE sb78.feed_comments ADD COLUMN IF NOT EXISTS publication_consent_version varchar(80);
ALTER TABLE sb78.feed_comments ADD COLUMN IF NOT EXISTS publication_consent_at timestamptz;
CREATE INDEX IF NOT EXISTS feed_comments_post_created_idx ON sb78.feed_comments(post_id,created_at,id);
REVOKE ALL ON sb78.feed_likes,sb78.public_consent_events FROM PUBLIC;
DO $$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
   EXECUTE format('REVOKE ALL ON sb78.feed_likes,sb78.public_consent_events FROM %I',r);
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON sb78.feed_likes,sb78.public_consent_events FROM sb78_runtime;
GRANT SELECT,INSERT,DELETE ON sb78.feed_likes TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.public_consent_events TO sb78_runtime;
COMMIT;
