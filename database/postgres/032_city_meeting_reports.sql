BEGIN;
ALTER TABLE sb78.chat_reports ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'direct' CHECK(source IN ('direct','city'));
ALTER TABLE sb78.chat_reports ADD COLUMN IF NOT EXISTS city_meeting_id varchar(180);
ALTER TABLE sb78.chat_reports ADD COLUMN IF NOT EXISTS city_message_id varchar(180);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='sb78.chat_reports'::regclass AND conname='chat_reports_city_source_check') THEN
  ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_city_source_check CHECK ((source='direct' AND city_meeting_id IS NULL AND city_message_id IS NULL) OR (source='city' AND chat_id IS NULL AND city_meeting_id IS NOT NULL AND city_message_id IS NOT NULL));
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS chat_reports_city_message_idx ON sb78.chat_reports(city_message_id) WHERE source='city';
COMMIT;
