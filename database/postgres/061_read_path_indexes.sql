BEGIN;
-- Match the existing home feed order and city predicate. No application role
-- privilege changes or production DDL execution in this change.
CREATE INDEX IF NOT EXISTS trainings_city_home_idx
 ON sb78.trainings ((source_payload->>'cityId'),starts_at,id)
 WHERE status='active' AND (organizer_type<>'official' OR source_payload->>'officialStatus'='published');
-- Start a personal archive from the viewer's joined memberships, not all
-- historical training rows in the city.
CREATE INDEX IF NOT EXISTS training_members_joined_user_idx
 ON sb78.training_members(user_id,training_id) WHERE status='joined';
-- Time-first access path for narrow event windows; the existing ID-first
-- catalogue index remains available to the planner for pagination.
CREATE INDEX IF NOT EXISTS city_public_events_window_idx
 ON sb78.city_public_catalog(city,starts_at,id)
 WHERE kind='event' AND published AND NOT archived;
COMMIT;
