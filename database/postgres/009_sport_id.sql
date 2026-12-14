BEGIN;
CREATE TABLE IF NOT EXISTS sb78.daily_medal_claims (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 claim_day date NOT NULL,
 tier varchar(10) NOT NULL CHECK(tier IN ('bronze','silver','gold')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,claim_day)
);
CREATE TABLE IF NOT EXISTS sb78.medal_rewards (
 code varchar(40) PRIMARY KEY,
 user_id varchar(128) NOT NULL,
 claim_day date NOT NULL,
 tier varchar(10) NOT NULL CHECK(tier IN ('bronze','silver','gold')),
 premium_days integer NOT NULL CHECK((tier='bronze' AND premium_days=5) OR (tier='silver' AND premium_days=7) OR (tier='gold' AND premium_days=30)),
 created_at timestamptz NOT NULL DEFAULT now(),
 redeemed_at timestamptz,
 UNIQUE(user_id,claim_day),
 FOREIGN KEY(user_id,claim_day) REFERENCES sb78.daily_medal_claims(user_id,claim_day) ON DELETE CASCADE
);
REVOKE ALL ON sb78.daily_medal_claims,sb78.medal_rewards FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.daily_medal_claims,sb78.medal_rewards TO sb78_runtime;
GRANT UPDATE (redeemed_at) ON sb78.medal_rewards TO sb78_runtime;
CREATE TABLE IF NOT EXISTS sb78.sport_passport_consent_events (
 id uuid PRIMARY KEY,
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 action text NOT NULL CHECK(action IN ('grant','revoke')),
 version text NOT NULL,
 public_slug varchar(80),
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sport_passport_consent_user_idx ON sb78.sport_passport_consent_events(user_id,occurred_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS sport_passport_slug_idx ON sb78.users ((raw_profile#>>'{sportPassport,publicSlug}')) WHERE COALESCE(raw_profile#>>'{sportPassport,publicSlug}','')<>'';
REVOKE ALL ON sb78.sport_passport_consent_events FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.sport_passport_consent_events TO sb78_runtime;
-- Administrative decisions are append-only for the application role.
REVOKE UPDATE,DELETE,TRUNCATE ON sb78.admin_audit FROM sb78_runtime;
COMMIT;
