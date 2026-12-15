BEGIN;
ALTER TABLE sb78.campaign_image_assets ADD COLUMN IF NOT EXISTS is_cover boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS campaign_image_one_cover_idx ON sb78.campaign_image_assets(campaign_id) WHERE is_cover;
GRANT UPDATE(is_cover) ON sb78.campaign_image_assets TO sb78_runtime;
COMMIT;
