BEGIN;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking','city_message','training_message','friend_request','friend_accepted'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind IN ('direct_message','training_message') AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL) OR
 (kind IN ('match','friend_request','friend_accepted') AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL AND city_message_id IS NULL) OR
 (kind='city_message' AND city_message_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL));
COMMIT;
