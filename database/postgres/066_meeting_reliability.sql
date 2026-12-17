BEGIN;
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_source_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_source_check CHECK(source IN ('direct','city','training','meeting'));
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_reason_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_reason_check CHECK((source='meeting' AND reason='no_show') OR (source<>'meeting' AND reason IN ('unsafe','harassment','spam','fake','other')));
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_excerpt_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_excerpt_check CHECK(jsonb_typeof(excerpt)='array' AND ((source='meeting' AND jsonb_array_length(excerpt)=0) OR (source<>'meeting' AND jsonb_array_length(excerpt) BETWEEN 1 AND 5)));
ALTER TABLE sb78.chat_reports DROP CONSTRAINT IF EXISTS chat_reports_city_source_check;
ALTER TABLE sb78.chat_reports ADD CONSTRAINT chat_reports_city_source_check CHECK(
 (source IN ('direct','meeting') AND city_meeting_id IS NULL AND city_message_id IS NULL AND training_id IS NULL AND training_message_id IS NULL AND (source<>'meeting' OR chat_id IS NULL))
 OR (source='city' AND chat_id IS NULL AND city_meeting_id IS NOT NULL AND city_message_id IS NOT NULL AND training_id IS NULL AND training_message_id IS NULL)
 OR (source='training' AND city_meeting_id IS NULL AND city_message_id IS NULL AND training_id IS NOT NULL AND training_message_id IS NOT NULL));
CREATE TABLE IF NOT EXISTS sb78.match_meetings(
 id uuid PRIMARY KEY,
 match_version uuid NOT NULL,
 first_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 second_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 proposed_by varchar(128) NOT NULL,
 place jsonb NOT NULL,
 starts_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','confirmed','cancelled','completed','reported')),
 confirmed_at timestamptz,
 cancelled_by varchar(128),
 cancelled_at timestamptz,
 attendance varchar(128)[] NOT NULL DEFAULT '{}',
 report_id char(64) UNIQUE REFERENCES sb78.chat_reports(id) ON DELETE SET NULL,
 response varchar(500) NOT NULL DEFAULT '',
 appeal varchar(500) NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL,
 CHECK(first_user_id COLLATE "C"<second_user_id COLLATE "C"),
 CHECK(proposed_by IN (first_user_id,second_user_id)),
 CHECK(cancelled_by IS NULL OR cancelled_by IN (first_user_id,second_user_id))
);
CREATE INDEX IF NOT EXISTS match_meeting_first_idx ON sb78.match_meetings(first_user_id,starts_at DESC);
CREATE INDEX IF NOT EXISTS match_meeting_second_idx ON sb78.match_meetings(second_user_id,starts_at DESC);
CREATE TABLE IF NOT EXISTS sb78.meeting_violations(
 report_id char(64) PRIMARY KEY REFERENCES sb78.chat_reports(id) ON DELETE CASCADE,
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 confirmed_at timestamptz NOT NULL,
 level integer NOT NULL CHECK(level>=1),
 blocked_until timestamptz,
 revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS meeting_violations_user_idx ON sb78.meeting_violations(user_id,confirmed_at DESC) WHERE revoked_at IS NULL;
REVOKE ALL ON sb78.match_meetings,sb78.meeting_violations FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.match_meetings,sb78.meeting_violations TO sb78_runtime;
GRANT UPDATE(status,confirmed_at,cancelled_by,cancelled_at,attendance,report_id,response,appeal,updated_at) ON sb78.match_meetings TO sb78_runtime;
GRANT UPDATE(revoked_at) ON sb78.meeting_violations TO sb78_runtime;
COMMIT;
