BEGIN;
CREATE TABLE IF NOT EXISTS sb78.place_catalog (
 subject_type text NOT NULL CHECK(subject_type IN ('venue','massage')),
 subject_id varchar(180) NOT NULL,
 city text NOT NULL CHECK(city IN ('spb','khb')),
 card jsonb NOT NULL CHECK(jsonb_typeof(card)='object'),
 published boolean NOT NULL DEFAULT false,
 archived boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(subject_type,subject_id),
 CHECK(NOT archived OR NOT published)
);
CREATE INDEX IF NOT EXISTS place_catalog_city_idx ON sb78.place_catalog(subject_type,city,published,subject_id);
REVOKE ALL ON sb78.place_catalog FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.place_catalog TO sb78_runtime;
COMMIT;
