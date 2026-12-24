# SportBuddy78 v54 — portrait overview and summit reward

User requested on 2026-12-24: 9:16 mobile overview, clear daily-medal and gifted Premium cycle explanations, 30-stage cumulative progress based on both medals and confirmed workouts, a one-time reward at the summit of 100 workouts. Existing six bands and seven medals per next level retained.

## Lifetime requirements

| Level | Lifetime medals | Lifetime confirmed workouts |
| --- | ---: | ---: |
| 1 | 0 | 0 |
| 2 | 7 | 1 |
| 3 | 14 | 2 |
| 4 | 21 | 3 |
| 5 | 28 | 5 |
| 6 | 35 | 7 |
| 7 | 42 | 9 |
| 8 | 49 | 11 |
| 9 | 56 | 14 |
| 10 | 63 | 17 |
| 11 | 70 | 20 |
| 12 | 77 | 23 |
| 13 | 84 | 26 |
| 14 | 91 | 29 |
| 15 | 98 | 32 |
| 16 | 105 | 36 |
| 17 | 112 | 40 |
| 18 | 119 | 44 |
| 19 | 126 | 48 |
| 20 | 133 | 52 |
| 21 | 140 | 56 |
| 22 | 147 | 60 |
| 23 | 154 | 65 |
| 24 | 161 | 70 |
| 25 | 168 | 75 |
| 26 | 175 | 80 |
| 27 | 182 | 85 |
| 28 | 189 | 90 |
| 29 | 196 | 95 |
| 30 | 203 | 100 |

Both thresholds are mandatory, levels are capped at 30, and extra medals or workouts are retained. The rolling Bronze/Silver/Gold cycles and their independent rewards (5/7/30 days) do not reset lifetime progress. Server ledger, not raw profile or GPS history, counts unique completed credited trainings (attendance verified and existing one-credit-per-Moscow-day policy). User cannot award self through client data.

## Reward operation

Migration 085 adds separate settings and a unique per-user reward journal; defaults disabled, no activation or economic change during migration. Server eligibility calculation is read-only on GET. Grant occurs atomically under user lock, once per account, only after program activation and beta cutoff. Extends current Premium or starts from now by 100 days, records a zero-value audit ledger, and creates a pending merch entitlement. Gifted extension does not alter BOX paid/eligible windows. No payment, stock consumption from BOX, automatic order, delivery or contact data collection. Admin tab Вершина handles independent activation, readiness of real merch/rules/budget, and monotonic pending → ready → fulfilled confirmation. Disable blocks future awards but preserves earned entitlements.

## User interface

Portrait overview is eight slides, last two explain medal cycles and summit; v2 intro shown once per device/account, dismissible. The profile uses server-confirmed levels and both next-step bars, each of 30 steps shows requirements, summit display and status reflect actual response, no invented eligibility. Stage client remains usable when older server temporarily lacks the additive ascent field; shows unavailable progress rather than a false reward.

## Release verification

Run all npm tests, migrated and admin builds, full mobile/desktop browser fixture and actual public production browser check. Verify 001–085 schema and least privilege, migration rehearsal/restore ACL, ci-ascent (disabled/pre-beta/eligibility, concurrency, grant via both events, no repeat or BOX, demo/suspended, merch status/audit), and existing sports, training and rewards regressions. Use encrypted backup + isolated rehearsal before deploying 085 to VPS. Keep ascent reward, BOX, commercial placements and live checkout disabled unless explicitly ready and authorized. Recheck real Android after signed candidate; never present browser fixture as actual device acceptance.
