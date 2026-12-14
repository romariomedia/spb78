BEGIN;
CREATE TABLE IF NOT EXISTS sb78.business_listing_settings (
 id text PRIMARY KEY CHECK(id='main'),
 commercial_enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sb78.business_listing_settings(id) VALUES('main') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sb78.trainer_listing_entitlements (
 trainer_user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 paid_until timestamptz,
 complimentary_until timestamptz,
 founding_coach_until timestamptz,
 promoted_until timestamptz,
 admin_paused boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON sb78.business_listing_settings,sb78.trainer_listing_entitlements FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE ON sb78.business_listing_settings TO sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.trainer_listing_entitlements TO sb78_runtime;
COMMIT;
