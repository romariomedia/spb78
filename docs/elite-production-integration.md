# Elite Performance 2.0 — production integration candidate

Live health on 2026-12-13 reported production SHA 14548c51365264393c8c33cb2efb88b32aeb6f25 (feature/running-routes), while main was f0791d194ccc807a47d8e2daaad4834039c28b12. Elite development ended at 0b759b2f81f772e170c5c87bc64ad539ee492c9d. These lines diverged from main; the production branch contains 22 commits not in Elite.

The integration candidate preserves both API generations (/api/running and /api/personal-runs), both native plugin registrations, existing runningResults/runningBest indexes and new private GPS field exclusions. Elite Activity links to the earlier summary history and existing route cards; older historical GPS coordinates were not stored and must not be fabricated. Existing discovery constraints, account-scoped hide/undo, explicit remove-match, match notifications, feed composer and route training link carry over from production. Stored dashboard section order is reused as optional quick links under Elite Home rather than replacing approved main navigation.

Pre-activation gates:
- Confirm public and localhost health and known current/previous release paths, private backup, PM2 and disk availability.
- Review candidate and verify live Firestore rules, old composite indexes and new exclusions; no manual user data migration. Ensure GPS consent/legal text is approved for new persisted traces.
- Build with ops/prepare-release.sh and exact reviewed SHA; activate only using ops/activate-release.sh; verify public health SHA, web HTML and authenticated dual API behavior. Roll back to the previous ready release if any production check fails.
- Verify physical-device legacy/new tracking, pause/close, old draft recovery, map export, matching and legacy result access before publishing any APK. Do not publish APK/RuStore from this candidate automatically.
