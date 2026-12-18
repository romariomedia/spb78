BEGIN;
-- One short-lived challenge per account; hashes only, no location or bearer token.
CREATE TABLE IF NOT EXISTS sb78.training_checkin_challenges (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 training_id varchar(180) NOT NULL,
 session_digest text NOT NULL CHECK(session_digest ~ '^[0-9a-f]{64}$'),
 token_digest text NOT NULL CHECK(token_digest ~ '^[0-9a-f]{64}$'),
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at=issued_at+interval '90 seconds'),
 consumed_at timestamptz CHECK(consumed_at>=issued_at AND consumed_at<expires_at)
);
CREATE INDEX IF NOT EXISTS training_checkin_expiry_idx ON sb78.training_checkin_challenges(expires_at);
REVOKE ALL ON sb78.training_checkin_challenges FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE(training_id,session_digest,token_digest,issued_at,expires_at,consumed_at) ON sb78.training_checkin_challenges TO sb78_runtime;
CREATE OR REPLACE FUNCTION sb78.purge_expired_training_checkin_challenges(batch_size integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE removed integer;
BEGIN
 IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'CHECKIN_RETENTION_INVALID_LIMIT' USING ERRCODE='22023';
 END IF;
 WITH candidates AS (
  SELECT user_id FROM sb78.training_checkin_challenges WHERE expires_at<=statement_timestamp()
  ORDER BY expires_at,user_id LIMIT batch_size FOR UPDATE SKIP LOCKED
 ), gone AS (
  DELETE FROM sb78.training_checkin_challenges c USING candidates k WHERE c.user_id=k.user_id RETURNING c.user_id
 )
 SELECT count(*)::integer INTO removed FROM gone;
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION sb78.purge_expired_training_checkin_challenges(integer) FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT EXECUTE ON FUNCTION sb78.purge_expired_training_checkin_challenges(integer) TO sb78_runtime;
COMMIT;
