BEGIN;
ALTER TABLE sb78.city_meeting_messages ADD COLUMN IF NOT EXISTS moderation_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE sb78.city_meeting_messages ADD COLUMN IF NOT EXISTS moderation_revision integer NOT NULL DEFAULT 1 CHECK(moderation_revision>0);
GRANT UPDATE(moderation_hidden,moderation_revision) ON sb78.city_meeting_messages TO sb78_runtime;
COMMIT;
