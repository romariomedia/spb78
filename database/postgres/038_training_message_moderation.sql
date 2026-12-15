BEGIN;
ALTER TABLE sb78.chat_messages ADD COLUMN IF NOT EXISTS moderation_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE sb78.chat_messages ADD COLUMN IF NOT EXISTS moderation_revision integer NOT NULL DEFAULT 1 CHECK(moderation_revision>0);
ALTER TABLE sb78.chat_reports ADD COLUMN IF NOT EXISTS training_id varchar(180);
ALTER TABLE sb78.chat_reports ADD COLUMN IF NOT EXISTS training_message_id varchar(180);
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_source_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_source_check CHECK(source IN ('direct','city','training'));
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_city_source_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_city_source_check CHECK(
 (source='direct' AND city_meeting_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_message_id IS NULL) OR
 (source='city' AND chat_id IS NULL AND city_meeting_id IS NOT NULL AND city_message_id IS NOT NULL AND training_id IS NULL AND training_message_id IS NULL) OR
 (source='training' AND city_meeting_id IS NULL AND city_message_id IS NULL AND training_id IS NOT NULL AND training_message_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS chat_reports_training_message_idx ON sb78.chat_reports(training_message_id) WHERE source='training';
CREATE INDEX IF NOT EXISTS chat_messages_training_sender_time_idx ON sb78.chat_messages(sender_user_id,created_at) WHERE id LIKE 'msg_%';
COMMIT;
