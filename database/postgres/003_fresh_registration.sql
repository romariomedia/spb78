-- Fresh-start registration intentions. No passwords or old Firebase records.
BEGIN;
CREATE TABLE IF NOT EXISTS sb78.registration_intents (
  id uuid PRIMARY KEY,
  email_digest char(64) NOT NULL,
  display_name varchar(80) NOT NULL,
  gender varchar(32) NOT NULL CHECK(gender IN ('male','female')),
  city_id varchar(16) NOT NULL CHECK(city_id IN ('spb','khb')),
  legal_version varchar(80) NOT NULL,
  accepted_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK(expires_at>accepted_at),
  consumed_user_id varchar(128),
  consumed_at timestamptz,
  CHECK((consumed_user_id IS NULL)=(consumed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS registration_intents_expires_idx
 ON sb78.registration_intents(expires_at);
REVOKE ALL ON sb78.registration_intents FROM PUBLIC;
DO $$
DECLARE target_role text;
BEGIN
 FOREACH target_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=target_role) THEN
   EXECUTE format('REVOKE ALL ON sb78.registration_intents FROM %I',target_role);
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON sb78.registration_intents FROM sb78_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON sb78.registration_intents TO sb78_runtime;
COMMIT;
