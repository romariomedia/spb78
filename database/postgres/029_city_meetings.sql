BEGIN;
CREATE TABLE IF NOT EXISTS sb78.city_meetings (
 id varchar(180) PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('destination','rink','event')),
 catalog_id varchar(180) NOT NULL,
 owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE CASCADE,
 title varchar(180) NOT NULL,
 starts_at timestamptz NOT NULL,
 capacity integer NOT NULL CHECK(capacity BETWEEN 2 AND 100),
 gender_filter text NOT NULL DEFAULT 'any' CHECK(gender_filter IN ('any','male','female')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','cancelled')),
 details jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(details)='object'),
 fingerprint varchar(64),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(kind,catalog_id) REFERENCES sb78.city_public_catalog(kind,id),
 CHECK((kind='event')=(owner_user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS city_meeting_event_uq ON sb78.city_meetings(catalog_id) WHERE kind='event';
CREATE INDEX IF NOT EXISTS city_meeting_catalog_idx ON sb78.city_meetings(kind,catalog_id,starts_at,id);
CREATE INDEX IF NOT EXISTS city_meeting_owner_idx ON sb78.city_meetings(owner_user_id,created_at);
CREATE TABLE IF NOT EXISTS sb78.city_meeting_members (
 meeting_id varchar(180) REFERENCES sb78.city_meetings(id) ON DELETE CASCADE,
 user_id varchar(128) REFERENCES sb78.users(id) ON DELETE CASCADE,
 joined boolean NOT NULL DEFAULT true,
 PRIMARY KEY(meeting_id,user_id)
);
CREATE TABLE IF NOT EXISTS sb78.city_meeting_messages (
 id varchar(180) PRIMARY KEY,
 meeting_id varchar(180) NOT NULL REFERENCES sb78.city_meetings(id) ON DELETE CASCADE,
 sender_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 content text NOT NULL CHECK(length(content) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS city_meeting_history_idx ON sb78.city_meeting_messages(meeting_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS city_meeting_rate_idx ON sb78.city_meeting_messages(sender_user_id,created_at);
REVOKE ALL ON sb78.city_meetings,sb78.city_meeting_members,sb78.city_meeting_messages FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.city_meetings,sb78.city_meeting_members TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.city_meeting_messages TO sb78_runtime;
COMMIT;
