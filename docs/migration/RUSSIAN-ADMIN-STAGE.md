# Russian administrator stage

Separate manual runner: `ops/russian-admin-stage.mjs`, binds only to 127.0.0.1:3012. Never mount on nginx, PM2, user API or production. Apply migration 010 only as part of the reviewed migration procedure.

Required private stage env (no real values in Git):
- SB_RUSSIAN_ADMIN_STAGE_ENABLED=yes
- SB_POSTGRES_URL (restricted loopback runtime)
- SB_ADMIN_STAGE_KEY (independent random 32 bytes hex)
- SB_ADMIN_STAGE_EMAIL (one controlled test mailbox)
- SB_ADMIN_STAGE_PASSWORD (at least 12 chars, separate from production)
- SB_ADMIN_STAGE_PEPPER (at least 32 chars, independent random secret)
- SB_ADMIN_SMTP_HOST, SB_ADMIN_SMTP_PORT (465 or 587), SB_ADMIN_SMTP_USER, SB_ADMIN_SMTP_PASS, optional SB_ADMIN_SMTP_FROM (bare email)

SMTP verifies TLS and credentials at startup, sends only to the configured mailbox; code is not in subject or HTTP response. No fallback to legacy Firebase or production SMTP environment. Actual delivery requires a controlled VPS smoke, not CI.

All routes require X-SB78-Admin-Stage-Key and reject browser origins/forwarded requests:
- GET /health
- POST /auth/request-otp (email,password)
- POST /auth/verify-otp (email,code)
- GET /auth/session, POST /auth/revoke
- POST /verification/list (status,claimType,limit,cursor)
- POST /verification/review (operation,userId,requestId,expectedVersion,note)

Session and verification routes require Authorization: Bearer <admin sessionId>, not a Supabase user JWT or body session ID. Do not copy tokens or secrets to logs. CI uses disposable data and fake SMTP; production admin UI and trainer/document workflows remain separate gates.

Private administrative UI gateway transport: `ops/russian-admin-ui-stage.mjs` requires SB_RUSSIAN_ADMIN_UI_STAGE_ENABLED=yes and the existing separate SB_ADMIN_STAGE_KEY. Listens only on 127.0.0.1:3014; access over SSH local port forwarding to the same loopback port. No public deployment or production route. The separate admin frontend entrypoint is not yet attached. The upstream stage still verifies OTP and bearer sessions.

Admin browser entrypoint now builds separately using `npm run build:admin-stage`. Build the user stage too if local catalogue image previews are required. The opt-in runner serves its own dist at 127.0.0.1:3014. Use a private SSH tunnel on port 3014; the stage key stays in the server environment. No nginx/public route. Real OTP delivery and browser smoke have not been performed by CI.

### City event administration (isolated stage)
Enable `SB_RUSSIAN_CITY_EVENTS_ADMIN_STAGE_ENABLED=yes` in the admin service and `SB_RUSSIAN_CATALOG_PHOTOS_STAGE_ENABLED=yes` on both admin and user services for uploaded posters. The user stage also requires its existing city directory flag. The separate “Афиша” tab uses the private admin gateway. Save a valid unpublished draft, attach a newly uploaded reviewed poster, then explicitly publish with or without discovery push. Reschedule/cancel requires the current revision and a reviewed HTTPS official source; existing fan group and messages are retained. Admin operations are audited transactionally. No old events are imported or notified automatically. Do not enable on production until stage verification is complete.

Published events can be edited without push (description, reviewed poster, official source, checked date and links). A separate schedule revision (migration 059) prevents a presentation edit from invalidating pending schedule-change push. Date, time, place and address require reschedule; identity stays fixed. Detached managed posters remain subject to event media retention.

## Финансовый контроль (076)

Отдельный раздел «Финконтроль», доступный только через OTP-админку. После отдельного согласованного применения миграции 076 на стенде: `SB_RUSSIAN_FINANCE_ADMIN_STAGE_ENABLED=yes` при включённых Premium и Rewards. По умолчанию API закрыт. Реальные платежи/возвраты не запускаются.

- 7/30/90 дней: воронка тестовых intent по дате создания; наблюдаемые тестовые оплаты по дате обработки; возврат для этой когорты — максимальная проверенная накопительная сумма по каждому платежу. Отсутствующие данные не считаются нулём; реальная выручка не измеряется.
- Очередь всех тестовых случаев ручной проверки, включая возвраты после выдачи. Не отменяет Premium и не отправляет деньги. Результат реального финансового урегулирования требует отдельного процесса.
- BOX: выданные призы, обязательства и обращения по оставшимся активным записям, стоимость только подтверждённых прямых расходов SB78. Подарочные дни считаются отдельно. Данные по удалённым аккаунтам учитываются по сохранённой анонимной отметке выдачи, без восстановления личности. Стоимость не является полной себестоимостью или прибылью.
- Цена внешнего приза вводится в копейках, с явным источником покрытия, основанием и подтверждением. Неизвестная стоимость отличается от подтверждённого нулевого расхода (партнёр полностью покрывает приз). Исправление добавляет версию и аудит; никаких изменений прежней выдачи, доступности или пользовательских данных. Суммы отчёта используют последнюю подтверждённую версию, а не исторический бухгалтерский срез.
