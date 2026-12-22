# Robokassa + SportBuddy78: test connection (NPD)
Status: isolated operator rehearsal; live payments remain disabled. YooKassa is not removed.

## 1. Merchant account, owner step
- Register as a self-employed NPD merchant: https://robokassa.com/solutions/business/samozanyatye/
- Create the SportBuddy78 shop with the current public URL https://sportbuddy78.pro/ and legitimate support contacts.
- Enable the NPD-specific service «Робочеки СМЗ», not a generic 54-FZ cloud cash register. Confirm its request in «Мой налог». Check exact tariff and whether digital access, 30/365-day subscriptions (one-time, no recurring charge in this first release) and partial refund corrections are supported for this account.
- In «Мои магазины → Настройки → Технические настройки» select SHA256 as the signature algorithm. Create **distinct** test passwords #1/#2, not the live passwords. Live secrets are not needed for this rehearsal.
- **Only after the test callback has been deployed and checked:** set ResultURL to https://sportbuddy78.pro/api/payments/robokassa/test/result, method POST. Set SuccessURL/FailURL to https://sportbuddy78.pro/ with GET for the rehearsal (redirect is not confirmation). Do not use the test callback for active live payments.

## 2. Server rehearsal (not a deployment command)
The intentionally separate module `ops/russian-robokassa-test.mjs` listens on 127.0.0.1:3025 and needs Node.js 22+ and the project dependencies. Use a separate disposable PostgreSQL instance with migration 083 and a restricted `sb78_api` role. The database name must match `sb78_robo_test_*`; the process refuses the normal production DB name. Supply its DATABASE URL through SB_POSTGRES_URL using a mode-0600 server environment file. Set SB_ROBOKASSA_TEST_ENABLED=yes; SB_ROBOKASSA_MERCHANT_LOGIN; SB_ROBOKASSA_TEST_PASSWORD_1; SB_ROBOKASSA_TEST_PASSWORD_2; SB_ROBOKASSA_TEST_OPERATOR_KEY (64 hex generated locally). Never commit or paste secrets. No live credentials are accepted by the operator path; manually supply only the test pair. Do not expose port 3025.

The candidate includes the operator setup helper: run `bash ops/sb78-robokassa-test-setup.sh` as root from its verified /opt release directory with node_modules available and the local postgres:17 Docker image. It creates its own container, root-owned secrets and transient systemd service. It accepts a test credential pair through hidden TTY prompts, never modifies the main DB or Nginx, and rolls back only its labelled test resources on setup failure. Record the displayed environment FILE PATH; never print its contents.

Exact Nginx location to stage in the HTTPS vhost **after** the service is running, and validate with nginx -t before an atomic reload:
```nginx
location = /api/payments/robokassa/test/result {
  limit_except POST { deny all; }
  client_max_body_size 8k;
  proxy_pass_request_headers off;
  proxy_set_header Host 127.0.0.1:3025;
  proxy_set_header Content-Type $content_type;
  proxy_pass http://127.0.0.1:3025/result;
  proxy_read_timeout 15s;
  access_log off;
}
```
Only this path is public; no wildcard proxy and no operator routes. Keep all existing vhosts/routes unchanged. Negative probes must return non-200 for missing/forged signatures, HTTPS test route must not affect old or migrated UI. The signed ResultURL is the only confirmation path. Success/Fail URLs never grant access.

The operator API on localhost requires the random key in Authorization: Bearer:
- POST /operator/checkout with {plan:"monthly",expectedPriceRub:790,requestId:"<random UUID>"} returns the signed TEST checkout URL. Use actual price from disposable DB. Reuse the same request ID on retry.
- POST /operator/status with {orderId:"<returned order ID>"} returns awaiting_test_result or test_confirmed. Both always report test:true, premiumGranted:false, npdReceiptIssued:false.
- GET /operator/health confirms test-only mode.
The root-only client `python3 ops/robokassa-test-operator.py <env-file-path> checkout --plan monthly --price 790` avoids putting operator keys into command arguments. To inspect status: `python3 ops/robokassa-test-operator.py <env-file-path> status --order-id <order-id>`.

Use the provider's test interface and test credentials only. Never enter a real payment instrument or send test payment links to customers. Confirm that ResultURL receives a valid signed notification, returns the exact OK + invoice number, and the operator status changes once. A test payment does not prove a real receipt exists.

## 3. Live launch gate
Do not enable payments until the merchant account is active, «Робочеки СМЗ» and their receipt nomenclature/delivery workflow are confirmed, and live payment/refund code is implemented and reviewed. OpStateExt works ONLY for real payments; use it for server verification in the eventual live adapter, not for test ResultURL. Separate test and live keys, order ID spaces, ledgers and callback routes. In production the adapter must verify expected amount, invoice, currency and merchant on provider status; grant Premium and append the verified NPD payment fact atomically, distinguish live receipt confirmation from paid state, and handle actual refund status and document corrections separately. A verified payment is not proof of receipt delivery. No automatic renewals until separately enabled and approved. NPD B2B remains separate.

Docs:
- https://docs.robokassa.ru/ru/testing-mode
- https://docs.robokassa.ru/ru/pay-interface
- https://docs.robokassa.ru/ru/notifications-and-redirects
- https://docs.robokassa.ru/ru/xml-interfaces
- https://docs.robokassa.ru/ru/refund-api
- https://robokassa.com/online-check/robocheck-smz/
