BEGIN;
ALTER TABLE sb78.users ADD COLUMN IF NOT EXISTS moderation_revision integer NOT NULL DEFAULT 1 CHECK(moderation_revision>0);
ALTER TABLE sb78.feed_posts ADD COLUMN IF NOT EXISTS moderation_revision integer NOT NULL DEFAULT 1 CHECK(moderation_revision>0);
CREATE INDEX IF NOT EXISTS users_moderation_status_idx ON sb78.users(status,id);
CREATE INDEX IF NOT EXISTS feed_moderation_status_idx ON sb78.feed_posts(status,id);
COMMIT;
