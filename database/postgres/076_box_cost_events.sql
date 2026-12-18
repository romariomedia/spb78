BEGIN;
-- Direct cost to SB78 per external prize, in integer kopecks. Unknown is not zero.
-- Corrections append a revision; the runtime cannot overwrite a cost history.
CREATE TABLE IF NOT EXISTS sb78.box_cost_events (
 stock_id uuid NOT NULL REFERENCES sb78.box_stock(id),
 revision integer NOT NULL CHECK(revision>0),
 funding text NOT NULL CHECK(funding IN ('platform','partner','unknown')),
 cost_kopecks integer CHECK(cost_kopecks BETWEEN 0 AND 100000000),
 reason varchar(300) NOT NULL CHECK(length(btrim(reason))>=5),
 recorded_at timestamptz NOT NULL,
 PRIMARY KEY(stock_id,revision),
 CHECK((funding='unknown' AND cost_kopecks IS NULL)
 OR (funding='partner' AND cost_kopecks IS NOT NULL AND cost_kopecks=0)
 OR (funding='platform' AND cost_kopecks IS NOT NULL))
);
REVOKE ALL ON sb78.box_cost_events FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.box_cost_events TO sb78_runtime;
CREATE INDEX IF NOT EXISTS premium_test_finance_payment_idx ON sb78.billing_ledger(payment_id,created_at)
 WHERE event_type IN ('premium_test_payment','premium_test_manual_review','premium_test_refund_review');
COMMIT;
