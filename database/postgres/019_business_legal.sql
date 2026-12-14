BEGIN;
ALTER TABLE sb78.business_legal_profiles ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1 CHECK(revision>0);
REVOKE ALL ON sb78.business_legal_profiles,sb78.business_contracts FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.business_legal_profiles TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.business_contracts TO sb78_runtime;
COMMIT;
