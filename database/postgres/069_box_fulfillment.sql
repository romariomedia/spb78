BEGIN;
-- This history belongs to an issued award, not the available inventory.
-- No runtime update/delete permission; account deletion cascades from box_claims.
CREATE TABLE IF NOT EXISTS sb78.box_fulfillment_events (
 stock_id uuid NOT NULL REFERENCES sb78.box_claims(stock_id) ON DELETE CASCADE,
 revision integer NOT NULL CHECK(revision>0),
 action text NOT NULL CHECK(action IN ('reported','received','resolved')),
 actor text NOT NULL CHECK(actor IN ('owner','admin')),
 reason text CHECK(reason IN ('partner_refused','cannot_contact','terms_mismatch','other')),
 message varchar(500),
 created_at timestamptz NOT NULL,
 PRIMARY KEY(stock_id,revision),
 CHECK (
  (action='reported' AND actor='owner' AND reason IS NOT NULL AND message IS NULL)
  OR (action='received' AND reason IS NULL AND ((actor='owner' AND message IS NULL) OR (actor='admin' AND message IS NOT NULL AND length(btrim(message))>=5)))
  OR (action='resolved' AND actor='admin' AND reason IS NULL AND message IS NOT NULL AND length(btrim(message))>=5)
 )
);
REVOKE ALL ON sb78.box_fulfillment_events FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.box_fulfillment_events TO sb78_runtime;
COMMIT;
