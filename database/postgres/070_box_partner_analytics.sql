BEGIN;
-- Explicit admin-verified account attribution; never infer identity from display names.
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS partner_owner_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL;
ALTER TABLE sb78.box_stock DROP CONSTRAINT IF EXISTS box_stock_partner_external;
ALTER TABLE sb78.box_stock ADD CONSTRAINT box_stock_partner_external CHECK(category<>'premium' OR partner_owner_user_id IS NULL);
CREATE INDEX IF NOT EXISTS box_stock_partner_owner_idx ON sb78.box_stock(partner_owner_user_id) WHERE partner_owner_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS box_claims_claimed_at_idx ON sb78.box_claims(claimed_at);
-- Attribution is immutable to the runtime; replacements create new stock.
REVOKE UPDATE(partner_owner_user_id) ON sb78.box_stock FROM sb78_runtime;
COMMIT;
