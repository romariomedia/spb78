BEGIN;
-- Existing claims remain visible; old unreviewed stock cannot enter a new BOX.
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS quality_verified_at timestamptz;
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS provider varchar(160);
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS redemption_instructions varchar(600);
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS redeem_until timestamptz;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='sb78.box_stock'::regclass AND conname='box_stock_quality_terms') THEN
  ALTER TABLE sb78.box_stock ADD CONSTRAINT box_stock_quality_terms CHECK(
   (quality_verified_at IS NULL AND provider IS NULL AND redemption_instructions IS NULL AND redeem_until IS NULL)
   OR (quality_verified_at IS NOT NULL AND provider IS NOT NULL AND length(btrim(provider))>0 AND redemption_instructions IS NOT NULL AND length(btrim(redemption_instructions))>0
     AND ((category='premium' AND redeem_until IS NULL) OR (category<>'premium' AND redeem_until IS NOT NULL AND redeem_until>quality_verified_at)))
  );
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS box_stock_verified_available_idx ON sb78.box_stock(tier,redeem_until) WHERE consumed_at IS NULL AND quality_verified_at IS NOT NULL;
-- Immutable verification details. Existing table grants allow insert, but only
-- consumed_at may be updated by the runtime (migration 016).
REVOKE UPDATE(quality_verified_at,provider,redemption_instructions,redeem_until) ON sb78.box_stock FROM sb78_runtime;
COMMIT;
