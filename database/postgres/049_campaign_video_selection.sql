BEGIN;
ALTER TABLE sb78.campaign_video_assets ADD COLUMN IF NOT EXISTS is_selected boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS campaign_video_one_selected_idx ON sb78.campaign_video_assets(campaign_id) WHERE is_selected;
GRANT UPDATE(is_selected) ON sb78.campaign_video_assets TO sb78_runtime;
COMMIT;
