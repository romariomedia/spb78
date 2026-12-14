BEGIN;
CREATE TABLE IF NOT EXISTS sb78.business_prices (
 subject_type text PRIMARY KEY CHECK(subject_type IN ('trainer','venue','massage')),
 monthly_rub integer NOT NULL CHECK(monthly_rub BETWEEN 1 AND 1000000),
 yearly_rub integer NOT NULL CHECK(yearly_rub BETWEEN 1 AND 10000000),
 promotion_rub integer NOT NULL CHECK(promotion_rub BETWEEN 1 AND 1000000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0)
);
INSERT INTO sb78.business_prices(subject_type,monthly_rub,yearly_rub,promotion_rub) VALUES
 ('trainer',500,5000,299),('venue',1000,10000,599),('massage',1500,15000,799) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sb78.business_listing_accounts (
 subject_type text NOT NULL CHECK(subject_type IN ('venue','massage')),
 subject_id varchar(180) NOT NULL,
 label varchar(160) NOT NULL,
 owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 paid_until timestamptz,
 complimentary_until timestamptz,
 promoted_until timestamptz,
 admin_paused boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(subject_type,subject_id)
);
CREATE INDEX IF NOT EXISTS business_listing_owner_idx ON sb78.business_listing_accounts(owner_user_id);
REVOKE ALL ON sb78.business_prices,sb78.business_listing_accounts FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE ON sb78.business_prices TO sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.business_listing_accounts TO sb78_runtime;
COMMIT;
