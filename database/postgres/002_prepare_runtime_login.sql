-- Stage-only provisioning. Does NOT enable login, set a password or grant
-- access to the Supabase auth/storage/public schemas.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sb78_runtime') THEN
    RAISE EXCEPTION 'Apply the isolated SportBuddy schema first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sb78_api') THEN
    CREATE ROLE sb78_api NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sb78_api' AND
      (rolcanlogin OR NOT rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Unexpected sb78_api role; inspect existing account before provisioning';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member
    JOIN pg_roles granted ON granted.oid=m.roleid
    WHERE member.rolname='sb78_api' AND granted.rolname<>'sb78_runtime'
  ) THEN
    RAISE EXCEPTION 'Unexpected sb78_api role membership';
  END IF;
END $$;
GRANT sb78_runtime TO sb78_api;
COMMIT;
