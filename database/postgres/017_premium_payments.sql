BEGIN;
CREATE TABLE IF NOT EXISTS sb78.premium_payment_intents (
 id char(64) PRIMARY KEY,
 owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 plan text NOT NULL CHECK(plan IN ('monthly','yearly')),
 days integer NOT NULL CHECK((plan='monthly' AND days=30) OR (plan='yearly' AND days=365)),
 amount_rub integer NOT NULL CHECK(amount_rub BETWEEN 1 AND 100000),
 currency char(3) NOT NULL DEFAULT 'RUB' CHECK(currency='RUB'),
 pricing_revision integer NOT NULL CHECK(pricing_revision>0),
 provider_payment_id varchar(128) UNIQUE,
 confirmation_url text,
 state text NOT NULL DEFAULT 'intent' CHECK(state IN ('intent','pending','cancelled','fulfilled','manual_review')),
 created_at timestamptz NOT NULL,
 processed_at timestamptz,
 premium_until timestamptz,
 test_mode boolean NOT NULL DEFAULT true CHECK(test_mode),
 CHECK((state='intent' AND provider_payment_id IS NULL) OR (state<>'intent' AND provider_payment_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS premium_payment_owner_idx ON sb78.premium_payment_intents(owner_user_id,created_at DESC);
REVOKE ALL ON sb78.premium_payment_intents FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.premium_payment_intents TO sb78_runtime;
GRANT UPDATE(provider_payment_id,confirmation_url,state,processed_at,premium_until) ON sb78.premium_payment_intents TO sb78_runtime;
COMMIT;
