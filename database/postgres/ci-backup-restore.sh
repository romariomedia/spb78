#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PG_CONTAINER:?Disposable CI container required}"
[[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true ]] || { echo 'DISPOSABLE_CI_ONLY' >&2; exit 1; }
source ops/russian-db-backup-lib.sh
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
sb78_dump_schema "$PG_CONTAINER" "$tmp/sb78.dump"
sb78_validate_dump "$PG_CONTAINER" "$tmp/sb78.dump"
(cd "$tmp" && sha256sum sb78.dump > SHA256SUMS && sha256sum -c SHA256SUMS)
docker exec -u postgres "$PG_CONTAINER" createdb -w -U postgres -T template0 sb78_restore_ci
docker exec -i -u postgres "$PG_CONTAINER" pg_restore -w -U postgres -d sb78_restore_ci --exit-on-error --single-transaction < "$tmp/sb78.dump"
snapshot() {
  docker exec -i -u postgres "$PG_CONTAINER" psql -w -X -U postgres -d "$1" -At -v ON_ERROR_STOP=1 <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I',tablename,schemaname,tablename) FROM pg_tables WHERE schemaname='sb78' ORDER BY tablename
\gexec
SELECT format('SELECT %L,last_value,is_called FROM %I.%I',sequencename,schemaname,sequencename) FROM pg_sequences WHERE schemaname='sb78' ORDER BY sequencename
\gexec
SQL
}
snapshot postgres > "$tmp/source.counts"
snapshot sb78_restore_ci > "$tmp/restored.counts"
diff -u "$tmp/source.counts" "$tmp/restored.counts"
# Row-content digests in addition to counts; no synthetic row contents in logs.
# Identical canonical ordering and UTC settings for both disposable DBs.
digests() {
  local db="$1" table order digest
  for spec in "city_public_catalog:kind,id" "push_outbox:id" "maintenance_status:job" "chat_members:chat_id,user_id" "chat_messages:id" "feed_posts:id" "feed_comments:id" "box_partner_controls:owner_user_id" "box_stock:id" "box_cost_events:stock_id,revision" "box_usage_events:stock_id,fulfillment_revision,revision" "box_stock_reviews:stock_id,revision" "box_notifications:id" "training_integrity_signals:id" "training_checkin_challenges:user_id" "ascent_settings:id" "ascent_rewards:user_id"; do
    table="${spec%%:*}"; order="${spec#*:}"
    digest="$(docker exec -u postgres -e TZ=UTC "$PG_CONTAINER" psql -w -X -U postgres -d "$db" -At -v ON_ERROR_STOP=1 -c "COPY (SELECT to_jsonb(t)::text FROM sb78.$table t ORDER BY $order) TO STDOUT" | sha256sum)"
    printf '%s %s\n' "$table" "$digest"
  done
}
digests postgres > "$tmp/source.digests"
digests sb78_restore_ci > "$tmp/restored.digests"
diff -u "$tmp/source.digests" "$tmp/restored.digests"
docker exec -i -u postgres "$PG_CONTAINER" psql -w -X -U postgres -d sb78_restore_ci -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE r text;
BEGIN
  -- Incremental and replayed migrations must converge to least privilege.
  FOREACH r IN ARRAY ARRAY['sb78_runtime','sb78_api'] LOOP
    IF has_table_privilege(r,'sb78.notifications','DELETE')
      OR NOT has_table_privilege(r,'sb78.notifications','SELECT')
      OR NOT has_table_privilege(r,'sb78.notifications','INSERT')
      OR NOT has_table_privilege(r,'sb78.notifications','UPDATE')
      OR NOT has_sequence_privilege(r,'sb78.city_meeting_messages_message_seq_seq','USAGE')
      OR has_sequence_privilege(r,'sb78.city_meeting_messages_message_seq_seq','SELECT,UPDATE')
      OR NOT has_sequence_privilege(r,'sb78.chat_messages_message_seq_seq','USAGE')
      OR has_sequence_privilege(r,'sb78.chat_messages_message_seq_seq','SELECT,UPDATE')
    THEN RAISE EXCEPTION 'Unexpected notification or chat sequence privilege for %',r; END IF;
  END LOOP;
 IF to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL OR to_regclass('public.unrelated_project_sentinel') IS NOT NULL THEN
  RAISE EXCEPTION 'Non-project data restored';
 END IF;
 IF has_table_privilege('anon','sb78.presentation','SELECT') OR has_table_privilege('authenticated','sb78.presentation','SELECT') OR has_table_privilege('service_role','sb78.presentation','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','UPDATE') OR has_table_privilege('sb78_runtime','sb78.presentation','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected presentation privileges'; END IF;
 IF has_table_privilege('anon','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.partner_applications','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.partner_applications','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.partner_applications','status','UPDATE') OR has_column_privilege('sb78_runtime','sb78.partner_applications','owner_user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.partner_applications','details','UPDATE') OR has_table_privilege('sb78_runtime','sb78.partner_applications','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected partner onboarding privileges'; END IF;
  IF has_table_privilege('anon','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.ascent_settings','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_settings','enabled','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_settings','id','UPDATE') OR has_table_privilege('sb78_runtime','sb78.ascent_settings','INSERT,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected ascent settings privileges'; END IF;
  IF has_table_privilege('anon','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.ascent_rewards','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_rewards','medals_at_grant','INSERT') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','merch_status','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_rewards','merch_status','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','premium_until','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','medals_at_grant','UPDATE') OR has_table_privilege('sb78_runtime','sb78.ascent_rewards','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected ascent reward privileges'; END IF;
  IF (SELECT count(*) FROM information_schema.tables WHERE table_schema='sb78' AND table_type='BASE TABLE')<>103 THEN
  RAISE EXCEPTION 'Unexpected restored table count';
 END IF;
 IF (SELECT count(*) FROM sb78.city_meeting_messages)<10500 THEN
  RAISE EXCEPTION 'Synthetic load messages missing';
 END IF;
 IF has_schema_privilege('anon','sb78','USAGE') OR has_schema_privilege('authenticated','sb78','USAGE') OR has_schema_privilege('service_role','sb78','USAGE') OR NOT has_schema_privilege('sb78_runtime','sb78','USAGE') OR NOT has_table_privilege('sb78_runtime','sb78.users','SELECT') THEN
  RAISE EXCEPTION 'Unexpected restored access';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='sb78' AND table_name='push_outbox' AND column_name='delivered_token_hashes' AND data_type='jsonb' AND is_nullable='NO') OR to_regclass('sb78.push_outbox_expiring_idx') IS NULL OR to_regclass('sb78.chat_messages_visible_seq_idx') IS NULL OR to_regclass('sb78.feed_visible_comments_page_idx') IS NULL OR to_regclass('sb78.trainings_city_home_idx') IS NULL THEN RAISE EXCEPTION 'Missing restored performance or delivery schema'; END IF;
 IF has_table_privilege('sb78_runtime','sb78.maintenance_status','DELETE') OR has_table_privilege('anon','sb78.maintenance_status','SELECT') OR NOT has_function_privilege('sb78_runtime','sb78.retire_city_event_media(integer)','EXECUTE') OR has_function_privilege('anon','sb78.retire_city_event_media(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected restored maintenance privileges'; END IF;
 IF has_table_privilege('anon','sb78.training_checkin_challenges','SELECT') OR has_table_privilege('sb78_runtime','sb78.training_checkin_challenges','DELETE') OR has_column_privilege('sb78_runtime','sb78.training_checkin_challenges','user_id','UPDATE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_training_checkin_challenges(integer)','EXECUTE') OR has_function_privilege('anon','sb78.purge_expired_training_checkin_challenges(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected restored challenge privileges'; END IF;
 IF has_table_privilege('anon','sb78.training_integrity_signals','SELECT') OR has_table_privilege('sb78_runtime','sb78.training_integrity_signals','DELETE') OR has_column_privilege('sb78_runtime','sb78.training_integrity_signals','user_id','UPDATE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_training_integrity(integer)','EXECUTE') OR has_function_privilege('anon','sb78.purge_expired_training_integrity(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected restored training integrity privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_usage_events','SELECT') OR has_table_privilege('authenticated','sb78.box_usage_events','SELECT') OR has_table_privilege('service_role','sb78.box_usage_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_usage_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_usage_events','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_usage_events','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_usage_events','DELETE') THEN RAISE EXCEPTION 'Unexpected BOX usage privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_policy','SELECT') OR has_table_privilege('authenticated','sb78.box_policy','SELECT') OR has_table_privilege('service_role','sb78.box_policy','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_policy','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_policy','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_policy','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_policy','DELETE') THEN RAISE EXCEPTION 'Unexpected box_policy privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_reservations','SELECT') OR has_table_privilege('authenticated','sb78.box_reservations','SELECT') OR has_table_privilege('service_role','sb78.box_reservations','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_reservations','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_reservations','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_reservations','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_reservations','DELETE') THEN RAISE EXCEPTION 'Unexpected box_reservations privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_stock_reviews','SELECT') OR has_table_privilege('authenticated','sb78.box_stock_reviews','SELECT') OR has_table_privilege('service_role','sb78.box_stock_reviews','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_stock_reviews','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_stock_reviews','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_stock_reviews','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_stock_reviews','DELETE') THEN RAISE EXCEPTION 'Unexpected BOX review privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_cost_events','SELECT') OR has_table_privilege('authenticated','sb78.box_cost_events','SELECT') OR has_table_privilege('service_role','sb78.box_cost_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_cost_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_cost_events','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_cost_events','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_cost_events','DELETE') THEN RAISE EXCEPTION 'Unexpected restored finance cost privileges'; END IF;
 IF has_column_privilege('sb78_runtime','sb78.city_meeting_messages','content','UPDATE') OR has_table_privilege('sb78_runtime','sb78.admin_audit','DELETE') OR has_table_privilege('sb78_runtime','sb78.push_outbox','DELETE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_push_jobs(integer)','EXECUTE') OR has_function_privilege('anon','sb78.purge_expired_push_jobs(integer)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected restored privilege boundaries';
 END IF;
END $$;
SQL
echo "Private schema backup and isolated restore: table counts, sequences, selected row digests and permission boundaries match"
