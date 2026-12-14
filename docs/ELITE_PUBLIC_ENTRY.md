# Elite Performance 2.0 — public entry design

The guest home, all guest navigation tabs and sign-in/register UI now use the Elite theme, with geographically neutral messaging. The public catalogue still shows actual available places and events; no claim of coverage in unsupported regions is made. Existing authentication mechanisms (email, VK ID callbacks, password recovery, and separate legal acceptance) remain in use. Clicking login opens the login mode; creating an account enters registration directly; logout returns to the guest home. Existing actual location selection and legal operator address are unchanged.

## Original entry photography (built-in imagegen)
The guest and authentication headers now use only the SportBuddy78 wordmark and the tagline «Спортивная экосистема РФ»; the app icon and other branding are unchanged. New photography is separately generated for each surface and optimized to 1200×675 WebP for web/Android; source PNGs remain in the image-generation directory. No existing sports photography is reused.

- `public/elite/entry-auth-team.webp`: prompt — Original wide 16:9 premium sports editorial for SportBuddy78 Elite Performance 2.0. Three adult athletic friends in graphite training apparel with restrained lime accents standing together after a workout on a generic outdoor running track at blue hour; authentic friendly connection and determination; cinematic lighting, no city-specific landmarks or architecture, text, logos, phone, collage, UI or watermark. Subjects center/right with dark left and lower space, mobile-safe composition.
- `public/elite/entry-guest-motion.webp`: prompt — Distinct wide 16:9 sports community editorial: four adult recreational athletes around a modern anonymous sports court, runners, cyclist and ball player in motion, blue-hour stadium lighting, charcoal and restrained electric lime accents, authentic natural anatomy, no city-specific landmarks, names, text, logos, phones or collage. Center/right subjects, darker left breathing room.

## Verification
Build, automated tests and local guest/auth visual test are required. Local catalogue data used for visual review are fixtures only; real login, registration and production release require separate acceptance.
