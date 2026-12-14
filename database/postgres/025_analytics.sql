BEGIN;
CREATE TABLE IF NOT EXISTS sb78.analytics_daily (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 day date NOT NULL,
 active_seconds integer NOT NULL DEFAULT 0 CHECK(active_seconds BETWEEN 0 AND 86400),
 sessions integer NOT NULL DEFAULT 0 CHECK(sessions BETWEEN 0 AND 100),
 session_states jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(session_states)='object'),
 first_seen_at timestamptz NOT NULL,
 last_seen_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS analytics_daily_day_idx ON sb78.analytics_daily(day,user_id);
REVOKE ALL ON sb78.analytics_daily FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON sb78.analytics_daily TO sb78_runtime;
CREATE INDEX IF NOT EXISTS analytics_users_created_idx ON sb78.users(created_at);
CREATE INDEX IF NOT EXISTS analytics_training_created_idx ON sb78.trainings(created_at);
CREATE INDEX IF NOT EXISTS analytics_posts_created_idx ON sb78.feed_posts(created_at);
CREATE INDEX IF NOT EXISTS analytics_run_ended_idx ON sb78.personal_runs(ended_at);
CREATE INDEX IF NOT EXISTS analytics_ledger_created_idx ON sb78.billing_ledger(created_at);
COMMIT;
