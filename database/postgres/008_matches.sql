BEGIN;
CREATE TABLE IF NOT EXISTS sb78.match_likes (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 target_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,target_user_id),
 CHECK(user_id<>target_user_id)
);
CREATE TABLE IF NOT EXISTS sb78.match_pairs (
 first_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 second_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 active boolean NOT NULL DEFAULT true,
 version uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(first_user_id,second_user_id),
 CHECK(first_user_id COLLATE "C"<second_user_id COLLATE "C")
);
CREATE TABLE IF NOT EXISTS sb78.match_history (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 target_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 matched_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,target_user_id,matched_at),
 CHECK(user_id<>target_user_id)
);
CREATE INDEX IF NOT EXISTS match_history_window_idx ON sb78.match_history(user_id,matched_at DESC);
CREATE INDEX IF NOT EXISTS match_pairs_second_idx ON sb78.match_pairs(second_user_id) WHERE active;
REVOKE ALL ON sb78.match_likes,sb78.match_pairs,sb78.match_history FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,DELETE ON sb78.match_likes TO sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.match_pairs TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.match_history TO sb78_runtime;
ALTER TABLE sb78.notifications ALTER COLUMN request_id DROP NOT NULL;
ALTER TABLE sb78.notifications ADD COLUMN IF NOT EXISTS match_version uuid;
ALTER TABLE sb78.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE sb78.notifications ADD CONSTRAINT notifications_kind_check CHECK(kind IN ('friend_request','friend_accepted','match'));
ALTER TABLE sb78.notifications DROP CONSTRAINT IF EXISTS notifications_reference_check;
ALTER TABLE sb78.notifications ADD CONSTRAINT notifications_reference_check CHECK(
 (kind='match' AND match_version IS NOT NULL AND request_id IS NULL) OR
 (kind IN ('friend_request','friend_accepted') AND request_id IS NOT NULL AND match_version IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS notifications_match_version_idx ON sb78.notifications(recipient_user_id,match_version) WHERE kind='match';
ALTER TABLE sb78.push_outbox ALTER COLUMN message_id DROP NOT NULL;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS notification_id uuid REFERENCES sb78.notifications(id) ON DELETE CASCADE;
-- Do not downgrade constraints if a later migration already added booking events.
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='sb78' AND table_name='push_outbox' AND column_name='booking_event_id') THEN
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind='direct_message' AND message_id IS NOT NULL AND notification_id IS NULL) OR
 (kind='match' AND notification_id IS NOT NULL AND message_id IS NULL));
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_notification_idx ON sb78.push_outbox(notification_id) WHERE notification_id IS NOT NULL;
COMMIT;
