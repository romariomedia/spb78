BEGIN;
CREATE TABLE IF NOT EXISTS sb78.push_devices (
 token_hash char(64) PRIMARY KEY,
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 token_ciphertext text NOT NULL,
 platform varchar(16) NOT NULL CHECK(platform IN ('android','web','ios')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON sb78.push_devices(user_id) WHERE revoked_at IS NULL;
REVOKE ALL ON sb78.push_devices FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.push_devices TO sb78_runtime;
COMMIT;
