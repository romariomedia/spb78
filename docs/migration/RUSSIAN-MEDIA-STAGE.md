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
