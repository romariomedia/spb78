BEGIN;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS event_catalog_kind text;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS event_catalog_id varchar(180);
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_event_catalog_fk;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_event_catalog_fk FOREIGN KEY(event_catalog_kind,event_catalog_id) REFERENCES sb78.city_public_catalog(kind,id) ON DELETE CASCADE;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking','city_message','training_message','friend_request','friend_accepted','training_new','training_changed','training_cancelled','event_new'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (kind IN ('direct_message','training_message') AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind IN ('match','friend_request','friend_accepted') AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind='city_message' AND city_message_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind='training_new' AND training_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind IN ('training_changed','training_cancelled') AND training_id IS NOT NULL AND training_revision IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL) OR
 (kind='event_new' AND event_catalog_kind IS NOT NULL AND event_catalog_kind='event' AND event_catalog_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_city_event_discovery_idx ON sb78.push_outbox(recipient_user_id,event_catalog_id) WHERE kind='event_new';
CREATE INDEX IF NOT EXISTS push_outbox_city_event_daily_idx ON sb78.push_outbox(recipient_user_id,created_at) WHERE kind='event_new';
COMMIT;
