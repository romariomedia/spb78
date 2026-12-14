BEGIN;
CREATE TABLE IF NOT EXISTS sb78.reward_settings (
 id text PRIMARY KEY CHECK(id='main'), box_enabled boolean NOT NULL DEFAULT false
);
INSERT INTO sb78.reward_settings(id) VALUES('main') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sb78.premium_promos (
 code varchar(40) PRIMARY KEY,
 owner_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 source text NOT NULL CHECK(source IN ('partner','box')),
 title varchar(160) NOT NULL,
 days integer NOT NULL CHECK(days BETWEEN 1 AND 365),
 created_at timestamptz NOT NULL,
 redeemed_at timestamptz
);
CREATE TABLE IF NOT EXISTS sb78.box_stock (
 id uuid PRIMARY KEY,
 tier integer NOT NULL CHECK(tier IN (7,14,28)),
 category text NOT NULL CHECK(category IN ('ticket','gear','coupon','premium','certificate')),
 title varchar(160) NOT NULL,
 description varchar(600) NOT NULL,
 location varchar(160) NOT NULL,
 premium_days integer CHECK(premium_days BETWEEN 1 AND 365),
 claim_code varchar(80) UNIQUE NOT NULL,
 created_at timestamptz NOT NULL,
 CHECK((category='premium' AND premium_days IS NOT NULL) OR (category<>'premium' AND premium_days IS NULL))
);
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS consumed_at timestamptz;
CREATE TABLE IF NOT EXISTS sb78.box_claims (
 user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 tier integer NOT NULL CHECK(tier IN (7,14,28)),
 stock_id uuid UNIQUE NOT NULL REFERENCES sb78.box_stock(id),
 promo_code varchar(40) REFERENCES sb78.premium_promos(code) ON DELETE SET NULL,
 claimed_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,tier)
);
UPDATE sb78.box_stock s SET consumed_at=c.claimed_at FROM sb78.box_claims c WHERE c.stock_id=s.id AND s.consumed_at IS NULL;
REVOKE ALL ON sb78.reward_settings,sb78.premium_promos,sb78.box_stock,sb78.box_claims FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE ON sb78.reward_settings TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.premium_promos,sb78.box_stock,sb78.box_claims TO sb78_runtime;
GRANT UPDATE(redeemed_at) ON sb78.premium_promos TO sb78_runtime;
GRANT UPDATE(consumed_at) ON sb78.box_stock TO sb78_runtime;
COMMIT;
