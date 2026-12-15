BEGIN;
-- Fixed number of rows; no unbounded run logs or sensitive error text.
CREATE TABLE IF NOT EXISTS sb78.maintenance_status (
 job text PRIMARY KEY CHECK(job IN ('feed','event','campaign_image','campaign_video','media')),
 run_id uuid NOT NULL,
 started_at timestamptz NOT NULL,
 finished_at timestamptz,
 status text NOT NULL CHECK(status IN ('running','completed','warning','failed')),
 CHECK((status='running' AND finished_at IS NULL) OR (status<>'running' AND finished_at IS NOT NULL AND finished_at>=started_at))
);
REVOKE ALL ON sb78.maintenance_status FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.maintenance_status TO sb78_runtime;
COMMIT;
