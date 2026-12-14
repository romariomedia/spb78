BEGIN;
CREATE TABLE IF NOT EXISTS sb78.business_payment_intents (
 id char(64) PRIMARY KEY,
 owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 subject_type text NOT NULL CHECK(subject_type IN ('trainer','venue','massage')),
 subject_id varchar(180) NOT NULL,
 purpose text NOT NULL CHECK(purpose IN ('subscription','promotion')),
 amount_rub integer NOT NULL CHECK(amount_rub BETWEEN 1 AND 10000000),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 provider_payment_id varchar(128) UNIQUE,
 confirmation_url text,
 state text NOT NULL DEFAULT 'intent' CHECK(state IN ('intent','pending','cancelled','fulfilled','manual_review')),
 created_at timestamptz NOT NULL,
 processed_at timestamptz,
 contract_id varchar(180) REFERENCES sb78.business_contracts(id),
 test_mode boolean NOT NULL DEFAULT true CHECK(test_mode),
 CHECK((state='intent' AND provider_payment_id IS NULL) OR (state<>'intent' AND provider_payment_id IS NOT NULL)),
 CHECK((state='fulfilled')=(contract_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS business_payment_owner_idx ON sb78.business_payment_intents(owner_user_id,created_at DESC);
REVOKE ALL ON sb78.business_payment_intents FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.business_payment_intents TO sb78_runtime;
GRANT UPDATE(provider_payment_id,confirmation_url,state,processed_at,contract_id) ON sb78.business_payment_intents TO sb78_runtime;
COMMIT;
