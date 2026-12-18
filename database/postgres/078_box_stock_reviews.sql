BEGIN;
-- Append-only operator attestations. No automatic partner verification is implied.
CREATE TABLE IF NOT EXISTS sb78.box_stock_reviews (
 stock_id uuid NOT NULL REFERENCES sb78.box_stock(id),
 revision integer NOT NULL CHECK(revision>0),
 benefit_summary varchar(300) NOT NULL CHECK(length(btrim(benefit_summary))>=10),
 discount_kind text CHECK(discount_kind IN ('percent','rubles')),
 discount_value integer,
 evidence_reference varchar(200) NOT NULL CHECK(length(btrim(evidence_reference))>=5),
 reviewed_at timestamptz NOT NULL,
 review_until timestamptz NOT NULL,
 PRIMARY KEY(stock_id,revision),
 CHECK(review_until>reviewed_at AND review_until-reviewed_at<=interval '14 days'),
 CHECK((discount_kind IS NULL AND discount_value IS NULL) OR
       (discount_kind IS NOT NULL AND discount_value IS NOT NULL AND
        ((discount_kind='percent' AND discount_value BETWEEN 1 AND 100) OR
         (discount_kind='rubles' AND discount_value BETWEEN 1 AND 1000000))))
);
REVOKE ALL ON sb78.box_stock_reviews FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT ON sb78.box_stock_reviews TO sb78_runtime;
COMMIT;
