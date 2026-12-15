BEGIN;
ALTER TABLE sb78.catalog_photo_assets ADD COLUMN IF NOT EXISTS partner_owner_user_id varchar(128);
ALTER TABLE sb78.catalog_photo_assets ADD COLUMN IF NOT EXISTS partner_subject_type text;
ALTER TABLE sb78.catalog_photo_assets ADD COLUMN IF NOT EXISTS partner_subject_id varchar(180);
CREATE INDEX IF NOT EXISTS catalog_photo_partner_scope_idx ON sb78.catalog_photo_assets(partner_owner_user_id,partner_subject_type,partner_subject_id);
COMMIT;
