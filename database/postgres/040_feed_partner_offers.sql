BEGIN;
CREATE TABLE IF NOT EXISTS sb78.feed_partner_offers (
 id varchar(180) PRIMARY KEY,
 card jsonb NOT NULL CHECK(jsonb_typeof(card)='object'),
 published boolean NOT NULL DEFAULT false,
 priority integer NOT NULL DEFAULT 50 CHECK(priority BETWEEN 0 AND 100),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at)
);
REVOKE ALL ON sb78.feed_partner_offers FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT ON sb78.feed_partner_offers TO sb78_runtime;
COMMIT;
