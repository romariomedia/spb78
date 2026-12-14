BEGIN;
CREATE TABLE IF NOT EXISTS sb78.run_accounts (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 rate jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS sb78.personal_runs (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 id varchar(80) NOT NULL,
 record jsonb NOT NULL CHECK(jsonb_typeof(record)='object'),
 ended_at bigint NOT NULL,
 trace_hash char(64) NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS personal_runs_history_idx ON sb78.personal_runs(user_id,ended_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS personal_runs_rank_idx ON sb78.personal_runs((record->>'courseId'),(record->>'courseRevision'),user_id) WHERE record->>'rankingEligible'='true';
CREATE TABLE IF NOT EXISTS sb78.run_trace_chunks (
 user_id varchar(128) NOT NULL,
 run_id varchar(80) NOT NULL,
 chunk_index integer NOT NULL CHECK(chunk_index BETWEEN 0 AND 23),
 payload text NOT NULL CHECK(octet_length(payload)<=102400),
 PRIMARY KEY(user_id,run_id,chunk_index),
 FOREIGN KEY(user_id,run_id) REFERENCES sb78.personal_runs(user_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sb78.deleted_runs (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 id varchar(80) NOT NULL,
 deleted_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,id)
);
REVOKE ALL ON sb78.run_accounts,sb78.personal_runs,sb78.run_trace_chunks,sb78.deleted_runs FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.run_accounts TO sb78_runtime;
GRANT SELECT,INSERT,DELETE ON sb78.personal_runs TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.run_trace_chunks,sb78.deleted_runs TO sb78_runtime;
COMMIT;
