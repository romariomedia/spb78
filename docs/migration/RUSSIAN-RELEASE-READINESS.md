# SportBuddy78 — readiness audit and next integration steps

Revision audited: dc89081. No production deployment. Clean start per CLEAN-START-2026-12-14.md.

## Evidence and boundaries

- Main entry src/main.tsx still renders App.tsx, starts legacy native push and web service worker; App.tsx imports Firebase auth/transport, realtime and Cloudinary. The normal Vite build and existing APK are not migrated. Do not change their release flags or publish a new APK yet.
- Separate src/stage/main.tsx uses RussianAuthController and RussianModules, with local-only gateway (3013 -> 3011), one operator mailbox and same-origin CSP. Existing Vite isolation guard rejects bundled Firebase modules and legacy main/Auth entries. Shared UI components still reference Cloudinary helpers (ElitePeople/AvatarImage); the candidate uses a local blob or fallback. Review actual bundle and network trace before claiming complete isolation.
- StageWorkspace exposes five views: feed, people, activity, city, profile. Feed includes 30-day notice and normalized photo/video; community includes direct and city group chats; activity includes training; city includes places, recovery and SPb leisure/rinks/events. This is a reduced integration harness, not the approved final product UI.
- RussianModules already supplies runs, sportId, trainers, economy, business, complaint, analytics and push clients. A client adapter or server route is not an implemented screen. The stage gateway intentionally allows only a subset. Extend explicit paths per user-visible integration and test authorization, content types and boundaries; do not allow arbitrary proxy forwarding or enable payment routes indiscriminately.
- City trainer directory/map are disabled in StageCity. Verify Khb scope separately. Direct complaints, typing and read/unread routes require UI/gateway review; group reporting is already wired.
- Database backup/restore passed CI in revision 56ba133; media encryption tests passed 6a24e12; real Auth/Storage, encrypted DB backup, isolated restore, off-host copy and live capacity remain deployment gates. Do not treat successful mocked tests as a completed VPS migration.

## Repeatable source inventory

Run `node ops/russian-migration-audit.mjs` after npm ci. Outputs only source paths and counts for recognized literal imports/URLs, not values or secrets. CI on the migration branch records the report. It is an inventory, not a proof of runtime egress or dependency closure. Keep FCM transport explicitly distinguished from Firebase Auth/Firestore.

## Integration order

1. Complete staged personal chat read/typing/report interaction and routes; preserve approved components.
2. Connect Sport ID, RUN, trainers, premium/rewards and B2B screens to RussianModules with session boundaries, route allowlists and integration tests. No production checkout during test.
3. Reuse approved visual components, remove legacy data imports from the new runtime path; keep legacy app unchanged. Test safe assets, consent and route parity.
4. Verify Auth confirmation/recovery, logout, token/session isolation, actual private bucket read/write, FCM device registration and notifications, location and background RUN on device.
5. On VPS verify network bindings externally, container identity, free disk/RAM and backup scope. Use only a separate local test UI via authenticated SSH tunnel; do not expose stage key, ports or service role. No real user data before backup and access review.
6. Build a test APK only after complete new transport and UI integration, test install/login/navigation/background/notifications. Separate from RuStore release. Production cutover and legacy retirement require explicit acceptance.

## Acceptance criteria

All feature groups tested through the new transport, no Firebase Auth/Firestore/Cloudinary traffic in the new runtime; intentional FCM and other external dependencies documented. Security, real restore, device and load checks pass; rollback procedure rehearsed. No arbitrary percentage of completion inferred from number of SQL migrations or CI runs.

## Direct messaging integration
StageCommunity now acknowledges the latest fetched incoming message in a visible tab (manual fallback), shows read receipts, polls typing status only while a direct chat is open and visible, and uses server-side 5-second expiry. Direct report UI sends only chat ID, target, reason and comment; evidence stays server-derived. Inbox includes friend/match notifications and read actions. Gateway explicitly allows typing and complaint POST paths only. No live message subscription, device delivery test or persistent send outbox across unmounts; legacy main app unchanged. CI gateway test checks auth, exact forwarding and rejection of arbitrary paths.

## Sport ID client integration
Stage profile now links to Sport ID and selects profile sports. Reuses approved ElitePassportIdentity and EliteProfileProgress, original emblem and local avatar; server-derived workouts, medals, level roadmap, medal claims and earned reward codes. Editable biography and declared achievements; verification requests with optional private image or HTTPS source, and separate publication consent/revoke. External public route and QR intentionally unavailable on loopback stage. Level roadmap does not grant independent entitlements; reward redemption remains disabled until Jan 1, 2027 Moscow. Added exact authenticated gateway routes, binary evidence limit, tests denying public route. No production changes. Fixed notification kind typing after previous CI TypeScript failure.

## Trainer client integration
StageCity opens the authenticated common trainer catalogue (no inferred city for redacted locations); cards use existing TrainerLevelBadge/Guide, visible consent fields, service terms and pagination. Client submits preferred time and sport, not a reserved slot or payment; immutable returned quote shown. Own Sport ID links to trainer cabinet, config, private evidence submission, service prices, cancellation, separate publication consent (retains other permitted groups), and client/trainer booking lists, decisions and read notifications. Accepted requests use existing direct messaging through the People section. Exact gateway routes tested. No external profile photos requested, no live payments, calendar availability or city-filtered search yet. Real device, push and visual QA pending. Production untouched.

## Economy and B2B client integration
Profile links to Premium/BOX and the existing RussianBusinessPanel. Session-bound economy endpoints expose actual prices, beta access, 7/14/28 training thresholds, inventory and earned promos. No fake UserProfile or legacy fallback; own mutation methods validate server results. Checkout remains blocked, beta prevents BOX and promo activation until launch. B2B includes 7/30-day metrics, CTR/leads, entitlement dates, legal profile revision and owner-only RTF contracts. Gateway permits only exact read/mutation endpoints, RTF only on contract download, 1 MiB cap; payment routes remain excluded. SVG chart avoids stage CSP inline styles. Fixed trainer status TS7053 from prior quality gate. No production deploy, no live payments, no visual/device QA.

## Unified stage shell (first pass)
Authenticated workspace now has branded sticky header, five fixed bottom destinations, message entry, account-scoped theme preferences and original home hero/local fonts. RUN hides the shared nav while recording. Premium themes are gated by server state; unavailable entitlement uses default palette. CSS attribute palettes preserve strict CSP without enabling unsafe-inline. Theme storage is local and namespaced; no Firebase theme service. Stage label remains visible; main production entry untouched. Corrected gateway regression test for dual GET/POST legal-profile. Full visual parity, dedicated notifications destination, cross-device theme sync, device checks and deployment remain outstanding.

## Approved design freeze — 2026-12-15
The owner explicitly requires preservation of the recently approved design currently deployed at sportbuddy78.pro. The stage shell is an integration harness, not a replacement design or visual acceptance evidence. The migration changes transport and infrastructure first. Do not redesign, simplify, or replace approved layouts, typography, branding, navigation, imagery, animation, theme choices, or module presentation without explicit owner approval. Existing approved assets and visual components must be reused, including Sport ID, Premium/BOX, City, RUN/BIKE and the approved BIKE speedometer. New functionality should extend the approved design system, not reset it.

Release gate: establish the exact deployed design revision and capture screenshots of the current application at representative mobile and desktop widths; GitHub main is not assumed to be the deployed design revision. Compare the authenticated candidate against those references screen by screen (home, feed, people, city, activity, profile, chats, Sport ID, Premium/BOX, trainers, RUN/BIKE and themes), including empty/loading/error states, safe areas and accessibility. Record and resolve unexpected visual differences; receive owner acceptance before any production cutover or RuStore update. Neither green CI nor a schematic mockup proves visual parity. Do not deploy or overwrite production to obtain the reference.

Repository check at this checkpoint: main f0791d194ccc807a47d8e2daaad4834039c28b12 differs from migration f0e6f329a048149c85c3586e62b0be3b36d2f93c in App/CSS/nav and main does not contain the same elite asset paths. The actual deployed commit has not been verified. Both CI workflows on the migration checkpoint passed (49480610443 and 49480610452). This record does not claim screenshot parity or authorize deployment.
