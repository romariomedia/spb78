# Two-city pilot — Санкт-Петербург и Хабаровск

- The selected city is part of the existing profile location field, with district IDs providing a stable regional discriminator. Legacy records and Leningrad Oblast continue in the Petersburg catalog; no Firestore migration or new public-consent fields are required.
- Guest and registration city choice is retained locally; existing accounts use their stored profile and can change city in Edit Profile. City affects discovery, activity catalog, city sections, venues and event lists. Friends, existing chat, saved personal GPS tracks, subscription, reputation and community feed remain account-wide. Profiles with unpublished location information must not have their private location reconstructed.
- The pilot does not publish partner ads targeted to Khabarovsk until city-specific campaign geotargeting is implemented; old editorial ads remain in the Petersburg catalog. Local recreation/recovery and official GPS courses open only after individual catalog/route verification.
- Training/event local date and time are read with shared city logic, including start, registration cutoff, calendar, presence and completion. Petersburg uses UTC+3, Khabarovsk UTC+10. The existing account-wide Moscow medal/pilot/payment policy remains unchanged. The Khabarovsk map bounding box is a coarse pilot guard, not an administrative boundary.
- Public venue seed: four real facilities identified in the official sources below. No guessed prices, ratings, opening hours, GPS coordinates or club partnership claims. Exact location markers require confirmation; manual map selection remains available. Admin can enrich, hide or replace these seed cards.
- Authenticated catalogs are still global at the API level and filtered by the new client. Older APKs cannot guarantee city-isolated authenticated screens; use the new Android build for the pilot. Before expanding to more regions, implement indexed city-specific queries, campaign targeting and migration/compatibility strategy.
- Live rollout acceptance: two consenting new test accounts in separate cities; verify independent search, future training at local time, join/cancel, check-in and completion from the real site; verify GPS run/bike outdoors. No live user records created by the development checks.

## Sources
- Districts: https://www.khabarovsk-gov.ru/doc/67388
- Sports park: https://dsshk.ru/object/sportivno-parkovyj-kompleks-stadion-imeni-lenina/
- UKSK: https://dsshk.ru/object/uksk/ and https://dsshk.ru/wp-content/uploads/2020/07/pasport-dostupnosti-uksk.pdf
- Stadium: https://fcska.ru/stadion/
- Erofey: https://ticket.erofey-arena.ru/ and https://www.sportmaster.ru/media/routes/habarovsk/ledovye-katki-khaborovske/arena-erofej-habarovsk/
