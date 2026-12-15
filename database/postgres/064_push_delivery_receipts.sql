BEGIN;
-- Hashes only, bounded by five attempts of at most 50 devices.
ALTER TABLE sb78.push_outbox ADD COLUMN IF NOT EXISTS delivered_token_hashes jsonb NOT NULL DEFAULT '[]'::jsonb
 CHECK(jsonb_typeof(delivered_token_hashes)='array' AND jsonb_array_length(delivered_token_hashes)<=250);
CREATE INDEX IF NOT EXISTS push_outbox_expiring_idx ON sb78.push_outbox(expires_at,id) WHERE status IN ('pending','processing');
CREATE INDEX IF NOT EXISTS push_devices_active_recent_idx ON sb78.push_devices(user_id,updated_at DESC,token_hash) WHERE revoked_at IS NULL;
COMMIT;
