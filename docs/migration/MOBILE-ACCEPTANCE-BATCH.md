# Mobile device acceptance batch — 2026-12-17

Do not request a new APK installation after individual changes. First run the full quality gate, isolated PostgreSQL tests, browser acceptance at 320/360/412 CSS px, and the isolated APK build. Browser tests use the actual stage build with synthetic responses and block external requests; they are not an Android WebView or real-storage test.

Before one consolidated VPN build: review browser screenshots and errors, verify stage route/feature flags and deployed revision, reproduce rate-limit and media failures with real private test account, and prepare one rollbackable VPS deployment. No production changes or new server resources.

Manual device acceptance for the consolidated revision: cold/warm login, profile and consent grant/revoke, city changes, avatar/portfolio JPEG PNG WebP, feed publishing entitlement and media, friend/match and message flows with authorized synthetic second account, training creation and chat, notification settings, GPS and background/resume, theme, connectivity loss and narrow-screen accessibility. No real payment/FCM dispatch from the private APK. Verify permission boundaries and no duplicate writes. If a capability is not enabled, record it as unverified, not passed.
