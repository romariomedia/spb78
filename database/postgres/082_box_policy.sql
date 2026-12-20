BEGIN;
-- Tier keys in stock and claims are permanent. Goals are the required workout counts.
CREATE TABLE IF NOT EXISTS sb78.box_policy (
 revision integer PRIMARY KEY CHECK(revision>0),
 effective_at timestamptz NOT NULL,
 trial_days integer NOT NULL CHECK(trial_days BETWEEN 3 AND 365),
 first_goal integer NOT NULL CHECK(first_goal>0),
 second_goal integer NOT NULL,
 third_goal integer NOT NULL,
 monthly_kopecks bigint NOT NULL CHECK(monthly_kopecks BETWEEN 0 AND 10000000000),
 CHECK(first_goal<second_goal AND second_goal<third_goal AND third_goal<=trial_days)
);
INSERT INTO sb78.box_policy VALUES(1,'epoch',30,7,14,28,0) ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS box_policy_at ON sb78.box_policy(effective_at DESC,revision DESC);
CREATE INDEX IF NOT EXISTS box_consumed_month ON sb78.box_stock(consumed_at) WHERE consumed_at IS NOT NULL;
-- Immutable cost at award time. Later finance corrections cannot release this reservation.
CREATE TABLE IF NOT EXISTS sb78.box_reservations(
 stock_id uuid PRIMARY KEY REFERENCES sb78.box_stock(id),
 policy_revision integer NOT NULL REFERENCES sb78.box_policy(revision),
 kopecks integer NOT NULL CHECK(kopecks BETWEEN 0 AND 100000000)
);
REVOKE ALL ON sb78.box_policy,sb78.box_reservations FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.box_policy,sb78.box_reservations TO sb78_runtime;
COMMIT;
