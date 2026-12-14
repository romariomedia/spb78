BEGIN;
CREATE TABLE IF NOT EXISTS sb78.city_public_catalog (
 kind text NOT NULL CHECK(kind IN ('destination','rink','event')),
 id varchar(180) NOT NULL,
 city text NOT NULL CHECK(city IN ('spb','khb')),
 card jsonb NOT NULL CHECK(jsonb_typeof(card)='object'),
 starts_at timestamptz,
 published boolean NOT NULL DEFAULT false,
 archived boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind,id),
 CHECK((kind='event')=(starts_at IS NOT NULL)),
 CHECK(NOT archived OR NOT published)
);
CREATE INDEX IF NOT EXISTS city_public_catalog_list_idx ON sb78.city_public_catalog(kind,city,id) WHERE published AND NOT archived;
REVOKE ALL ON sb78.city_public_catalog FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT,INSERT,UPDATE ON sb78.city_public_catalog TO sb78_runtime;
COMMIT;
