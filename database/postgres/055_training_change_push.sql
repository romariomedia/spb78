BEGIN;
ALTER TABLE sb78.trainings ADD COLUMN IF NOT EXISTS push_revision uuid;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS training_revision uuid;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking','city_message','training_message','friend_request','friend_accepted','training_new','training_changed','training_cancelled'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind IN ('direct_message','training_message') AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL) OR
 (kind IN ('match','friend_request','friend_accepted') AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL) OR
 (kind='city_message' AND city_message_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND training_id IS NULL AND training_revision IS NULL) OR
 (kind='training_new' AND training_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_revision IS NULL) OR
 (kind IN ('training_changed','training_cancelled') AND training_id IS NOT NULL AND training_revision IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_training_revision_idx ON sb78.push_outbox(recipient_user_id,training_id,training_revision) WHERE kind IN ('training_changed','training_cancelled');
COMMIT;
