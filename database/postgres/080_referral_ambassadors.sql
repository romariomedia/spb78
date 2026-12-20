-- Direct referrals, activity qualification, bonus settlement and ambassador applications.
-- No production money movement. Keep disabled until explicitly configured.
BEGIN;
CREATE TABLE IF NOT EXISTS sb78.referral_settings (
 id text PRIMARY KEY CHECK(id='main'),
 enabled boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 bonus_days integer NOT NULL DEFAULT 7 CHECK(bonus_days BETWEEN 1 AND 30),
 inviter_cap_days integer NOT NULL DEFAULT 28 CHECK(inviter_cap_days BETWEEN 1 AND 365),
 qualification_days integer NOT NULL DEFAULT 3 CHECK(qualification_days BETWEEN 2 AND 30),
 window_days integer NOT NULL DEFAULT 14 CHECK(window_days BETWEEN 3 AND 90 AND window_days>=qualification_days),
 min_portfolio integer NOT NULL DEFAULT 2 CHECK(min_portfolio BETWEEN 2 AND 5),
 milestone_count integer NOT NULL DEFAULT 10 CHECK(milestone_count BETWEEN 1 AND 1000),
 milestone_days integer NOT NULL DEFAULT 365 CHECK(milestone_days BETWEEN 1 AND 730),
 b2c_bps integer NOT NULL DEFAULT 2500 CHECK(b2c_bps BETWEEN 0 AND 10000),
 b2b_bps integer NOT NULL DEFAULT 3000 CHECK(b2b_bps BETWEEN 0 AND 10000),
 commission_months integer NOT NULL DEFAULT 12 CHECK(commission_months BETWEEN 1 AND 120),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sb78.referral_settings(id) VALUES('main') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sb78.referral_codes (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 code varchar(26) NOT NULL UNIQUE CHECK(code ~ '^SB78R-[A-F0-9]{20}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sb78.registration_intents ADD COLUMN IF NOT EXISTS referral_code varchar(26);
CREATE TABLE IF NOT EXISTS sb78.referral_attributions (
 invitee_user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 inviter_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 attributed_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 terms jsonb NOT NULL CHECK(jsonb_typeof(terms)='object'),
 qualified_at timestamptz,
 inviter_days integer NOT NULL DEFAULT 0 CHECK(inviter_days BETWEEN 0 AND 30),
 invitee_days integer NOT NULL DEFAULT 0 CHECK(invitee_days BETWEEN 0 AND 30),
 CHECK(invitee_user_id<>inviter_user_id),
 CHECK(expires_at>attributed_at),
 CHECK(qualified_at IS NULL OR (qualified_at>=attributed_at AND qualified_at<=expires_at)),
 CHECK(qualified_at IS NOT NULL OR (inviter_days=0 AND invitee_days=0))
);
CREATE INDEX IF NOT EXISTS referral_inviter_idx ON sb78.referral_attributions(inviter_user_id,qualified_at);
-- Selected exact file hashes are evidence of unique uploaded portfolio assets.
-- No photos, face recognition, contact details or device identifiers copied.
CREATE TABLE IF NOT EXISTS sb78.referral_photo_claims (
 sha256 varchar(64) PRIMARY KEY CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 invitee_user_id varchar(128) NOT NULL REFERENCES sb78.referral_attributions(invitee_user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS referral_photo_claims_invitee_idx ON sb78.referral_photo_claims(invitee_user_id);
CREATE TABLE IF NOT EXISTS sb78.referral_year_grants (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 days integer NOT NULL CHECK(days BETWEEN 0 AND 730),
 milestone_count integer NOT NULL CHECK(milestone_count>0),
 created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS sb78.ambassador_applications (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'pending' CHECK(status='pending'),
 submitted_at timestamptz NOT NULL
);
REVOKE ALL ON sb78.referral_settings,sb78.referral_codes,sb78.referral_attributions,sb78.referral_photo_claims,sb78.referral_year_grants,sb78.ambassador_applications FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,UPDATE ON sb78.referral_settings TO sb78_runtime;
GRANT SELECT,INSERT ON sb78.referral_codes,sb78.referral_attributions,sb78.referral_photo_claims,sb78.referral_year_grants,sb78.ambassador_applications TO sb78_runtime;
GRANT UPDATE(qualified_at,inviter_days,invitee_days) ON sb78.referral_attributions TO sb78_runtime;
COMMIT;
