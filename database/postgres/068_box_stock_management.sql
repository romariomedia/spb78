BEGIN;
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS replaces_stock_id uuid REFERENCES sb78.box_stock(id);
CREATE UNIQUE INDEX IF NOT EXISTS box_stock_single_replacement ON sb78.box_stock(replaces_stock_id) WHERE replaces_stock_id IS NOT NULL;
GRANT UPDATE(withdrawn_at) ON sb78.box_stock TO sb78_runtime;
COMMIT;
