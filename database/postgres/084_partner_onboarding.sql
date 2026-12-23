BEGIN;
CREATE TABLE IF NOT EXISTS sb78.partner_applications (
 id uuid PRIMARY KEY,
 owner_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 subject_type text NOT NULL CHECK(subject_type IN ('venue','massage','trainer')),
 city text NOT NULL CHECK(city IN ('spb','khb')),
 details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
 response text NOT NULL DEFAULT '' CHECK(char_length(response)<=1000),
 subject_id varchar(180),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='approved')=(subject_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS partner_applications_owner_idx ON sb78.partner_applications(owner_user_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS partner_applications_status_idx ON sb78.partner_applications(status,created_at DESC,id);
REVOKE ALL ON sb78.partner_applications FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.partner_applications TO sb78_runtime;
GRANT UPDATE(status,response,subject_id,revision,updated_at) ON sb78.partner_applications TO sb78_runtime;
CREATE TABLE IF NOT EXISTS sb78.business_listing_tariffs (
 subject_type text PRIMARY KEY REFERENCES sb78.business_prices(subject_type),
 monthly_rub integer NOT NULL CHECK(monthly_rub BETWEEN 1 AND 1000000),
 yearly_rub integer NOT NULL CHECK(yearly_rub BETWEEN 1 AND 10000000),
 npd_monthly_rub integer NOT NULL CHECK(npd_monthly_rub BETWEEN 1 AND monthly_rub),
 npd_yearly_rub integer NOT NULL CHECK(npd_yearly_rub BETWEEN 1 AND yearly_rub)
);
INSERT INTO sb78.business_listing_tariffs
 SELECT subject_type, CASE WHEN revision=1 THEN 990 ELSE monthly_rub END,
 CASE WHEN revision=1 THEN 9900 ELSE yearly_rub END,
 CASE WHEN revision=1 THEN 490 ELSE LEAST(490,monthly_rub) END,
 CASE WHEN revision=1 THEN 4900 ELSE LEAST(4900,yearly_rub) END
 FROM sb78.business_prices ON CONFLICT DO NOTHING;
REVOKE ALL ON sb78.business_listing_tariffs FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE(monthly_rub,yearly_rub,npd_monthly_rub,npd_yearly_rub) ON sb78.business_listing_tariffs TO sb78_runtime;
COMMIT;
