-- CI-only assertions after applying migrations.
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(r,'sb78','USAGE') OR has_schema_privilege(r,'sb78','CREATE') OR
       has_table_privilege(r,'sb78.users','SELECT') THEN
      RAISE EXCEPTION 'Unexpected access to private SportBuddy data for %',r;
    END IF;
  END LOOP;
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
  IF (SELECT count(*) FROM public.unrelated_project_sentinel)<>1
      OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='users') THEN
    RAISE EXCEPTION 'Migration changed an unrelated schema';
  END IF;
 IF has_table_privilege('anon','sb78.presentation','SELECT') OR has_table_privilege('authenticated','sb78.presentation','SELECT') OR has_table_privilege('service_role','sb78.presentation','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.presentation','UPDATE') OR has_table_privilege('sb78_runtime','sb78.presentation','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected presentation privileges'; END IF;
  IF has_table_privilege('anon','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.partner_applications','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.partner_applications','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.partner_applications','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.partner_applications','status','UPDATE') OR has_column_privilege('sb78_runtime','sb78.partner_applications','owner_user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.partner_applications','details','UPDATE') OR has_table_privilege('sb78_runtime','sb78.partner_applications','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected partner onboarding privileges'; END IF;
  IF has_table_privilege('anon','sb78.business_listing_tariffs','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.business_listing_tariffs','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.business_listing_tariffs','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.business_listing_tariffs','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.business_listing_tariffs','npd_monthly_rub','UPDATE') OR has_column_privilege('sb78_runtime','sb78.business_listing_tariffs','subject_type','UPDATE') OR has_table_privilege('sb78_runtime','sb78.business_listing_tariffs','INSERT,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected business tariffs privileges'; END IF;
  IF has_table_privilege('anon','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.ascent_settings','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.ascent_settings','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_settings','enabled','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_settings','id','UPDATE') OR has_table_privilege('sb78_runtime','sb78.ascent_settings','INSERT,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected ascent settings privileges'; END IF;
  IF has_table_privilege('anon','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','sb78.ascent_rewards','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.ascent_rewards','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_rewards','medals_at_grant','INSERT') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','merch_status','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.ascent_rewards','merch_status','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','premium_until','UPDATE') OR has_column_privilege('sb78_runtime','sb78.ascent_rewards','medals_at_grant','UPDATE') OR has_table_privilege('sb78_runtime','sb78.ascent_rewards','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected ascent reward privileges'; END IF;
  IF NOT EXISTS (SELECT 1 FROM sb78.ascent_settings WHERE id=1 AND NOT enabled) OR EXISTS(SELECT 1 FROM sb78.ascent_rewards) THEN RAISE EXCEPTION 'Unexpected ascent release defaults'; END IF;
  IF (SELECT count(*) FROM information_schema.tables WHERE table_schema='sb78' AND table_type='BASE TABLE')<>103 THEN
    RAISE EXCEPTION 'Unexpected private table count (expected 103)';
  END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.training_checkin_challenges','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.training_checkin_challenges','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.training_checkin_challenges','consumed_at','UPDATE') OR has_column_privilege('sb78_runtime','sb78.training_checkin_challenges','user_id','UPDATE') OR has_table_privilege('sb78_runtime','sb78.training_checkin_challenges','DELETE,TRUNCATE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_training_checkin_challenges(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected check-in challenge privileges'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.training_integrity_signals','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.training_integrity_signals','kind','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.training_integrity_signals','outcome','UPDATE') OR has_column_privilege('sb78_runtime','sb78.training_integrity_signals','user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.training_integrity_signals','outcome','INSERT') OR has_table_privilege('sb78_runtime','sb78.training_integrity_signals','DELETE') OR has_table_privilege('sb78_runtime','sb78.training_integrity_signals','TRUNCATE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_training_integrity(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected training integrity privileges'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_notifications','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_notifications','INSERT') OR NOT has_column_privilege('sb78_runtime','sb78.box_notifications','read_at','UPDATE') OR has_column_privilege('sb78_runtime','sb78.box_notifications','visible_at','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_notifications','DELETE') THEN RAISE EXCEPTION 'Unexpected BOX notification privileges'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_partner_controls','SELECT') OR NOT has_column_privilege('sb78_runtime','sb78.box_partner_controls','paused','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_partner_controls','DELETE') OR has_column_privilege('sb78_runtime','sb78.box_partner_controls','owner_user_id','UPDATE') OR has_column_privilege('sb78_runtime','sb78.box_stock','partner_attributed','UPDATE') THEN RAISE EXCEPTION 'Unexpected BOX partner control privileges'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_fulfillment_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_fulfillment_events','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_fulfillment_events','TRUNCATE') THEN RAISE EXCEPTION 'Unexpected BOX fulfillment privileges'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_table_privilege(r,'sb78.box_usage_events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected public usage privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_cost_events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected public finance privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_policy','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected public finance privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_reservations','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Unexpected public finance privileges'; END IF;
    IF has_table_privilege(r,'sb78.training_checkin_challenges','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_function_privilege(r,'sb78.purge_expired_training_checkin_challenges(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected public challenge privileges'; END IF;
    IF has_table_privilege(r,'sb78.training_integrity_signals','SELECT') OR has_column_privilege(r,'sb78.training_integrity_signals','outcome','UPDATE') OR has_function_privilege(r,'sb78.purge_expired_training_integrity(integer)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected public integrity privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_notifications','SELECT') OR has_column_privilege(r,'sb78.box_notifications','read_at','UPDATE') THEN RAISE EXCEPTION 'Unexpected public BOX notifications privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_partner_controls','SELECT') OR has_column_privilege(r,'sb78.box_partner_controls','paused','UPDATE') THEN RAISE EXCEPTION 'Unexpected public BOX partner control privileges'; END IF;
    IF has_table_privilege(r,'sb78.box_fulfillment_events','SELECT') OR has_table_privilege(r,'sb78.box_fulfillment_events','INSERT') THEN RAISE EXCEPTION 'Unexpected public BOX fulfillment privileges'; END IF;
  END LOOP;
  IF to_regclass('sb78.push_outbox_expiring_idx') IS NULL OR to_regclass('sb78.push_devices_active_recent_idx') IS NULL THEN RAISE EXCEPTION 'Missing push delivery indexes'; END IF;
  IF to_regclass('sb78.chat_members_active_user_idx') IS NULL OR to_regclass('sb78.chat_messages_order_idx') IS NULL OR to_regclass('sb78.chat_messages_unread_sender_idx') IS NULL OR to_regclass('sb78.chat_messages_visible_seq_idx') IS NULL THEN RAISE EXCEPTION 'Missing chat read indexes'; END IF;
  IF to_regclass('sb78.feed_visible_comments_page_idx') IS NULL OR to_regclass('sb78.feed_visible_posts_cursor_idx') IS NULL THEN RAISE EXCEPTION 'Missing feed read indexes'; END IF;
  IF to_regclass('sb78.trainings_city_home_idx') IS NULL OR to_regclass('sb78.training_members_joined_user_idx') IS NULL OR to_regclass('sb78.city_public_events_window_idx') IS NULL THEN RAISE EXCEPTION 'Missing read path indexes'; END IF;
  IF has_table_privilege('sb78_runtime','sb78.maintenance_status','DELETE') OR has_table_privilege('sb78_runtime','sb78.maintenance_status','TRUNCATE') OR NOT has_table_privilege('sb78_runtime','sb78.maintenance_status','SELECT') THEN RAISE EXCEPTION 'Unexpected maintenance status privileges'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF has_table_privilege(r,'sb78.maintenance_status','SELECT') OR has_table_privilege(r,'sb78.maintenance_status','UPDATE') THEN RAISE EXCEPTION 'Unexpected public maintenance status privileges'; END IF;
  END LOOP;
  IF NOT has_function_privilege('sb78_runtime','sb78.retire_city_event_media(integer)','EXECUTE') OR has_table_privilege('sb78_runtime','sb78.catalog_photo_assets','DELETE') OR has_table_privilege('sb78_runtime','sb78.event_retention_daily','INSERT') OR has_table_privilege('sb78_runtime','sb78.event_retention_daily','UPDATE') OR has_table_privilege('sb78_runtime','sb78.event_retention_daily','DELETE') OR has_table_privilege('sb78_runtime','sb78.event_static_poster_review','DELETE') OR has_table_privilege('sb78_runtime','sb78.event_poster_candidates','DELETE') THEN
    RAISE EXCEPTION 'Unexpected event media retention privileges';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_function_privilege(r,'sb78.retire_city_event_media(integer)','EXECUTE') OR has_table_privilege(r,'sb78.event_poster_candidates','SELECT') OR has_table_privilege(r,'sb78.event_retention_daily','SELECT') OR has_table_privilege(r,'sb78.event_static_poster_review','SELECT') THEN
      RAISE EXCEPTION 'Unexpected public event retention privileges';
    END IF;
  END LOOP;
  IF NOT has_table_privilege('sb78_runtime','sb78.training_credits','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.training_credits','INSERT') OR has_table_privilege('sb78_runtime','sb78.training_credits','UPDATE') OR has_table_privilege('sb78_runtime','sb78.training_credits','DELETE') OR has_table_privilege('sb78_runtime','sb78.training_credits','TRUNCATE') THEN
    RAISE EXCEPTION 'Training credits must be append-only for runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.public_consent_events','UPDATE') OR has_table_privilege('sb78_runtime','sb78.public_consent_events','DELETE') OR NOT has_table_privilege('sb78_runtime','sb78.public_consent_events','INSERT') THEN
    RAISE EXCEPTION 'Consent evidence must be append-only for runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.admin_audit','UPDATE') OR has_table_privilege('sb78_runtime','sb78.admin_audit','DELETE') OR has_table_privilege('sb78_runtime','sb78.admin_audit','TRUNCATE') OR NOT has_table_privilege('sb78_runtime','sb78.admin_audit','INSERT') THEN
    RAISE EXCEPTION 'Administrative audit must be append-only for runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.admin_sessions','UPDATE') OR has_table_privilege('sb78_runtime','sb78.admin_sessions','TRUNCATE') OR has_table_privilege('sb78_runtime','sb78.admin_otp_state','DELETE') THEN
    RAISE EXCEPTION 'Unexpected administrative authentication privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.trainer_listing_entitlements','DELETE') OR has_table_privilege('sb78_runtime','sb78.trainer_listing_entitlements','TRUNCATE') THEN
    RAISE EXCEPTION 'Unexpected listing entitlement privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.run_trace_chunks','UPDATE') OR has_table_privilege('sb78_runtime','sb78.deleted_runs','DELETE') OR has_table_privilege('sb78_runtime','sb78.personal_runs','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected RUN storage privileges';
  END IF;
 IF has_table_privilege('anon','sb78.box_usage_events','SELECT') OR has_table_privilege('authenticated','sb78.box_usage_events','SELECT') OR has_table_privilege('service_role','sb78.box_usage_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_usage_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_usage_events','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_usage_events','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_usage_events','DELETE') THEN RAISE EXCEPTION 'Unexpected BOX usage privileges'; END IF;
 IF has_table_privilege('anon','sb78.box_stock_reviews','SELECT') OR has_table_privilege('authenticated','sb78.box_stock_reviews','SELECT') OR has_table_privilege('service_role','sb78.box_stock_reviews','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_stock_reviews','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_stock_reviews','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_stock_reviews','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_stock_reviews','DELETE') THEN RAISE EXCEPTION 'Unexpected BOX review privileges'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_policy','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_policy','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_policy','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_policy','DELETE') OR has_table_privilege('sb78_runtime','sb78.box_policy','TRUNCATE') THEN RAISE EXCEPTION 'BOX policy and reservations must be append-only'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_reservations','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_reservations','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_reservations','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_reservations','DELETE') OR has_table_privilege('sb78_runtime','sb78.box_reservations','TRUNCATE') THEN RAISE EXCEPTION 'BOX policy and reservations must be append-only'; END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.box_cost_events','SELECT') OR NOT has_table_privilege('sb78_runtime','sb78.box_cost_events','INSERT') OR has_table_privilege('sb78_runtime','sb78.box_cost_events','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_cost_events','DELETE') OR has_table_privilege('sb78_runtime','sb78.box_cost_events','TRUNCATE') THEN
    RAISE EXCEPTION 'BOX cost history privileges invalid';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.billing_ledger','UPDATE') OR has_table_privilege('sb78_runtime','sb78.billing_ledger','DELETE') OR has_table_privilege('sb78_runtime','sb78.billing_ledger','TRUNCATE') THEN
    RAISE EXCEPTION 'Billing ledger must be append-only for runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.box_claims','DELETE') OR has_table_privilege('sb78_runtime','sb78.box_stock','UPDATE') OR has_column_privilege('sb78_runtime','sb78.box_stock','quality_verified_at','UPDATE') OR has_column_privilege('sb78_runtime','sb78.box_stock','redeem_until','UPDATE') OR has_column_privilege('sb78_runtime','sb78.box_stock','partner_owner_user_id','UPDATE') OR has_table_privilege('sb78_runtime','sb78.box_fulfillment_events','DELETE') OR has_table_privilege('sb78_runtime','sb78.box_fulfillment_events','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected reward inventory privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.premium_payment_intents','DELETE') OR has_column_privilege('sb78_runtime','sb78.premium_payment_intents','amount_rub','UPDATE') THEN
    RAISE EXCEPTION 'Payment intent snapshot must be immutable';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.business_listing_accounts','DELETE') THEN
    RAISE EXCEPTION 'Business accounts must not be deleted by runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.business_contracts','UPDATE') OR has_table_privilege('sb78_runtime','sb78.business_contracts','DELETE') OR has_table_privilege('sb78_runtime','sb78.business_contracts','TRUNCATE') THEN
    RAISE EXCEPTION 'Business contract snapshots must be append-only';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.business_payment_intents','DELETE') OR has_column_privilege('sb78_runtime','sb78.business_payment_intents','snapshot','UPDATE') THEN
    RAISE EXCEPTION 'Business payment snapshot must be immutable';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.business_metric_days','DELETE') OR has_table_privilege('sb78_runtime','sb78.business_metric_dedup','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected CRM metric privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.place_catalog','DELETE') THEN
    RAISE EXCEPTION 'Catalog archive tombstones must be preserved';
  END IF;
  IF has_column_privilege('sb78_runtime','sb78.city_meeting_messages','content','UPDATE') OR has_table_privilege('sb78_runtime','sb78.city_meeting_messages','DELETE') OR NOT has_column_privilege('sb78_runtime','sb78.city_meeting_messages','moderation_hidden','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected city message moderation privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.push_outbox','DELETE') OR NOT has_function_privilege('sb78_runtime','sb78.purge_expired_push_jobs(integer)','EXECUTE') OR has_function_privilege('anon','sb78.purge_expired_push_jobs(integer)','EXECUTE') OR has_function_privilege('authenticated','sb78.purge_expired_push_jobs(integer)','EXECUTE') OR has_function_privilege('service_role','sb78.purge_expired_push_jobs(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected push retention privileges';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.meeting_violations','DELETE') OR has_column_privilege('sb78_runtime','sb78.meeting_violations','level','UPDATE') OR has_column_privilege('sb78_runtime','sb78.match_meetings','starts_at','UPDATE') OR NOT has_column_privilege('sb78_runtime','sb78.meeting_violations','revoked_at','UPDATE') THEN RAISE EXCEPTION 'Unexpected meeting reliability privileges'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF has_table_privilege(r,'sb78.match_meetings','SELECT') OR has_table_privilege(r,'sb78.meeting_violations','SELECT') OR has_table_privilege(r,'sb78.meeting_violations','INSERT') THEN RAISE EXCEPTION 'Unexpected public meeting reliability privileges'; END IF;
  END LOOP;
  IF has_table_privilege('sb78_runtime','sb78.chat_reports','DELETE') OR has_column_privilege('sb78_runtime','sb78.chat_reports','excerpt','UPDATE') THEN
    RAISE EXCEPTION 'Complaint evidence must be immutable for runtime';
  END IF;
  IF has_table_privilege('sb78_runtime','sb78.feed_expired_daily','DELETE') OR has_table_privilege('sb78_runtime','sb78.feed_expired_daily','TRUNCATE') THEN
    RAISE EXCEPTION 'Expired feed aggregates cannot be deleted by runtime';
  END IF;
  IF to_regclass('sb78.stories') IS NULL OR to_regclass('sb78.feed_partner_offers') IS NULL THEN
    RAISE EXCEPTION 'Missing story or partner table';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_table_privilege(r,'sb78.stories','SELECT') OR has_table_privilege(r,'sb78.stories','INSERT') OR has_table_privilege(r,'sb78.feed_partner_offers','SELECT') OR has_table_privilege(r,'sb78.partner_ad_requests','SELECT') OR has_table_privilege(r,'sb78.partner_ad_requests','INSERT') OR has_table_privilege(r,'sb78.campaign_image_assets','SELECT') OR has_table_privilege(r,'sb78.campaign_image_assets','INSERT') OR has_table_privilege(r,'sb78.campaign_archive_confirmations','SELECT') OR has_table_privilege(r,'sb78.campaign_archive_confirmations','INSERT') OR has_table_privilege(r,'sb78.campaign_video_assets','SELECT') OR has_table_privilege(r,'sb78.campaign_video_assets','INSERT') OR has_table_privilege(r,'sb78.campaign_video_archive_confirmations','SELECT') OR has_table_privilege(r,'sb78.campaign_video_archive_confirmations','INSERT') THEN
      RAISE EXCEPTION 'Unexpected public role access to stories or partners';
    END IF;
  END LOOP;
  IF NOT has_table_privilege('sb78_runtime','sb78.feed_partner_offers','SELECT') OR has_table_privilege('sb78_runtime','sb78.feed_partner_offers','INSERT') OR has_table_privilege('sb78_runtime','sb78.feed_partner_offers','UPDATE') OR has_table_privilege('sb78_runtime','sb78.feed_partner_offers','DELETE') THEN
    RAISE EXCEPTION 'Partner catalogue must be read only for runtime';
  END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.campaign_image_assets','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.campaign_image_assets','SELECT') OR has_table_privilege('sb78_runtime','sb78.campaign_image_assets','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_image_assets','DELETE') THEN
    RAISE EXCEPTION 'Unexpected campaign image privileges';
  END IF;
  IF NOT has_column_privilege('sb78_runtime','sb78.campaign_image_assets','is_cover','UPDATE') OR has_column_privilege('sb78_runtime','sb78.campaign_image_assets','content','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected campaign cover privileges';
  END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.campaign_archive_confirmations','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.campaign_archive_confirmations','SELECT') OR has_table_privilege('sb78_runtime','sb78.campaign_archive_confirmations','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_archive_confirmations','DELETE') THEN
    RAISE EXCEPTION 'Campaign archive confirmations must be append-only';
  END IF;
  IF NOT has_function_privilege('sb78_runtime','sb78.retire_archived_campaign_images(integer)','EXECUTE') OR has_function_privilege('anon','sb78.retire_archived_campaign_images(integer)','EXECUTE') OR has_function_privilege('authenticated','sb78.retire_archived_campaign_images(integer)','EXECUTE') OR has_function_privilege('service_role','sb78.retire_archived_campaign_images(integer)','EXECUTE') OR has_table_privilege('sb78_runtime','sb78.campaign_image_retirement_receipts','INSERT') OR has_table_privilege('sb78_runtime','sb78.campaign_image_retirement_receipts','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_image_retirement_receipts','DELETE') THEN
    RAISE EXCEPTION 'Unexpected campaign retirement privileges';
  END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.campaign_video_assets','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.campaign_video_assets','SELECT') OR has_table_privilege('sb78_runtime','sb78.campaign_video_assets','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_video_assets','DELETE') THEN
    RAISE EXCEPTION 'Unexpected campaign video privileges';
  END IF;
  IF NOT has_column_privilege('sb78_runtime','sb78.campaign_video_assets','is_selected','UPDATE') OR has_column_privilege('sb78_runtime','sb78.campaign_video_assets','content','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected campaign video selection privileges';
  END IF;
  IF NOT has_table_privilege('sb78_runtime','sb78.campaign_video_archive_confirmations','INSERT') OR NOT has_table_privilege('sb78_runtime','sb78.campaign_video_archive_confirmations','SELECT') OR has_table_privilege('sb78_runtime','sb78.campaign_video_archive_confirmations','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_video_archive_confirmations','DELETE') THEN
    RAISE EXCEPTION 'Video archive confirmations must be append-only';
  END IF;
  IF NOT has_function_privilege('sb78_runtime','sb78.retire_archived_campaign_videos(integer)','EXECUTE') OR has_function_privilege('anon','sb78.retire_archived_campaign_videos(integer)','EXECUTE') OR has_function_privilege('authenticated','sb78.retire_archived_campaign_videos(integer)','EXECUTE') OR has_function_privilege('service_role','sb78.retire_archived_campaign_videos(integer)','EXECUTE') OR NOT has_table_privilege('sb78_runtime','sb78.campaign_video_retirement_receipts','SELECT') OR has_table_privilege('sb78_runtime','sb78.campaign_video_retirement_receipts','INSERT') OR has_table_privilege('sb78_runtime','sb78.campaign_video_retirement_receipts','UPDATE') OR has_table_privilege('sb78_runtime','sb78.campaign_video_retirement_receipts','DELETE') THEN
    RAISE EXCEPTION 'Unexpected campaign video retirement privileges';
  END IF;
  IF (SELECT rolcanlogin FROM pg_roles WHERE rolname='sb78_api') THEN
    RAISE EXCEPTION 'Provisioning unexpectedly enabled login';
  END IF;
END $$;
-- Deliberately public, disposable credential for this isolated CI service only.
ALTER ROLE sb78_api LOGIN PASSWORD 'fixture-ci-db-password-123';

DO $$ BEGIN
 IF NOT has_table_privilege('sb78_runtime','sb78.partner_media_detachments','SELECT')
 OR has_table_privilege('sb78_runtime','sb78.partner_media_detachments','INSERT')
 OR has_table_privilege('sb78_runtime','sb78.partner_media_detachments','UPDATE')
 OR has_table_privilege('sb78_runtime','sb78.partner_media_detachments','DELETE')
 OR has_table_privilege('anon','sb78.partner_media_detachments','SELECT')
 OR has_table_privilege('authenticated','sb78.partner_media_detachments','SELECT')
 OR has_table_privilege('service_role','sb78.partner_media_detachments','SELECT')
 OR has_function_privilege('sb78_runtime','sb78.observe_partner_media_detachment()','EXECUTE')
 THEN RAISE EXCEPTION 'Partner media observation privilege boundary'; END IF;
END $$;
