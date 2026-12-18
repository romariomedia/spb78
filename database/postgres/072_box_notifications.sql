BEGIN;
CREATE TABLE IF NOT EXISTS sb78.box_notifications (
 id uuid PRIMARY KEY,
 stock_id uuid NOT NULL REFERENCES sb78.box_claims(stock_id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('assigned','expiring','expired','support_answered','received','reported')),
 revision integer NOT NULL CHECK(revision>=0),
 created_at timestamptz NOT NULL,
 visible_at timestamptz NOT NULL CHECK(visible_at>=created_at),
 read_at timestamptz,
 UNIQUE(stock_id,kind,revision)
);
CREATE INDEX IF NOT EXISTS box_notifications_stock_visible_idx ON sb78.box_notifications(stock_id,visible_at DESC);
REVOKE ALL ON sb78.box_notifications FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE(read_at) ON sb78.box_notifications TO sb78_runtime;
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS box_notification_id uuid REFERENCES sb78.box_notifications(id) ON DELETE CASCADE;
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_kind_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_kind_check CHECK(kind IN ('direct_message','match','trainer_booking','city_message','training_message','friend_request','friend_accepted','training_new','training_changed','training_cancelled','event_new','event_changed','event_cancelled','box_reward'));
ALTER TABLE sb78.push_outbox DROP CONSTRAINT IF EXISTS push_outbox_reference_check;
ALTER TABLE sb78.push_outbox ADD CONSTRAINT push_outbox_reference_check CHECK(
 (box_notification_id IS NULL AND (
 (kind IN ('direct_message','training_message') AND message_id IS NOT NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind IN ('match','friend_request','friend_accepted') AND notification_id IS NOT NULL AND message_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind='trainer_booking' AND booking_event_id IS NOT NULL AND notification_id IS NULL AND message_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind='city_message' AND city_message_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind='training_new' AND training_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind IN ('training_changed','training_cancelled') AND training_id IS NOT NULL AND training_revision IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL) OR
 (kind='event_new' AND event_catalog_kind IS NOT NULL AND event_catalog_kind='event' AND event_catalog_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_revision IS NULL) OR
 (kind IN ('event_changed','event_cancelled') AND event_catalog_kind IS NOT NULL AND event_catalog_kind='event' AND event_catalog_id IS NOT NULL AND event_revision IS NOT NULL AND event_revision>0 AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL))) OR
 (kind='box_reward' AND box_notification_id IS NOT NULL AND message_id IS NULL AND notification_id IS NULL AND booking_event_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_revision IS NULL AND event_catalog_kind IS NULL AND event_catalog_id IS NULL AND event_revision IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS push_outbox_box_notification_idx ON sb78.push_outbox(box_notification_id) WHERE box_notification_id IS NOT NULL;
COMMIT;
