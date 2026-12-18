BEGIN;
-- Retain whether an award required a verified partner, even after account deletion.
ALTER TABLE sb78.box_stock ADD COLUMN IF NOT EXISTS partner_attributed boolean NOT NULL DEFAULT false;
UPDATE sb78.box_stock SET partner_attributed=true WHERE partner_owner_user_id IS NOT NULL AND NOT partner_attributed;
ALTER TABLE sb78.box_stock DROP CONSTRAINT IF EXISTS box_stock_partner_attribution;
ALTER TABLE sb78.box_stock ADD CONSTRAINT box_stock_partner_attribution CHECK((partner_owner_user_id IS NULL OR partner_attributed) AND (category<>'premium' OR NOT partner_attributed));
CREATE TABLE IF NOT EXISTS sb78.box_partner_controls (
 owner_user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 paused boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 reason varchar(300),
 changed_at timestamptz,
 CHECK((revision=0 AND NOT paused AND reason IS NULL AND changed_at IS NULL) OR (revision>0 AND reason IS NOT NULL AND length(btrim(reason))>=5 AND changed_at IS NOT NULL))
);
INSERT INTO sb78.box_partner_controls(owner_user_id)
 SELECT DISTINCT partner_owner_user_id FROM sb78.box_stock WHERE partner_owner_user_id IS NOT NULL ON CONFLICT DO NOTHING;
REVOKE ALL ON sb78.box_partner_controls FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT(owner_user_id),UPDATE(paused,revision,reason,changed_at) ON sb78.box_partner_controls TO sb78_runtime;
REVOKE UPDATE(partner_attributed) ON sb78.box_stock FROM sb78_runtime;
COMMIT;
