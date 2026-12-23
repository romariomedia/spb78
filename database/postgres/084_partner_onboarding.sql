BEGIN;
CREATE TABLE IF NOT EXISTS sb78.partner_applications (
 id uuid PRIMARY KEY,
 owner_user_id varchar(128) NOT NULL REFERENCES sb78.users(id) ON DELETE CASCADE,
 subject_type text NOT NULL CHECK(subject_type IN ('venue','massage')),
 city text NOT NULL CHECK(city IN ('spb','khb')),
 details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
 response text NOT NULL DEFAULT '' CHECK(char_length(response)<=1000),
 subject_id varchar(180),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='approved')=(subject_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS partner_applications_owner_idx ON sb78.partner_applications(owner_user_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS partner_applications_status_idx ON sb78.partner_applications(status,created_at DESC,id);
REVOKE ALL ON sb78.partner_applications FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.partner_applications TO sb78_runtime;
GRANT UPDATE(status,response,subject_id,revision,updated_at) ON sb78.partner_applications TO sb78_runtime;
COMMIT;
