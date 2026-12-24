# v54 candidate — regression fixes after real Android v53 smoke

Base: `cb4fd6f2f0ce6e007394b1b508a0ed2cf33c69c4` (deployed v53). No schema migration, no new monetization, no activation of BOX, commercial placements or monetary ambassador payouts.

## Findings and changes

- Recovery detail used an inline shared Modal. The migrated production build does not use Tailwind for these utility classes; an off-screen overlay could lock scrolling and appear to freeze the catalog. The stage provider now consistently uses the portalled styled overlay for dialogs. Scroll locking is reference counted for nested modals. Recovery uses a scrollable dedicated mobile detail and explicit return. City sections retain their existing content, prices, galleries and branding. Event details embedded on Home scroll to their actual location instead of resetting the page to the top; returning restores the event list. The city meeting/chat layers close independently and preserve pending operations.
- Migrated workspace had no native Android Back listener. The previous legacy app had one, but it never mounted in this entrypoint. A single stack now handles the visible Back control, Android system Back and an intentional right swipe near the left edge, prioritizing the current modal/detail over its category and workspace history. It avoids maps, interactive controls, horizontal scrollers and excessive vertical movement. Existing draft, pending send, training wizard and GPS close guards remain in the path. Root Android Back minimizes the app only when no inner destination remains.
- Invitation view previously returned null during loading, API error and disabled state. It now shows distinct visible states and retry; public builds support ordinary website sharing even while referrals are disabled. Enabled public referrals return canonical invitation links/QR from the guarded public backend, not a local test URL; no automatic enable, payouts or real transactions.

## Validation

- Unit tests cover stack priority, cleanup, blocked modal consumption and gesture discrimination. Referral tests cover enabled/disabled states and public/private link boundaries.
- Existing isolated browser scenarios gain visible viewport and actual card interactions. A new browser check serves the actual migrated production bundle at the public origin using only explicitly intercepted synthetic API/asset responses (no real user, no production requests). It covers both cities, 320/360/412 layouts, catalog interactions, Back and invitation states. The public browser test is added to CI.
- Real Android device acceptance remains required after signed APK v54. Do not claim native gesture behavior tested on a device from browser tests alone. Keep v53 available until v54 successfully installs and can open/close all City cards, invite, Back from subpages and preserve a GPS recording. Deploy server candidate only after CI passes and retained rollback path is available.

- Personal city meetings/chat archive moved from the City landing page into the profile utilities. Profile stays selected while reading archived messages; Back first closes the read-only chat, then returns to Profile. The archive data/API remain unchanged. Production browser regression asserts the old button is absent, new entry opens an archived meeting and read-only messages, and Back restores the profile.
