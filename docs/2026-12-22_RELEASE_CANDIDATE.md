# SportBuddy78 — release candidate, 22 December 2026

- Activity: list/map views and sport filter; shared coordinates group markers; items without coordinates stay selectable in the list. Both city and training maps retain opt-in street tiles and an offline-coordinate fallback. Request referrer policy is `origin` only for requested OpenStreetMap tile images (the site path, profile and GPS coordinates are not sent as request referrer). OSM attribution retained. Short marker animations are CSS-only and disabled for reduced motion. Camera position remains synchronous on data/filter changes to avoid mobile lifecycle races.
- Admin: overview, quick actions and evidence-only NPD receipt registry. Test Robokassa verified its signed result against the separate disposable database. Production checkout and revenue remain disabled; no real NPD receipts were issued during the test.
- Ordinary publication eligibility: authenticated and active member with confirmed linked email, adult/gender registration, two-character name, supported city, sport, bio of at least ten characters, and valid live owned avatar plus at least one separately attached portfolio image. Check current DB references and permissions on every feed/story write (including story upload). Existing manually verified active profiles retain access. Publication consent remains mandatory; ordinary publishing is free. No automatic verification badge, biometric analysis, or sports achievement approval. Sports ID rank/achievement review remains a manual workflow.
- User-facing profile state reports whether publication requirements are fulfilled, and invalidating/removing an attachment closes access at the next backend check. No database migration or changes to payment toggles are required for these code changes.

Do not deploy until the candidate checks pass, the current server services are inventoried and existing configuration/backups are verified; preserve all production credentials, routes, admin mTLS and the separately hosted Robokassa test service.

## Product access decision
Training creation, enrollment and member group chat are available to active accounts without a Premium subscription, including after the beta cutoff. The same 20 creations per rolling 24 hours anti-spam ceiling applies to all organizers; idempotent retries remain valid. Safety, capacity, check-in/credit and disciplinary restrictions are unchanged. Premium advertises BOX, the removal of its free mutual-match quota and the other currently implemented privileges. Business partner monetization is the initial commercial priority; live checkout and business toggles remain off pending validation.

## Open community
Following the owner's confirmation, the migrated community is free: feed and stories after publication-profile eligibility; friends requests/acceptance; and direct messaging for mutual friendships, accepted match invitations or allowed trainer bookings only. The existing bilateral consent, block, suspension, message rate and media restrictions remain. New anti-spam limits are 10 feed posts and 20 friendship requests per rolling 24 hours; existing 5 stories per 24 hours remains. Premium lifts the member's free mutual-match quota and provides BOX and other club privileges. These changes do not modify any legacy service or activate real charges.

## Official training operations and adoption
The admin calendar supports one confirmed session or up to eight weekly drafts, published individually with a reason, revision protection, change/cancellation notices to joined members and existing chat archival. Completion requires an actual attendance check-in and an elapsed training window; the unchanged member credit path prevents additional reward grants. The dashboard shows actual registrations-to-booking, credited participants, repeats, held/due sessions and official upcoming sessions, excluding demo and excluded accounts.

## Server-controlled presentation
The admin “Управление приложением” section publishes optional showcase preferences for each city: trainers, recovery, leisure, rinks, city events, home events, partner showcase, and upcoming home trainings. A typed, versioned record is stored in the existing presentation table and audited; stale writes fail. The Android/web client receives it through the existing presentation refresh on focus or every two minutes while visible. Existing core navigation, access controls, bookings, direct links, reports, commercial switches, and user-authored drafts are not removed by these settings. All defaults are visible and one city can be restored to defaults independently. Arbitrary executable code and URLs are not accepted. The final compatible APK must contain this client support once; future content and supported switches require no new APK. A new APK remains necessary for new native permissions, SDK upgrades, or new code paths.

## Home layout and announcements
The dedicated admin “Главная и объявления” section changes the order of the four existing home blocks, separately by city, without replacing mandatory navigation. A city-specific plain-text announcement may be scheduled for a local time window of up to 90 days, previewed, published or removed. No automatic push or email is sent. The existing presentation refresh propagates the versioned config to the compatible client, and visible announcements automatically expire even offline. The layout and the two notices are written atomically (coherent revision across the three existing presentation rows); invalid or torn public data falls back to default. Audit and explicit confirmation required.

## Remote sports catalogue
The admin “Виды спорта” section publishes up to 80 unique labels, supports adding, ordering and archiving, and never renames or deletes an already published identity. Running and active leisure are always available. New profile choices, discovery and activity filters, training forms, the official calendar and trainer specializations receive the live catalogue. Existing archived selections and historical records remain usable. Trainer saves enforce active catalogue membership for new specializations, preserve an existing archived selection and do not revoke verification just because admin order changes. The fixed eight existing presentation slots are read as one revision and written in one transaction; each record is bounded to 480 characters. No database migration or live data change is required.

## Server activity limits
The admin “Лимиты активности” section adjusts rolling 24-hour quotas for new trainings (1–30), feed posts (1–20), stories (1–10), and friend requests (1–40). Default values 20/10/5/20 remain unchanged; enforcement is inside the existing database transactions and applies equally to free and Premium accounts. Existing records, retried idempotent requests, accepted friend requests, check-in, safety and fraud protections are unaffected. Invalid or missing rules fall back to bounded defaults. The compatible client refreshes displayed story limits and uses non-hardcoded quota error text.

## City-specific welcome artwork and verified leisure galleries
The six welcome-modal topics, home banner and feed banner have separate SPb/Khabarovsk presentation slots (editable in the admin; general text remains fallback unless a city variant is published). The compatible client chooses the city from the authenticated account, uses local photo-based branded city artwork and retains photo credits with source and license links. Built-in AI generation quota was exhausted; the initial artwork uses real licensed Wikimedia Commons photographs, not fabricated photos of athletes or venues. The dark/lime UI overlay is separate from the photographic files. Any later generated promotional artwork can replace a city slot via the existing admin publisher without another APK.
The additional create-only leisure collection contains five Petersburg and four Khabarovsk places with actual multi-photo galleries, original short descriptions, source links, price where evidenced, practical and seasonal restrictions. Gallery credits are shown per active photo. No ratings are fabricated. Unverified seasonal prices and dates are not promised; photos depict the location as photographed, not current conditions. Existing records are preserved on import. Do not execute import on live VPS until the owner authorizes the release.

## Recovery catalogue
A dedicated recovery selection contains pools, SPA/therms, massage, confirmed cold plunge offerings and separately labelled medical barotherapy. Admin can edit categories, coordinates of public organizations (never private practitioner coordinates), actual third-party rating, count semantics, official and price sources/dates, photo notice and medical license evidence. None is automatically marked as a partner or promoted. The visible catalogue uses third-party rating snapshots dated 22 December 2026; no rating is fabricated. Nineteen release-ready candidate cards and two unpublished medical drafts were prepared. License details for the two drafts must be verified before admin may publish. For the two institutional medical records, published service and official license extracts were reviewed; the extract date and source remain visible, and the rating is for the medical institution, not the procedure. No treatment claims, recommendation to self-administer, or automatic booking. The public client links to the provider.
Most commercial venue photos had no confirmed reuse rights; the locally bundled stock images are clearly marked thematic, not actual interiors. Per-photo author/license links are available, plus one actual archival 2013 Nautilus exterior. Never use a photo from the business website or map reviews as a free licensed asset. Import is create-only and supports both cities and medical draft state without modifying production.

## Existing admin Premium grants
The existing free manual grant now searches active accounts by name or exact ID through the authenticated moderation directory, displays the recipient and current expiry, requires an explicit confirmation, validates 1–730 whole days and a reason, and reports the server-confirmed expiry. Its inputs are separate from partner CRM actions. An uncertain response preserves the exact request for an idempotent retry; fields are locked until retry or an explicitly acknowledged closure. No new endpoint, database migration, payment activation or automatic grant was added. The existing grant transaction and audit log remain authoritative.

## Map visual polish
The existing city and training maps retain opt-in OpenStreetMap street tiles, address-only markers and the coordinate-only fallback. The street tile pane uses a dark, subdued palette independently of controls; category pictograms, larger tap targets, city label, high-contrast dark popups, zoom and readable attribution are styled consistently with the application. Tile opt-in is shown above the map rather than below an unexplained grid. The isolated APK still does not contact the external provider. Added browser checks for popup contrast, marker size, category icons, map controls, tile-only filtering and popup screenshots; fixture tests intentionally block external tile requests. Actual street imagery needs real-device visual verification before release.

## Final release checks: public Android and recovery map
All 19 published recovery records now carry verified public address-level coordinates, documented in `docs/2026-12-22_RECOVERY_COORDINATES.md`; two hidden medical drafts stay unpinned. The existing city map groups entries sharing a coordinate and opens the selected recovery card. Disposable DB checks confirm normalization and public coordinate round-trip. Browser tests select the Khabarovsk recovery map and both cards in the same mall, then open the exact selected card. The existing unsigned production Android CI workflow now runs on the release candidate branch too, without signing credentials. Do not equate its unsigned build check with device acceptance. In a production-profile 360 px preview compare the same marker with street tiles off and on (actual streets, legible labels and OSM attribution), confirm no request before consent, and exercise training in SPb and recovery in Khabarovsk, zoom, card open/back and list fallback; the closed Android VPN/offline builds intentionally cannot validate real tiles. Repeat on the single final signed candidate before RuStore. No VPS config, data or payment mode is changed by these source updates.

## APK-stable checkout bridge (v52)
Premium monthly/yearly and business listing monthly/yearly/promotion now read strict
boolean server capabilities, request a current-price order with an idempotency UUID
via authenticated `POST /api/checkout/start`, then offer an explicit second click
to open only `https://sportbuddy78.pro/pay/<64 lowercase hex>`. The Android bridge
opens the external system browser and independently validates that URL; it never
passes a session token, provider domain, card data or a payment success back into
the app. Orders are not deemed paid by navigation, and the user may refresh their
server state after returning. No dependency or database schema change.

The production service intentionally uses a **null checkout provider**. Both
availability flags are therefore false even if prior settings somehow say true.
The administrator's Economy panel reads real readiness and persists separately
audited, revision-checked launch/stop flags in the existing protected presentation
table. Enabling is rejected unless a provider is actually ready. BOX remains
independent and unchanged. The isolated test gateway is not exposed.

### Server-only activation work after merchant approval
- Register the reviewed live checkout adapter (production only, never reuse the
  isolated Robokassa test service or test credentials). Wire its readiness into
  the operator admin and public API; leave both launch flags false.
- Adapter must transactionally validate price revision, ownership, suspension,
  business legal/offer acceptance and product eligibility, reserve a unique
  idempotent order, and return a short-lived first-party URL, amount, RUB,
  requestId and expiry. No client-supplied amount or entitlement is authoritative.
- Implement the first-party `/pay/<token>` landing endpoint server-side. It must
  be unguessable and short-lived, forbid open redirects, never expose session
  tokens, suppress URL/token logging and referrers, display the exact purchase
  terms before the provider page, and safely support browser cancellation.
- Reconcile only the cryptographically validated provider result/callback with an
  atomic idempotent entitlement and ledger update; preserve NPD receipt status
  separately and reconcile refunds. Test mismatch, replay, duplicate callback,
  stale prices, paused listing, interrupted checkout and actual receipt.
- Only after a successful isolated rehearsal and live merchant/receipt readiness,
  explicit operator approval is needed to enable new payment creation. Turning
  off new purchases must not block settlement or refunds of existing orders.
  Declare the chosen external payment solution in RuStore Console before publishing.
- The APK protocol above is fixed; a compatible server implementation needs no
  Android rebuild, but the live payment adapter and landing route are **not
  implemented or enabled** in this candidate.

## Web-only Android download
The migrated production website exposes the stable same-origin download link
`/downloads/sportbuddy78.apk` on the signed-out entry screen and in Profile.
Native Capacitor and isolated stage clients never render it. The web release is
independent of an already signed APK; do not rebuild or increment Android merely
for these controls. Before deploying the web build, install the exact CI-verified,
signed APK in a dedicated web-download directory outside rotating release trees.
Nginx must serve only the exact stable APK path, with APK MIME, an attachment
filename, no-store, and no directory listing, preserving existing legacy routes.
Verify the served bytes against the signed build's SHA-256 before switching the
web gateway. Subsequent Android releases replace the verified file atomically;
the web link stays unchanged. Distribute only after operator review of the APK.
