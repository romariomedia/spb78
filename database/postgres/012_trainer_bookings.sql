BEGIN;
CREATE TABLE IF NOT EXISTS sb78.trainer_bookings (
 id varchar(64) PRIMARY KEY,
 version uuid NOT NULL,
 trainer_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 client_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 sport varchar(80) NOT NULL,
 hourly_rate integer NOT NULL CHECK(hourly_rate BETWEEN 1 AND 1000000),
 trainer_name varchar(120) NOT NULL,
 client_name varchar(120) NOT NULL,
 service_description text NOT NULL DEFAULT '',
 preferred_time varchar(200) NOT NULL,
 note varchar(600) NOT NULL DEFAULT '',
 status varchar(20) NOT NULL CHECK(status IN ('pending','accepted','rejected','cancelled')),
 chat_id varchar(180) REFERENCES sb78.chats(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL,
 UNIQUE(trainer_user_id,client_user_id),
 CHECK(trainer_user_id<>client_user_id)
);
CREATE INDEX IF NOT EXISTS trainer_bookings_client_idx ON sb78.trainer_bookings(client_user_id,id);
CREATE INDEX IF NOT EXISTS trainer_bookings_trainer_idx ON sb78.trainer_bookings(trainer_user_id,id);
CREATE TABLE IF NOT EXISTS sb78.trainer_booking_events (
 id uuid PRIMARY KEY,
 booking_id varchar(64) NOT NULL REFERENCES sb78.trainer_bookings(id) ON DELETE CASCADE,
 booking_version uuid NOT NULL,
 recipient_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 actor_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 status varchar(20) NOT NULL CHECK(status IN ('pending','accepted','rejected','cancelled')),
 created_at timestamptz NOT NULL,
 read_at timestamptz,
 UNIQUE(booking_id,booking_version,status)
);
CREATE INDEX IF NOT EXISTS trainer_booking_events_recipient_idx ON sb78.trainer_booking_events(recipient_user_id,created_at DESC,id DESC);
REVOKE ALL ON sb78.trainer_bookings,sb78.trainer_booking_events FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.trainer_bookings TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.trainer_booking_events TO sb78_runtime;
GRANT UPDATE(read_at) ON sb78.trainer_booking_events TO sb78_runtime;
COMMIT;
