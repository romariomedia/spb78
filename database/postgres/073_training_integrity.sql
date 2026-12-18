BEGIN;
CREATE TABLE IF NOT EXISTS sb78.training_integrity_signals (
 id uuid PRIMARY KEY,
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 training_id varchar(180) NOT NULL,
 kind text NOT NULL CHECK(kind IN ('location_conflict','repeated_solo','repeated_pair')),
 signal_day date NOT NULL,
 occurred_at timestamptz NOT NULL,
 evidence_count integer NOT NULL CHECK(evidence_count BETWEEN 1 AND 100),
 reviewed_at timestamptz,
 outcome text CHECK(outcome IN ('cleared','follow_up')),
 UNIQUE(user_id,kind,signal_day),
 CHECK(signal_day=(occurred_at AT TIME ZONE 'UTC')::date),
 CHECK((reviewed_at IS NULL AND outcome IS NULL) OR (reviewed_at IS NOT NULL AND reviewed_at>=occurred_at AND outcome IS NOT NULL)),
 CHECK(kind='location_conflict' OR evidence_count>=5)
);
CREATE INDEX IF NOT EXISTS training_integrity_recent_idx ON sb78.training_integrity_signals(occurred_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS training_integrity_user_kind_idx ON sb78.training_integrity_signals(user_id,kind,occurred_at DESC);
REVOKE ALL ON sb78.training_integrity_signals FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT(id,user_id,training_id,kind,signal_day,occurred_at,evidence_count),UPDATE(reviewed_at,outcome) ON sb78.training_integrity_signals TO sb78_runtime;
-- Narrow maintenance capability, not arbitrary signal deletion.
CREATE OR REPLACE FUNCTION sb78.purge_expired_training_integrity(batch_size integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE removed integer;
BEGIN
 IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'INTEGRITY_RETENTION_INVALID_LIMIT' USING ERRCODE='22023';
 END IF;
 WITH candidates AS (
  SELECT id FROM sb78.training_integrity_signals
   WHERE occurred_at<=statement_timestamp()-interval '30 days'
   ORDER BY occurred_at,id LIMIT batch_size FOR UPDATE SKIP LOCKED
 ), gone AS (
  DELETE FROM sb78.training_integrity_signals s USING candidates c WHERE s.id=c.id RETURNING s.id
 )
 SELECT count(*)::integer INTO removed FROM gone;
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION sb78.purge_expired_training_integrity(integer) FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT EXECUTE ON FUNCTION sb78.purge_expired_training_integrity(integer) TO sb78_runtime;
COMMIT;
