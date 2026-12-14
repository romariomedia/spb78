BEGIN;
CREATE TABLE IF NOT EXISTS sb78.business_metric_days (
 subject_type text NOT NULL CHECK(subject_type IN ('trainer','venue','massage')),
 subject_id varchar(180) NOT NULL,
 day date NOT NULL,
 views integer NOT NULL DEFAULT 0 CHECK(views>=0),
 clicks integer NOT NULL DEFAULT 0 CHECK(clicks>=0),
 leads integer NOT NULL DEFAULT 0 CHECK(leads>=0),
 PRIMARY KEY(subject_type,subject_id,day)
);
CREATE TABLE IF NOT EXISTS sb78.business_metric_dedup (
 id char(64) PRIMARY KEY,
 day date NOT NULL
);
CREATE INDEX IF NOT EXISTS business_metric_dedup_day_idx ON sb78.business_metric_dedup(day);
CREATE INDEX IF NOT EXISTS business_metric_days_day_idx ON sb78.business_metric_days(day);
CREATE INDEX IF NOT EXISTS billing_ledger_subject_created_idx ON sb78.billing_ledger(subject_type,subject_id,created_at);
REVOKE ALL ON sb78.business_metric_days,sb78.business_metric_dedup FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.business_metric_days TO sb78_runtime;
GRANT SELECT,INSERT,DELETE ON sb78.business_metric_dedup TO sb78_runtime;
COMMIT;
