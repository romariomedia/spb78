# SB78: referral and ambassador release design (proposal, 2026-12-20)
Status: **owner-approved product direction; closed-stage referral implementation**. Migration 080 defaults to disabled; not an activated tariff, public offer or production payout authority.

## Product
- One existing account, one direct invite attribution, no multilevel compensation or recruiting fees. Link, QR and redeemable code at registration; support web-to-app handoff without third-party fingerprinting.
- Ordinary invite: verified email, completed profile, at least two distinct owned live portfolio images and server daily medal claims on 3 distinct days in 14 days; exclude duplicate accounts, self-referrals, confirmed fraud. On qualification, suggested +7 Premium days to both parties; ordinary inviter cap 28 days/30 days. All 2026 credits become usable no earlier than Moscow 2027-01-01. Award once per eligible account. Existing activity grants remain separate; no automatic BOX stock/claim bypass.
- Approved milestone: at 10 qualified direct new users, one-time referral top-up to 365 total Premium days (not duplicating the first 7-day awards) and eligibility to apply for Ambassador. Threshold and days versioned on server.
- Application is not approval; adult individual with approved legal category (NPD allowed only for actual advertising/information services after legal review, not acting as an agent; IP/other allowed as legally appropriate). Require independent direct promotion, no representing SB78 in contracts, no collecting customer money. Separate contract/offer revision, verified INN, contact and payout details, statutory status checks; restrict and redact all nonpublic legal/finance data.

## Commercial proposal
- B2C 25% of actual eligible Premium payments, B2B 30% of actual eligible paid business subscriptions (trainer/venue/wellness); no commission on free grants, bonuses, promotion spend, taxes charged separately, refunds, chargebacks, test payments or fake accounts. Basis and taxes/fees explicitly decided by owner/accountant before offer.
- Proposed window: first 12 months from first qualifying payment (owner may choose 24 months or lifetime before publication); first 10 direct referrals remain attributable for eligible payments **after** ambassador activation, no retroactive claims for pre-activation payments. Set attribution on registration with explicit 30-day clear expiry before registration; do not overwrite existing attribution. B2B attribution is immutable owner/business registration attribution (prevent claiming existing businesses). B2B qualification alone does not count as ten distinct consumer accounts unless owner explicitly changes policy.
- Rate and window frozen per direct referral cohort according to the agreed offer; versioned changes apply prospectively, never silently change accrued amounts. Commission earned only after confirmed eligible production provider payments; currency RUB, integer kopecks, hold proposed 30 days, partial/full refunds reverse proportionally. Limit payout to verified cleared balance, reserve atomically, bank confirmation idempotent, no negative payout. Proposed minimum 1000 RUB and monthly manual admin-controlled payout; contract end final settlement rules reviewed before launch.
- Default configured prices checked in repo: B2C 790/month and 5900/year; B2B trainer 500/5000, venue 1000/10000, wellness 1500/15000. Actual live price comes from server; monetary example not a promised earning.
- No real payout and no actual commission onboarding until owner approves legal structure, offer, financial basis, advertisement compliance, payout process and provider production verification.

## Integrate, do not duplicate
- Athlete profile/Sport ID: invitations, progress, qualifying criteria, milestone and app entry; use existing safe signed-in API and verified server events.
- Existing partner cabinet: add independently permissioned Ambassador tab. A user without a paid listing can obtain this role. A business owner can hold both, with explicitly separate accounting: revenue owed to SB78 for business subscriptions vs commission owed to ambassador. No buyer private contact, invoices, or health/activity details exposed to inviter.
- existing legal profile/contact UI can be reused where appropriate; separate consent/document snapshot and purpose/authorization for marketing, payment account records, restricted payout access. Back office: versioned reward settings and per-segment rates, activation thresholds, payout limits, enable/disable, application moderation, fraud review, immutable accrual/refund/payout journal, export, audit trail. Read-only synthetic stage, production feature flags fail closed.
- The current migrated premium and B2B payment providers (server/russian-premium-payments.js and server/russian-business-payments.js) are explicitly test-only. Use existing verified production payment settlement event once that event exists, never browser return redirects or arbitrary client payment events. Keep test and production ledgers isolated.
- MVP first: attribution + qualification grants + milestone/partner application UI + admin controls + synthetic commission ledger. Second: verified production payments, validated tax profile/offer/advertising process, manual payout approvals. Automatic payout integration after reconciliation and operational proof. APK and web must both render server-driven rates/reward/feature state without a rebuild for content/configuration.
- Tests: repeated requests and webhook replay, account switch, referral link/open/register handoff, invalid and duplicate referrals, blocked users, Moscow beta cutoff, milestone awarded once, differing cities/timezones, direct attribution only, B2C/B2B separated math, refund before/after payout, concurrent payout overdraw, disabled flag, unauthorized PII access, legal status recheck, and no commission for test provider. Full responsive browser and Android release checks before publishing.

## Benchmarks checked 2026-12-20
- HIGH Fitness: 20% for first 12 months of new app subscribers: https://highfitness.com/influencers-creators/
- Deskus: 25% of payments for first year: https://deskus.ru/partners
- Jivo: 25-35% recurring tiers: https://www.jivo.ru/partnership/
- Gravitus: 30% commission, recurring: https://gravitus.com/affiliate/
- Cloud.ru: 20% first year / 15% further years: https://cloud.ru/partners/referral
- YCLIENTS: 20% first payment: https://partners.yclients.ru/
Selected proposals are +5 percentage points vs 20% HIGH Fitness and 25% Deskus, not measured all-market averages or maximum rates.

## Legal review before publication
- 422-FZ art. 4 restrictions on NPD for agency, commission, mandate relationships; no automatic assumption that labelling a contract marketing resolves this. https://npd.nalog.ru/
- FNS status check and receipt controls: https://www.nalog.gov.ru/rn24/news/activities_fts/14660482/
- 38-FZ art. 18.1 internet advertising requirements: https://www.consultant.ru/document/Cons_doc_LAW_58968/2c4537e4796f6ff8b2736ed1b0d4fef08e14458e/
Owner's current tax regime and own contractual authority, paid-promotions marking and advertising duties should be checked by qualified accountant/legal advisor.

## Implementation boundary (2026-12-20)
Migration 080 stores versioned terms, direct attribution, unique exact-photo hashes and one-time annual grants. The stage API verifies confirmed fresh registration, authentic daily medal claims and account-owned private images; exact image hashes are only a fraud signal, not proof of identity. The default is disabled; the user-facing module is additionally gated by SB_RUSSIAN_REFERRAL_STAGE_ENABLED. Pending ambassador applications cannot receive money. Admin settings with revision checks and audit are implemented in the separate admin stage; moderation/review of applications, legal verification, business attribution, payment commission accounting, refunds and payouts are separate release gates. Public link/QR and web-to-native handoff require live-domain and device verification.
