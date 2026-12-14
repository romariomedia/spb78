# SportBuddy78 — private Russian media stage

Date: 2026-12-14. Branch: migration/russian-supabase-1.
Status: isolated implementation, **NOT deployed and NOT connected to the public site or APK**.

## Implemented

- server/russian-media.js: server-only self-hosted Supabase Storage adapter; only explicit loopback endpoint; separate private bucket; rejects public buckets at startup.
- Server-generated per-owner keys; client-supplied paths and URLs cannot select storage objects.
- Authenticated private upload/read backed by sb78.media_assets in PostgreSQL. There are no public media URLs and no cross-account reads.
- MIME allowlist and basic binary signature checks: JPEG, PNG, WebP, MP4; stage caps 10 MiB images, **25 MiB MP4**. The production 100 MiB video flow is NOT implemented here.
- No unsigned browser uploads, no public signed links, no media served to other users. No direct Storage access from the client.
- Synthetic unit tests cover ownership, disallowed content, failure cleanup, nonpublic bucket check, local endpoint, and the isolated operator-only HTTP boundary.
- Disposable PostgreSQL CI checks private metadata, empty public_url and owner authorization with mocked Storage.

## Opt-in staging only

Existing operator-only stage remains bound to 127.0.0.1:3011 with its one-mailbox allowlist and operator secret. Media is NOT mounted unless a separate explicit opt-in is set.

Optional stage-only environment variables (do not commit values or share them in chat):

- SB_RUSSIAN_MEDIA_STAGE_ENABLED=yes
- SB_RUSSIAN_PRIVATE_MEDIA_BUCKET=sb78-private-media
- SB_SUPABASE_SERVICE_ROLE_KEY=(dedicated local Supabase service role secret, server-only)
- Existing SB_SUPABASE_LOCAL_URL (strict loopback); existing stage / PostgreSQL variables remain required.

The private bucket must be created and checked by an operator separately. This code never creates buckets, runs SQL on the VPS, exposes Supabase through nginx or changes the live app. A service-role key grants powerful storage capabilities: keep it in a protected process environment, never a browser/VITE variable or an APK. Do not enable this stage without a review of the bucket policy, key handling, actual storage API compatibility and backup/retention.

When enabled, private stage endpoints are POST /media/upload (raw binary with declared image/jpeg, image/png, image/webp or video/mp4) and GET /media/:id (owner only). Both require the existing stage operator header and verified local bearer account. Upload response contains only id, mediaType, mimeType and bytes. Owner-only reads deliberately do not satisfy public feed/avatar visibility needs.

## Not yet implemented / public release gates

1. Live app/client auth and transport integration (still Firebase); no site/APK cutover.
2. Actual private bucket deployment and real VPS upload/download smoke, manual security review.
3. Production video streaming, transcoding, malware/content moderation, image decoding and metadata sanitization, thumbnails, limits, rate control and quotas.
4. Distinct authorization models for public avatars/feed media versus private originals; public-dissemination consent rules and deletion/revocation.
5. Durable storage cleanup reconciliation for interrupted writes, lifecycle/retention/backup, orphan sweeper, monitoring.
6. Media in chats, trainings, stories, partner campaigns, profile verification, RUN result cards and catalog media.
7. Mobile support, safe handling of legacy APK clients, network/performance and abuse tests.

**Do not switch SB_MEDIA_STORAGE_MODE, start public uploads, apply a live deployment or touch the VPS during this preparation.**

Normalized image stage: opt in with SB_RUSSIAN_IMAGES_STAGE_ENABLED=yes (requires social and private media). Purpose-bound avatar/portfolio/feed-image JPEG normalization (768/1600 px, 24M input pixels, 10 MiB input, metadata stripped, no animated images), per-account serialized 20/24h and 100 total normalized image quota, owner-only revisioned photo references (max five portfolio), consent-scoped read for other active nonblocked accounts, feed publication asset ownership and existing publication consent, no direct bucket URLs. Read access is rechecked after storage I/O. Old evidence never qualifies as image; general raw media remains an operator-only route. Client returns Blob, caller must revoke object URLs, discard on logout and refresh when visibility changes. Feed image post and discovery references now exposed via session adapters. No public image routes, no avatar URL replacement in legacy UI, no automatic media cleanup or physical deletion yet; detached objects count against quota. Retention and deletion with retryable storage/database reconciliation, profile-photo UI, video transcoding and real VPS/storage tests remain launch gates. No production changes.

Cleanup stage (026): bounded operator-only dry run by default (`node ops/russian-media-cleanup.mjs`); physical removal requires `--apply` AND `SB_RUSSIAN_MEDIA_CLEANUP_ENABLED=yes` and private bucket verification. No scheduled task or VPS execution. Only registered normalized image assets with exact owner-generated keys, uploaded over seven days ago, no current avatar/portfolio reference, no non-removed post and no chat reference. Hidden posts and sport verification/general assets excluded. Account row lock and live-state checks prevent reattachment; durable queued state denies access before physical delete; retry with backoff and lease compare-and-set, tombstone retained. Total image quota excludes deleted assets, daily upload quota still counts them. Tombstones preserve audit/reference integrity; seven days is grace since upload, not since detach. Unregistered object orphans from ambiguous upload/commit failures, deleted-account assets, evidence retention, video processing and real Storage smoke still require separate policy and reconciliation. Operator must review dry-run and backup policy before enabling; no real media deletion performed.

Feed retention (027): exactly 30×24h from publication, independent of likes/edits. Expired posts hidden from normal feed, reactions and moderator restoration; feed-image access for other users requires at least one current active post. All ordinary active/hidden/author-removed posts are physically purged in bounded locked batches, including comments and likes via FK cascade; an atomic per-Moscow-day count of expired posts, image/video posts and reactions at purge remains, with no user/post IDs or content. Counts are final reactions attached at purge, not historical engagement events, not filtered by analytics exclusion, and not yet shown in the admin dashboard. Shared assets remain while a nonremoved reference exists; feed-only cleanup reuses 026 queues/backoff. Seven-day upload grace and bounded batches mean physical deletion may lag the cutoff. Owner raw-media route remains operator-only. New client exports retention notice and post expiry for UI integration. The planned 04:00 Moscow systemd timer and service are SAMPLE files (paths, dedicated user, env and node must be verified before installation); dry run by default, explicit apply env, private bucket check, max 1000 posts and 100 image deletion attempts per invocation, backlog counts logged. Do not install/enable on VPS yet. Video publishing/transcoding and video-specific deletion, stories, user-facing legal notice, evidence preservation policy for report/hold cases, real storage, backup retention and operational scheduling remain release gates. Ordinary hidden posts expire at 30 days; separate legal/evidence holds are not implemented. No real data deleted.

Video stage: explicitly enabled with SB_RUSSIAN_VIDEOS_STAGE_ENABLED=yes and private media/social, requires /usr/bin/ffmpeg and /usr/bin/ffprobe. MP4 input 25 MiB, max 30 seconds, input max 1920x1080 pixels in total (portrait accepted), max 60fps input; H.264/AAC MP4 output <=8 MiB, <=1280x720 or portrait, 30fps, metadata/chapters stripped, original not stored. Single process-local guard plus PostgreSQL advisory lock across workers, one encoding thread, 90s encode timeout, 3 uploads/day and 20 live/queued per account. Private temp files removed in finally; crash temp sweep, resource isolation/cgroups, real server capacity, upload admission before body buffering, malicious input hardening and load tests remain gates. No direct Storage URLs, no arbitrary raw MP4 publication. Owner draft preview / consent-scoped read, same 30-day feed cutoff, cleanup includes feed-video purpose and exact .mp4 keys. Client supports upload/read and video post; UI, thumbnail, adaptive streaming/range optimization, actual device tests not yet integrated. CI includes real ffmpeg synthetic fixture. No VPS deployment.
