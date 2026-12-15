BEGIN;
CREATE INDEX IF NOT EXISTS push_outbox_terminal_retention_idx ON sb78.push_outbox(expires_at,id) WHERE status IN ('sent','skipped','failed') AND lease_token IS NULL AND lease_until IS NULL;
-- Narrow capability: the runtime cannot delete arbitrary queue rows.
CREATE OR REPLACE FUNCTION sb78.purge_expired_push_jobs(batch_size integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE removed integer;
BEGIN
 IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'PUSH_RETENTION_INVALID_LIMIT' USING ERRCODE='22023';
 END IF;
 WITH candidates AS (
  SELECT id FROM sb78.push_outbox
  WHERE status IN ('sent','skipped','failed') AND lease_token IS NULL AND lease_until IS NULL
   AND expires_at <= statement_timestamp()-interval '30 days'
   AND next_attempt_at <= statement_timestamp()-interval '30 days'
  ORDER BY expires_at,id LIMIT batch_size FOR UPDATE SKIP LOCKED
 ), gone AS (
  DELETE FROM sb78.push_outbox q USING candidates c WHERE q.id=c.id RETURNING q.id
 )
 SELECT count(*)::integer INTO removed FROM gone;
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION sb78.purge_expired_push_jobs(integer) FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT EXECUTE ON FUNCTION sb78.purge_expired_push_jobs(integer) TO sb78_runtime;
COMMIT;
