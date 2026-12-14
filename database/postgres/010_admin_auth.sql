BEGIN;
CREATE TABLE IF NOT EXISTS sb78.admin_otp_state (
 email varchar(320) PRIMARY KEY,
 failed_attempts integer NOT NULL DEFAULT 0 CHECK(failed_attempts>=0),
 window_started_at timestamptz,
 locked_until timestamptz,
 challenge_id uuid,
 code_hash varchar(64),
 otp_attempts integer NOT NULL DEFAULT 0 CHECK(otp_attempts>=0),
 sent_at timestamptz,
 expires_at timestamptz,
 CHECK((challenge_id IS NULL AND code_hash IS NULL AND expires_at IS NULL) OR
       (challenge_id IS NOT NULL AND code_hash IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS sb78.admin_sessions (
 token_hash varchar(64) PRIMARY KEY,
 email varchar(320) NOT NULL,
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>issued_at)
);
CREATE INDEX IF NOT EXISTS admin_sessions_expiry_idx ON sb78.admin_sessions(expires_at);
REVOKE ALL ON sb78.admin_otp_state,sb78.admin_sessions FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.admin_otp_state TO sb78_runtime;
GRANT SELECT,INSERT,DELETE ON sb78.admin_sessions TO sb78_runtime;
COMMIT;
