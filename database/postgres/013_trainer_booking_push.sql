BEGIN;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS booking_event_id uuid REFERENCES sb78.trainer_booking_events(id) ON DELETE CASCADE;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind='direct_message' AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL) OR
 (kind='match' AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_booking_event_idx ON sb78.push_outbox(booking_event_id) WHERE booking_event_id IS NOT NULL;
COMMIT;
