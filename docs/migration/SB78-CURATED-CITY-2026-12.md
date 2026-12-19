# Starter city collection (reviewed 2026-12-19)

Seven **new** stable editorial cards: SPB 2 venues + 2 leisure cards; KHB 1 venue + 2 leisure cards. Do not use the legacy bulk import scripts. All covers are original synthetic activity illustrations, explicitly labelled in list and detail, not photographs of the actual premises. Obtain venue-approved or licensed real photographs before replacing them. No partner agreement, guaranteed availability or directly verified badge is implied. Ratings are snapshots of Yandex Maps scores and number of ratings, not SB78 ratings; not a comprehensive popularity ranking. Prices link to official tariff/service sites when available, otherwise to dated regional reporting. Energy Arena published tariff ends on 2026-12-31; remaining prices explicitly require confirmation. New Holland adult prices and reservation availability could not be confirmed from a current official price page. Khekhtsir's 4.4/5 is lower than the other shortlisted places; retained for its currently documented winter operation and regional relevance.

Data: `data/sb78-curated-city-2026-12.json`. Additional evidence: Energy Arena address coordinates https://yandex.com/maps/2/saint-petersburg/house/doroga_v_kamenku_12/Z0kYdA9mSkAPQFhqfXx2cHVlYA%3D%3D/; Arsenal's entrance from https://paripadel.ru/arsenal/ and address coordinates https://yandex.com/maps/2/saint-petersburg/house/ulitsa_komsomola_2/Z0kYdQBhS0wDQFtjfXV0dHhjZw%3D%3D/inside/; Iskra coordinates https://khabarovsk.md/mesto/futbolnaya-akademiya-iskra-khabarovsk; New Holland seasonal guide https://kudaspb.com/mesta/katok-novaya-gollandiya; Khekhtsir city announcement https://max.ru/khv27_official/AaJPaOpMc48. Coordinates are address-level, not a confirmed meeting-point geofence.

Deploy only to isolated private stage from reviewed revision after backup and CI. Use the existing stage API environment and loopback database role; do not print environment or tokens. From candidate checkout with dependencies installed:

```bash
SB_RUSSIAN_CATALOG_IMPORT_STAGE=yes node --env-file=/etc/sportbuddy78/auth-stage.env ops/import-russian-curated-city.mjs
# Inspect dry run: at most 3 venues, 4 directory rows, no other rows.
SB_RUSSIAN_CATALOG_IMPORT_STAGE=yes node --env-file=/etc/sportbuddy78/auth-stage.env ops/import-russian-curated-city.mjs --apply
```

The operator commands are deliberately opt-in. The existing create-only seed helpers preserve existing drafts, revisions, owners, archived cards and partner state. Venue and directory groups are separate transactions; safe to rerun if interrupted. No old events, notifications, user records, partner entitlements, or production switch. No migration needed: existing tables already allow KHB. KHB leisure and rink browsing is enabled, but meetings remain disabled in KHB until their time-zone, notifications and moderation flow is explicitly migrated and tested. Confirm actual mobile card navigation after stage deployment; do not promise a reservation through SportBuddy.

## Catalogue editorial workflow

In private administration, choose city and category. Venues, leisure destinations and rinks can be created as drafts. For leisure/rinks, publishing requires an address, description, activity format, pace, practical guidance, access information, HTTPS official source, checked date, a local cover, and phone or website. A displayed price needs its source and checked date; a displayed external rating requires a source. The photo editor supports an uploaded gallery and cover order. Keep explicit illustration credit for generated artwork. Do not copy externally hosted photos without rights.

Edits use optimistic revisions and are audited. Archive is reversible, with explicit confirmation on restore. Existing leisure/rink meetings and chats depend on a visible catalogue row: archive, unpublish and changes to name, address or region are blocked whenever any meeting references the place, including historical meetings. Other fields can be updated. The legacy content-only operation remains compatible. KHB leisure meeting creation remains unavailable; browsing and sports training creation are separate flows.
