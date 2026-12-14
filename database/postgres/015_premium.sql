BEGIN;
CREATE TABLE IF NOT EXISTS sb78.premium_settings (
 id text PRIMARY KEY CHECK(id='main'),
 monthly_rub integer NOT NULL CHECK(monthly_rub BETWEEN 1 AND 100000),
 yearly_rub integer NOT NULL CHECK(yearly_rub BETWEEN 1 AND 100000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sb78.premium_settings(id,monthly_rub,yearly_rub) VALUES('main',790,5900) ON CONFLICT DO NOTHING;
REVOKE ALL ON sb78.premium_settings FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE ON sb78.premium_settings TO sb78_runtime;
REVOKE UPDATE,DELETE,TRUNCATE ON sb78.billing_ledger FROM sb78_runtime;
GRANT SELECT,INSERT ON sb78.billing_ledger TO sb78_runtime;
COMMIT;
