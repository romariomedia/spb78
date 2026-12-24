# SportBuddy78 — release v54 acceptance

Base: v53 `cb4fd6f2f0ce6e007394b1b508a0ed2cf33c69c4`; release branch `release/dec22-web-admin`. This is a candidate until all checks on the final commit pass. Do not equate browser fixtures or an unsigned Android build with physical-device verification.

## Acceptance scope

- City: open and close details in every catalog category, including all 19 recovery listings; independently exercise St Petersburg and Khabarovsk, loading/error/empty states, price, gallery, contacts and map. Personal archive/history moved into Profile; archived chats remain read-only.
- Navigation: layer-aware Back, native Android Back and edge swipe; don't consume another deliberate Back when two screens are visited rapidly. The 412px regression was discovered during acceptance: only duplicate native/swipe reports are now coalesced, not keyboard/buttons. Horizontal cards and scrolling must not become navigation gestures.
- Product overview: portrait 9:16 slides with readable mobile content and explanations for medals, gifted Premium, BOX and the ascent.
- Ascent: level is limited by BOTH ledger-derived medals and completed workouts; level 30 requires 203 medals and 100 qualifying workouts. A single recorded reward grants 100 gifted Premium days, plus admin-tracked merchandise fulfillment. No gifted day extends paid BOX eligibility; no demo activity qualifies. Admin may enable only after fulfillment readiness. Migration 085 has the new setting OFF by default and separate least-privilege reward journal.
- Referrals: informative inactive preview from server-provided terms; no live code or balance while disabled. Active view shows actual code, share/QR, confirmed/pending/expired counts and progress, frozen qualification terms at attribution and one-time top-up to the configured reward. Duplicate and demo accounts do not qualify. Ambassador application/precheck and configured rates are not payment or income guarantees. Monetary payouts remain unavailable. The older server response remains compatible and unknown buckets are not invented.

## Verification and release gates

- Local full Node suite, migrated production build/client boundary check, private stage and admin builds. Browser fixture suite checks real bundled UI, not live third-party services. PostgreSQL rehearsal of migrations through 085 passed twice in an isolated database, and checks for existing sport ID, training and reward ledgers passed. The final GitHub PostgreSQL run must also cover the referral aggregate changes.
- Require all four exact-head CI workflows (quality gate, PostgreSQL, Android unsigned and browser acceptance) before a VPS switch.
- On VPS: pin the exact candidate SHA/tree, build in a new directory, verify fresh encrypted backup and restore, compare existing schema and row fingerprints, apply additive migration 085 in the isolated copy and verify 101 existing tables retained / 103 total, least privilege and reward settings off. Only then apply migration to live DB under migration lock. Switch all four systemd services with removable versioned drop-ins; verify public/admin health, asset and previous APK availability, retention and rollback. Never silently enable reward, referral, BOX, paid services or payouts.
- Signed Android candidate is version code 54 (published floor 53). Assemble only after server update succeeds; verify signature/artifact; physical Android checks and RuStore publication are separate from CI.
