BEGIN;
CREATE TABLE IF NOT EXISTS sb78.partner_ad_requests (
 id uuid PRIMARY KEY,
 owner_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 subject_type text NOT NULL CHECK(subject_type IN ('venue','massage')),
 subject_id varchar(180) NOT NULL,
 format text NOT NULL CHECK(format IN ('feed_card','feed_video','individual')),
 brief text NOT NULL CHECK(char_length(brief) BETWEEN 10 AND 1500),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewing','agreed','declined')),
 response text NOT NULL DEFAULT '' CHECK(char_length(response)<=1000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partner_ad_requests_owner_idx ON sb78.partner_ad_requests(owner_user_id,created_at DESC,id);
REVOKE ALL ON sb78.partner_ad_requests FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.partner_ad_requests TO sb78_runtime;
COMMIT;
