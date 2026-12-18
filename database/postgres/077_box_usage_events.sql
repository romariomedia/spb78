BEGIN;
-- Voluntary recipient feedback, separate from delivery, billing and reward eligibility.
CREATE TABLE IF NOT EXISTS sb78.box_usage_events (
 stock_id uuid NOT NULL,
 fulfillment_revision integer NOT NULL CHECK(fulfillment_revision>0),
 revision integer NOT NULL CHECK(revision>0),
 confirmed boolean NOT NULL,
 created_at timestamptz NOT NULL,
 PRIMARY KEY(stock_id,fulfillment_revision,revision),
 FOREIGN KEY(stock_id,fulfillment_revision) REFERENCES sb78.box_fulfillment_events(stock_id,revision) ON DELETE CASCADE
);
REVOKE ALL ON sb78.box_usage_events FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.box_usage_events TO sb78_runtime;
COMMIT;
