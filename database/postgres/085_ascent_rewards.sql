BEGIN;
-- Independent lifetime level reward. Default is off, including on upgrade.
CREATE TABLE IF NOT EXISTS sb78.ascent_settings (
 id smallint PRIMARY KEY CHECK(id=1),
 enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sb78.ascent_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sb78.ascent_rewards (
 user_id varchar(128) PRIMARY KEY REFERENCES sb78.users(id) ON DELETE CASCADE,
 medals_at_grant integer NOT NULL CHECK(medals_at_grant>=203),
 workouts_at_grant integer NOT NULL CHECK(workouts_at_grant>=100),
 granted_at timestamptz NOT NULL,
 premium_until timestamptz NOT NULL CHECK(premium_until>granted_at),
 merch_status text NOT NULL DEFAULT 'pending' CHECK(merch_status IN ('pending','ready','fulfilled')),
 merch_updated_at timestamptz NOT NULL CHECK(merch_updated_at>=granted_at)
);
REVOKE ALL ON sb78.ascent_settings,sb78.ascent_rewards FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT ON sb78.ascent_settings TO sb78_runtime;
GRANT UPDATE(enabled,updated_at) ON sb78.ascent_settings TO sb78_runtime;
GRANT SELECT ON sb78.ascent_rewards TO sb78_runtime;
GRANT INSERT(user_id,medals_at_grant,workouts_at_grant,granted_at,premium_until,merch_updated_at) ON sb78.ascent_rewards TO sb78_runtime;
GRANT UPDATE(merch_status,merch_updated_at) ON sb78.ascent_rewards TO sb78_runtime;
COMMIT;
