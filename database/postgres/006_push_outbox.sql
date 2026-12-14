BEGIN;
CREATE TABLE IF NOT EXISTS sb78.push_outbox (
 id varchar(180) PRIMARY KEY,
 recipient_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 message_id varchar(180) NOT NULL REFERENCES sb78.chat_messages(id) ON DELETE CASCADE,
 kind varchar(40) NOT NULL CHECK(kind='direct_message'),
 status varchar(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','sent','skipped','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '1 day',
 lease_until timestamptz,
 lease_token uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(recipient_user_id,message_id,kind)
);
CREATE INDEX IF NOT EXISTS push_outbox_pending_idx ON sb78.push_outbox(next_attempt_at,id) WHERE status IN ('pending','processing');
REVOKE ALL ON sb78.push_outbox FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.push_outbox TO sb78_runtime;
COMMIT;
