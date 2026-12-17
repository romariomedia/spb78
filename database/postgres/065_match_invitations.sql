BEGIN;
-- NULL means an existing match from before invitation gating. Do not lock existing pairs.
ALTER TABLE sb78.match_pairs
 ADD COLUMN IF NOT EXISTS invitation_status text,
 ADD COLUMN IF NOT EXISTS invitation_kind text,
 ADD COLUMN IF NOT EXISTS invitation_by varchar(128),
 ADD COLUMN IF NOT EXISTS invitation_place jsonb;
ALTER TABLE sb78.match_pairs DROP CONSTRAINT IF EXISTS match_invitation_state_check;
ALTER TABLE sb78.match_pairs ADD CONSTRAINT match_invitation_state_check CHECK (
 (invitation_status IS NULL AND invitation_kind IS NULL AND invitation_by IS NULL AND invitation_place IS NULL)
 OR (invitation_status IS NOT NULL AND ((invitation_status='choice' AND invitation_kind IS NULL AND invitation_by IS NULL AND invitation_place IS NULL)
 OR (invitation_status IN ('pending','accepted','declined') AND invitation_kind IS NOT NULL AND invitation_kind IN ('training','leisure')
     AND invitation_by IS NOT NULL AND invitation_by IN (first_user_id,second_user_id)
     AND (invitation_status='accepted' OR invitation_place IS NULL))
 OR (invitation_status='declined' AND invitation_kind IS NULL AND invitation_by IS NULL AND invitation_place IS NULL)))
);
CREATE INDEX IF NOT EXISTS match_invitation_first_idx ON sb78.match_pairs(first_user_id) WHERE active AND invitation_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS match_invitation_second_idx ON sb78.match_pairs(second_user_id) WHERE active AND invitation_status IS NOT NULL;
COMMIT;
