BEGIN;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS city_message_id varchar(180) REFERENCES sb78.city_meeting_messages(id) ON DELETE CASCADE;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking','city_message'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind='direct_message' AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL) OR
 (kind='match' AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL AND city_message_id IS NULL) OR
 (kind='city_message' AND city_message_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_city_recipient_idx ON sb78.push_outbox(city_message_id,recipient_user_id) WHERE city_message_id IS NOT NULL;
COMMIT;
