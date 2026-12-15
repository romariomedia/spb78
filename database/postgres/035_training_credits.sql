BEGIN;
-- Immutable, owner-scoped record of actual grants. Do not infer past grants
-- from membership, check-ins or the aggregate profile counter.
CREATE TABLE IF NOT EXISTS sb78.training_credits (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 credit_day date NOT NULL,
 credited_at timestamptz NOT NULL,
 training_id varchar(180) NOT NULL,
 source text NOT NULL CHECK(source IN ('organizer-completion','participant-completion')),
 PRIMARY KEY(user_id,credit_day),
 CHECK(credit_day=(credited_at AT TIME ZONE 'Europe/Moscow')::date)
);
CREATE INDEX IF NOT EXISTS training_credits_user_time_idx ON sb78.training_credits(user_id,credited_at DESC);
REVOKE ALL ON sb78.training_credits FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.training_credits TO sb78_runtime;
COMMIT;
