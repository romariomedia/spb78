BEGIN;
ALTER TABLE sb78.city_meeting_messages ADD COLUMN IF NOT EXISTS message_seq bigint GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX IF NOT EXISTS city_meeting_message_seq_idx ON sb78.city_meeting_messages(meeting_id,message_seq);
ALTER TABLE sb78.city_meeting_members ADD COLUMN IF NOT EXISTS last_read_seq bigint NOT NULL DEFAULT 0 CHECK(last_read_seq>=0);
CREATE INDEX IF NOT EXISTS city_meeting_member_inbox_idx ON sb78.city_meeting_members(user_id,meeting_id) WHERE joined;
GRANT USAGE ON SEQUENCE sb78.city_meeting_messages_message_seq_seq TO sb78_runtime;
COMMIT;
