-- Preliminary review, immutable B2B provenance, isolated non-payable commission simulations.
BEGIN;
ALTER TABLE sb78.ambassador_applications ADD COLUMN IF NOT EXISTS review_state text NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','prechecked','declined'));
ALTER TABLE sb78.ambassador_applications ADD COLUMN IF NOT EXISTS review_revision integer NOT NULL DEFAULT 1 CHECK(review_revision>0);
ALTER TABLE sb78.ambassador_applications ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
GRANT UPDATE(review_state,review_revision,reviewed_at) ON sb78.ambassador_applications TO sb78_runtime;

CREATE TABLE IF NOT EXISTS sb78.referral_business_attributions(
 subject_type text NOT NULL CHECK(subject_type IN ('trainer','venue','massage')),
 subject_id varchar(180) NOT NULL,
 owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 inviter_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 attributed_at timestamptz NOT NULL DEFAULT now(),
 terms jsonb NOT NULL CHECK(jsonb_typeof(terms)='object'),
 PRIMARY KEY(subject_type,subject_id),
 CHECK(owner_user_id IS DISTINCT FROM inviter_user_id OR owner_user_id IS NULL)
);
CREATE INDEX IF NOT EXISTS referral_business_inviter_idx ON sb78.referral_business_attributions(inviter_user_id);
REVOKE ALL ON sb78.referral_business_attributions FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.referral_business_attributions TO sb78_runtime;

-- Invoker rights only. Capture only INSERT of a genuinely new listing entitlement,
-- never UPDATE/binding of an old business or existing-payment attribution.
CREATE OR REPLACE FUNCTION sb78.capture_new_referral_business() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE kind text; listing text; owner_id varchar(128);
BEGIN
 IF TG_TABLE_NAME='trainer_listing_entitlements' THEN
  kind:='trainer'; listing:=NEW.trainer_user_id; owner_id:=NEW.trainer_user_id;
 ELSIF TG_TABLE_NAME='business_listing_accounts' THEN
  kind:=NEW.subject_type; listing:=NEW.subject_id; owner_id:=NEW.owner_user_id;
 ELSE RAISE EXCEPTION 'Unsupported referral listing source';
 END IF;
 IF owner_id IS NOT NULL THEN
  INSERT INTO sb78.referral_business_attributions(subject_type,subject_id,owner_user_id,inviter_user_id,terms)
  SELECT kind,listing,r.invitee_user_id,r.inviter_user_id,r.terms
  FROM sb78.referral_attributions r JOIN sb78.referral_settings s ON s.id='main' AND s.enabled
  WHERE r.invitee_user_id=owner_id
  ON CONFLICT(subject_type,subject_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION sb78.capture_new_referral_business() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION sb78.capture_new_referral_business() TO sb78_runtime;
DROP TRIGGER IF EXISTS capture_new_referral_business ON sb78.business_listing_accounts;
CREATE TRIGGER capture_new_referral_business AFTER INSERT ON sb78.business_listing_accounts FOR EACH ROW EXECUTE FUNCTION sb78.capture_new_referral_business();
DROP TRIGGER IF EXISTS capture_new_referral_business ON sb78.trainer_listing_entitlements;
CREATE TRIGGER capture_new_referral_business AFTER INSERT ON sb78.trainer_listing_entitlements FOR EACH ROW EXECUTE FUNCTION sb78.capture_new_referral_business();

-- Simulation-only tables deliberately have no user, provider-payment, contract,
-- bank account, invoice or payout references. They cannot represent a real debt.
CREATE TABLE IF NOT EXISTS sb78.ambassador_commission_simulations(
 id uuid PRIMARY KEY,
 segment text NOT NULL CHECK(segment IN ('b2c','b2b')),
 gross_kopecks integer NOT NULL CHECK(gross_kopecks BETWEEN 1 AND 1000000000),
 rate_bps integer NOT NULL CHECK(rate_bps BETWEEN 0 AND 10000),
 terms_revision integer NOT NULL CHECK(terms_revision>0),
 commission_months integer NOT NULL CHECK(commission_months BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL,
 hold_until timestamptz NOT NULL CHECK(hold_until=created_at+interval '720 hours')
);
CREATE TABLE IF NOT EXISTS sb78.ambassador_simulation_refunds(
 id uuid PRIMARY KEY,
 simulation_id uuid NOT NULL REFERENCES sb78.ambassador_commission_simulations(id),
 amount_kopecks integer NOT NULL CHECK(amount_kopecks BETWEEN 1 AND 1000000000),
 reversed_commission_kopecks integer NOT NULL CHECK(reversed_commission_kopecks BETWEEN 0 AND 1000000000),
 created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ambassador_simulation_refunds_case_idx ON sb78.ambassador_simulation_refunds(simulation_id);
REVOKE ALL ON sb78.ambassador_commission_simulations,sb78.ambassador_simulation_refunds FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.ambassador_commission_simulations,sb78.ambassador_simulation_refunds TO sb78_runtime;
COMMIT;
