# SPORTBUDDY78 — ELITE PERFORMANCE 2.0

Approved visual direction; not a change to business logic.

- Original circular green S78 emblem with Petersburg skyline; use original asset, never redraw. Startup screen uses emblem. Header wordmark stands alone. Wide italic athletic display typography; exact font and license to verify. SB78 shorthand for results and training.
- Graphite/lime default; preserve all existing themes via semantic tokens and contrast checks. No crowns for Premium, including reward thumbnails.
- Home: atmospheric athlete/city banner, personal activity, start run/create workout, quick categories, upcoming training, community feed inside Home. Bottom navigation: Главная / Люди / Активность / Город / Профиль.
- City: large horizontal photographic category banners, search, catalog/map, contextual filters; facilities, coaches, recovery, outdoor recreation, rinks, events. Preserve actual prices and official links.
- People: sports-first profiles, friends and invitations; replace visible match terminology with «Совпадения», mutual screen «ВЫ НА ОДНОЙ ВОЛНЕ!». Preserve current limits and backend identifiers.
- Feed: posts, results, comments, partner content; stories and photo editor only as planned/verified features.
- Activity: official and community workouts, creation, details, participants, chats, calendar/history where supported.
- SB78 RUN: route/free run, GPS, pause, early finish, personal results, valid completed route only in leaderboard; landscape/share card, own photo and transparent background where supported.
- Messaging: personal and group chats, notifications; no unapproved calls or media features.
- Profile: «СПОРТИВНЫЙ ID» plus original emblem, no duplicate brand title; QR, achievements, levels, settings and privacy.
- Progress: proposed 30 levels, six ranks (1–5 Новичок, 6–10 Любитель, 11–15 Атлет, 16–20 Продвинутый, 21–25 Эксперт, 26–30 Профи). Show current XP, next reward, full progression and earning conditions. Exact XP and Premium days require audit and approval; mockup values not production rules.
- SPORTBUDDY78 PREMIUM: full wordmark, no crown. Free beta through 2026-12-31, paid launch planned 2027-01-01. Preserve promo entitlements.
- SPORTBUDDY78 BOX: original emblem on box and apparel; realistic reward thumbnails: sports tickets, Premium days, apparel, partner discounts (−50% illustrative), certificates. No guaranteed rewards without verified terms. BOX not issued during free beta.

## Implementation gates
Audit current components, themes, routes, data and entitlements. Introduce scoped design tokens and reusable components; migrate screens incrementally. Verify mobile safe areas, contrast, keyboard, loading/error/empty states, accessibility and performance. Run npm run typecheck, npm run build, npm test and device regression tests. No production deploy or main merge until review. No fabricated ratings, statistics, offers or unsupported features.
