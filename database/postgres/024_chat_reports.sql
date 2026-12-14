BEGIN;
CREATE TABLE IF NOT EXISTS sb78.chat_reports (
 id char(64) PRIMARY KEY,
 reporter_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 target_user_id varchar(128) REFERENCES sb78.users(id) ON DELETE SET NULL,
 chat_id varchar(180) REFERENCES sb78.chats(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK(reason IN ('unsafe','harassment','spam','fake','other')),
 details varchar(800) NOT NULL DEFAULT '',
 excerpt jsonb NOT NULL CHECK(jsonb_typeof(excerpt)='array' AND jsonb_array_length(excerpt) BETWEEN 1 AND 5),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewing','resolved','dismissed')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL,
 review_note varchar(500) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS chat_reports_reporter_created_idx ON sb78.chat_reports(reporter_user_id,created_at);
CREATE INDEX IF NOT EXISTS chat_reports_status_created_idx ON sb78.chat_reports(status,created_at DESC,id);
REVOKE ALL ON sb78.chat_reports FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.chat_reports TO sb78_runtime;
GRANT UPDATE(status,revision,updated_at,review_note) ON sb78.chat_reports TO sb78_runtime;
COMMIT;
