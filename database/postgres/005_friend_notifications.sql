BEGIN;
CREATE TABLE IF NOT EXISTS sb78.notifications (
 id uuid PRIMARY KEY,
 recipient_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 actor_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 kind varchar(40) NOT NULL CHECK(kind IN ('friend_request','friend_accepted')),
 request_id uuid NOT NULL REFERENCES sb78.friend_requests(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE(recipient_user_id,kind,request_id)
);
CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx ON sb78.notifications(recipient_user_id,created_at DESC,id DESC);
REVOKE ALL ON sb78.notifications FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON sb78.notifications TO sb78_runtime;
COMMIT;
