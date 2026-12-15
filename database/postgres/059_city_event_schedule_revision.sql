BEGIN;
-- Content edits must not invalidate an outstanding schedule/cancellation push.
ALTER TABLE sb78.city_public_catalog ADD COLUMN IF NOT EXISTS event_schedule_revision integer CHECK(event_schedule_revision>0);
UPDATE sb78.city_public_catalog SET event_schedule_revision=revision WHERE kind='event' AND event_schedule_revision IS NULL;
COMMIT;
