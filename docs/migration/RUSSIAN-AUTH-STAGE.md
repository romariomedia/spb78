# Russian auth stage (SportBuddy78)

2026-12-14: VPS owner confirmed private `sb78` schema (21 empty tables), both application roles NOLOGIN/no superuser, private same-VPS backup with a readable PostgreSQL archive list, and unchanged production release `44f7916fa04558021e78a489971c7f55a06a9d63`. No live switch or real registration has occurred.

The separate operator-only HTTP server `ops/russian-auth-stage.mjs` binds exclusively to `127.0.0.1:3011`. Do not publish through nginx, expose through Docker, configure PM2, or change the live API. Stage requires a one-mailbox allowlist and randomly generated 64-hex-character operator secret. No cross-origin browser or forwarded requests; responses are never cached, raw upstream errors are not returned. Only synthetic/owner-controlled test data is permitted at this stage.

Use `node --env-file=/root/<private-stage-env> ops/russian-auth-stage.mjs` only after database credentials and SMTP have been separately verified. Do not copy production Firebase or Cloudinary credentials into the stage file. Required variables:

```
SB_RUSSIAN_STAGE_ENABLED=yes
SB_STAGE_ALLOWED_EMAIL=<one permitted test mailbox>
SB_STAGE_OPERATOR_KEY=<random 32 bytes, hex>
SB_REGISTRATION_INTENT_SECRET=<independent random 32 bytes, hex>
SB_POSTGRES_URL=<restricted sb78_api credential, loopback only>
SB_SUPABASE_LOCAL_URL=http://127.0.0.1:8000
SB_SUPABASE_ANON_KEY=<local Supabase anon/publishable key only>
```

Endpoints require `X-SB78-Stage-Key` and POST body JSON where applicable:

- `GET /health`: only checks private tables via restricted PostgreSQL runtime pool.
- `POST /auth/register`: email/password, name, gender, city, adultConfirmed, termsAccepted, personalDataAccepted, legalVersion. Returns a short-lived intent UUID; never creates an application profile yet.
- `POST /auth/confirm`: email, OTP and intentId. Checks the pending intent first, then verifies OTP and the Supabase identity, and inserts the profile and both consents transactionally. Session isn't issued to the caller if completion fails.
- `POST /auth/login`: email/password, optional intentId for recovery if verified Auth and profile creation were interrupted. Explicit mapping required otherwise.
- `POST /auth/refresh`: refreshToken; verify that the session still belongs to the allowlisted mailbox with an active linked account.
- `GET /auth/me`: requires `Authorization: Bearer <accessToken>`; returns just the verified user's own id/name/city.

Supabase email confirmation must be enabled and the local confirmation template must include the OTP token. A loopback-only setup cannot send a usable public link to the private gateway. SMTP configuration, resend/password recovery, actual local Supabase email flow and access-token revocation, persistent and per-IP abuse controls, retention/cleanup of stage and registration intents, full client migration and legal readiness are separate launch gates. The tests use a synthetic Auth implementation even when PostgreSQL is real; no claim of actual emailed OTP delivery yet.

VPS inspection confirmed email signup + mandatory confirmation and nonempty SMTP settings; custom confirmation template is not yet configured. The operator-only smoke runner `ops/russian-stage-vps-smoke.mjs` permits one owner-controlled synthetic test mailbox and can locally parse the token hash from the default confirmation link (do not visit it) or use an OTP if present. The link is never fetched. It temporarily enables the restricted `sb78_api` login with a random SCRAM verifier, verifies the role through the existing local Supavisor session port, then closes and disables the login; no password, session token, OTP, verification URL or mailbox is printed. It refuses to start when existing Auth accounts, SportBuddy profiles or consumed registration intents exist. An interrupted or failed test may leave isolated synthetic Auth records/intents; inspect before retrying and do not delete accounts blindly. In the event of a hard kill, verify `sb78_api` is NOLOGIN and reset the temporary credential separately if needed. The user's live APK and API remain on the legacy backend throughout.

The future branded OTP-only template is `ops/auth-mail-templates/confirmation.html`. It is deliberately not installed by the smoke runner. Deploy it separately via an internal template HTTP service per the official self-hosted Supabase instructions, before making the client email-confirmation screen public.

For web terminals where interactive input is awkward, pass `SB_STAGE_TEST_EMAIL` and `SB_STAGE_TEST_CONFIRM=TEST` as local environment variables when launching the smoke runner. The explicit TEST authorizes one signup only. The email is no longer hidden when prompted; empty inputs are retried. The confirmation link/OTP remains a hidden input and is never printed or accepted through an environment variable.

If email is not received, interrupt the smoke runner once so the temporary runtime login is revoked. Do not repeat signup blindly. Run `ops/supabase-mail-diagnose.mjs` on the VPS to report only SMTP host/port and placeholder indicators, anonymized recent Auth error categories/statuses, and account/intent counts. It never prints SMTP credentials, raw logs, addresses, or tokens. Inspect the resulting state before retrying or making any change to SMTP configuration. Generic Auth 4xx errors no longer masquerade as confirmation-required; only documented duplicate codes use the enumeration-safe response.

The owner confirmed default placeholder `supabase-mail:2500`, one rejected signup and one unconsumed intent, zero Auth/application users, runtime role disabled. The runner now permits old unconsumed test intents only when Auth + application users are still zero and no consumed intent exists. The test password generation and input validation respect the Auth bcrypt 72-byte limit. The exact original rejection message was not exposed; the overlong generated password was an independent verified issue.

To avoid a second mail subscription, `ops/supabase-use-existing-smtp.mjs --check` or `--apply` may reuse the active SportBuddy78 project's already-configured Yandex/Mail.ru SMTP mailbox (if suitable). The script locally verifies TLS and authentication without sending mail, prepares a private backup and proves that only six Auth SMTP environment values differ in Compose. `--apply` recreates only `supabase-auth`, no dependency recreation, no nginx/PM2/main changes; checks confirmation remains enforced, health and loopback bindings. It restores the original `.env` and auth service if application fails. A separate transactional mailbox and credentials should be considered before public launch; avoid putting user traffic on an admin-only mailbox without capacity/abuse review. Official self-hosted configuration: https://supabase.com/docs/guides/self-hosting/docker and SMTP guidance https://supabase.com/docs/guides/auth/auth-smtp.

Owner confirmed SMTP successfully configured, Auth healthy, private ports unchanged. The next stage attempt failed at the temporary database login (`28P01`) before signup; no mail was sent and the role was disabled. The runner now verifies login directly inside the DB container without publishing a port, then retries through Supavisor with the same credential (bounded 20 and 40 second waits, only on 28P01). This addresses possible stale password cache without restarting or changing other services. Reference: https://supabase.com/kb/troubleshooting/supavisor-error-password-authentication-failed-after-password-rotation.

2026-12-14, approximately 14:05 Moscow time: owner reported a real email from the SportBuddy78 sender and `SB78 REAL AUTH SMOKE PASSED`. Direct restricted login, successful Supavisor retry, real signup, email token confirmation, record/consent creation, password login, token refresh and own profile check were completed. Verified DB totals after smoke: one synthetic user, two legal acceptances, zero posts/chats; temporary runtime login disabled. The actual user site/API were not switched. The test account remains isolated; no additional signup smoke is necessary for this migration milestone.

Official reference: https://supabase.com/docs/reference/javascript/auth-verifyotp and https://supabase.com/docs/guides/self-hosting/custom-email-templates.

Unified client session stage: `russianAuth.ts` provides explicit registration intent, email OTP, password login, verified /auth/me, memory-only tokens and single-flight rotation. `russianModules.ts` creates login-scoped places/economy/business/complaints/analytics/runs/push adapters, pins each to the original sessionId. `RussianSessionBoundary` and `RussianAuthScreen` are isolated integration components, not mounted in the production App. No fallback or automatic old-account linking, no persisted session, no public gateway. Logout is local invalidation only: global Auth revoke, push detachment and native recorder shutdown need coordinated integration before release. Legal-document display, password recovery, resend, secure persistence and profile/social client adapters remain pending. Analytics disabled by default. Existing legacy entry remains unchanged. Tests cover OTP, identity, token rotation and stale responses.
