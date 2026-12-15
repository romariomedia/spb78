BEGIN;
-- Record catalogue detachment observations, never remove media.
CREATE TABLE IF NOT EXISTS sb78.partner_media_detachments (
 kind text NOT NULL CHECK(kind IN ('image','video')),
 asset_id varchar(64) NOT NULL,
 detached_at timestamptz NOT NULL,
 PRIMARY KEY(kind,asset_id),
 CHECK((kind='image' AND asset_id ~ '^[a-f0-9]{64}$') OR (kind='video' AND asset_id ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'))
);
REVOKE ALL ON sb78.partner_media_detachments FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
GRANT SELECT ON sb78.partner_media_detachments TO sb78_runtime;
CREATE OR REPLACE FUNCTION sb78.observe_partner_media_detachment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE before_card text; after_card text; observed_at timestamptz;
BEGIN
 IF OLD.card IS NOT DISTINCT FROM NEW.card THEN RETURN NEW; END IF;
 before_card:=COALESCE(OLD.card::text,''); after_card:=COALESCE(NEW.card::text,'');
 observed_at:=clock_timestamp();
 -- Only already registered, scoped partner assets. Treat any remaining
 -- textual reference conservatively; the inventory rechecks all current cards.
 INSERT INTO sb78.partner_media_detachments(kind,asset_id,detached_at)
 SELECT 'image',a.id,observed_at FROM sb78.catalog_photo_assets a
 WHERE a.partner_owner_user_id IS NOT NULL AND a.partner_subject_type IN ('venue','massage') AND a.partner_subject_id IS NOT NULL
 AND strpos(before_card,a.id)>0 AND strpos(after_card,a.id)=0
 UNION ALL
 SELECT 'video',a.id::text,observed_at FROM sb78.media_assets a
 WHERE a.metadata->>'purpose'='partner-video' AND a.owner_user_id IS NOT NULL AND a.cleanup_state='live'
 AND strpos(before_card,a.id::text)>0 AND strpos(after_card,a.id::text)=0
 ON CONFLICT(kind,asset_id) DO UPDATE SET detached_at=GREATEST(sb78.partner_media_detachments.detached_at,EXCLUDED.detached_at);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION sb78.observe_partner_media_detachment() FROM PUBLIC,anon,authenticated,service_role,sb78_runtime;
DROP TRIGGER IF EXISTS observe_partner_media_detachment ON sb78.place_catalog;
CREATE TRIGGER observe_partner_media_detachment AFTER UPDATE OF card ON sb78.place_catalog FOR EACH ROW EXECUTE FUNCTION sb78.observe_partner_media_detachment();
DROP TRIGGER IF EXISTS observe_partner_media_detachment ON sb78.city_public_catalog;
CREATE TRIGGER observe_partner_media_detachment AFTER UPDATE OF card ON sb78.city_public_catalog FOR EACH ROW EXECUTE FUNCTION sb78.observe_partner_media_detachment();
DROP TRIGGER IF EXISTS observe_partner_media_detachment ON sb78.feed_partner_offers;
CREATE TRIGGER observe_partner_media_detachment AFTER UPDATE OF card ON sb78.feed_partner_offers FOR EACH ROW EXECUTE FUNCTION sb78.observe_partner_media_detachment();
COMMIT;
