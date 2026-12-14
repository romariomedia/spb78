# SportBuddy78 — российский Supabase, этап 1
Дата: 14.12.2026. Ветка: migration/russian-supabase-1.
Рабочая система не переключена; это подготовка технического контура и проверки на синтетических данных.

## Факты с VPS (вывод владельца)
- Reg.ru, расположение в РФ подтверждено владельцем; точный ЦОД, сторона договора и размещение резервных копий требуют документального подтверждения.
- 3.8 GiB RAM, 2.5 GiB available в снимке, 51 GiB свободно на диске. Своп уже использовался. Не запускать второй полный стек Supabase.
- Уже поднят отдельный Supabase (владелец подтвердил назначение для SportBuddy78): PostgreSQL, Auth, Storage, Realtime, Studio, Supavisor, Envoy. PostgreSQL 17 принимает соединения; auth.users=0, storage.buckets=0, storage.objects=0, public=1 таблица (не исследовать ее данные и не изменять). Нагрузка Supabase в одном снимке примерно 621 MiB, это не гарантия ресурса под боевой нагрузкой.
- Отдельное приложение Chinese Car и его БД должны остаться неизменными.
- Docker публикует порты Supabase 5432, 6543, 8000 на 0.0.0.0 и [::]. Состояние внешнего firewall неизвестно. До миграции закрыть прямые внешние пути, обеспечить внутренний шлюз через доверенный loopback и публичный TLS только для необходимых маршрутов. Не изменять iptables/UFW вслепую: Docker может обходить часть правил UFW.

## Этап 1: подготовлено в коде
1. 001_sportbuddy_core.sql создаёт 20 таблиц только в приватной схеме sb78, никогда в public. Схема принадлежит миграционной роли; роли anonymous/client/service-role не получают доступа к пользовательским таблицам.
2. 002_prepare_runtime_login.sql создаёт NOLOGIN роль sb78_api и выдаёт членство в ограниченной NOLOGIN роли sb78_runtime. Password и LOGIN включаются отдельно после проверки сети; не вводить и не хранить пароль в Git, истории shell или чате.
3. Node PostgreSQL коннектор принимает только loopback, отдельного пользователя sb78_api, ограниченный размер пула, проверяет привилегии каждого нового соединения. Точные параметры Supavisor (включая tenant при необходимости) подтверждаются при подготовке стенда. Никогда не давать API учетную запись postgres/service_role.
4. Серверный клиент Supabase Auth проверяет пользовательский токен обращением к локальному Auth gateway, ограничен loopback и публичным (anon/publishable) API ключом. Подготовлены password login/refresh и получение проверенной личности. Внутренний ID может разрешаться только через явную серверную связь sb78.user_identities; нельзя автоматически связывать старую и новую учетную запись по email.
5. При старте server.js запрещает объявлять интеграцию готовой только по наличию ENV: режимы shadow/russian_primary/russian_s3 заблокированы до фактической интеграции. Публичные API на данный момент по-прежнему работают через Firebase; модуль Supabase НЕ подключён к маршрутам и НЕ заменяет клиентскую авторизацию.
6. В CI отдельный одноразовый PostgreSQL 17: применение SQL дважды, проверка изоляции от public, запрет доступа посторонних ролей, тест ограничения роли и синтетической identity mapping с откатом. workflow разрешён только для migration/russian-supabase-1, доступ только чтение содержимого. Ни одна проверка не использует VPS.

## До запуска локального стенда на VPS
- Установить точный путь compose и зависимости между контейнерами; проверить firewall/проброс портов, обеспечить привязку к loopback там, где это не ломает внутренние сети и другие сервисы. Не менять Chinese Car.
- Подтвердить, что не хранятся реальные пользовательские данные. Резервная копия текущего Supabase и конфигурации, закрытое место хранения в РФ, тест восстановления. Не отправлять секреты в чат.
- Проверить SMTP для подтверждения e-mail, recovery, регистрацию/refresh, сроки JWT, лимиты и отключение добровольного публичного API, насколько применимо. Запретить регистрацию боевых аккаунтов до полного cutover.
- Подтвердить, что PostgREST не экспонирует sb78; Auth и Storage должны иметь только необходимые сервисные доступы, файлы пользователей — в приватных бакетах с контролем доступа. Supabase Auth/Storage физически на этом VPS, но внешние поставщики SMTP, карт, уведомлений и аналитики всё равно требуют отдельной оценки.
- Не запускать миграционный SQL на рабочем VPS до отдельной проверки сети, резервного копирования и согласования. Сначала отдельный синтетический стенд или одноразовый экземпляр. Не исполнять файлы ci-* на VPS.

## Следующие этапы до полноценной миграции
- [ ] Изолированный тест нового Auth + подтверждение e-mail, восстановления, refresh/logout, создание профиля только после явного согласия, отдельный VK flow (без Firebase), безопасность, запрет смешения идентификаторов.
- [ ] Перенести весь слой хранения: 74 серверных/административных файлов используют Firebase Admin Auth/Firestore (инвентаризация по импортам). 92 вызова runTransaction и 98 where требуют проверки транзакционной семантики, индексов и конкуренции. Не считать 20 таблиц полным покрытием всех функций.
- [ ] Переход на российское хранение медиа, приватные ссылки и контроль MIME/размера, перенос/удаление старых ссылок по согласованной процедуре; проверка push и геокодирования.
- [ ] Перенос существующих учётных записей только при наличии законного основания и после отдельной сверки; не удалять и не перезаписывать существующие данные автоматически.
- [ ] Проверить пользовательские и административные функции, два города, GPS, оплату и партнёрский кабинет. Защититься от старых APK, которые обращаются к Firebase напрямую.
- [ ] Проверить реальные потоки данных, условия ОРИ, уведомление РКН и все применимые требования до массового запуска. Российский VPS и работающая база сами по себе не означают соответствие закону.
- [ ] Согласовать cutover, проверку отката, выпуск APK только после интеграционной приёмки; main, design/elite-release-polish и действующий VPS на этапе разработки не меняем.

## Network finding / hardened Compose plan
Owner verified Docker Engine 29.8.1, Compose v5.5.1 and UFW deny rules for 8000/3000/5432/6543. Docker-published port traffic may bypass UFW's input rules. The merged Compose configuration still publishes exactly these ports on all host interfaces. Project path: /opt/supabase/supabase/docker, project supabase; services api-gw, studio, supavisor. No database port is directly published outside the pooler.
- Use ops/supabase-loopback.mjs --check first. It creates a temporary candidate and compares the complete effective Compose configurations in memory, refusing changes unrelated to the four exact bindings or unknown ports/services. It never dumps configuration or secrets.
- Only after an approved dry run: --apply backs up the existing override with restricted permissions, updates the normal override file so later Compose invocations retain the local bind, recreates ONLY api-gw / studio / supavisor with --no-deps and checks the live HostConfig bindings. The original database, volumes, Chinese Car and current SportBuddy release are not recreated.
- If a recreation fails, do not restore an externally open configuration automatically: report, inspect locally, retain the protected backup. No Docker reset, down, prune or volume changes.
- --verify reads live bindings only. An independent exterior connectivity check is still required before using real data.

**Clean start (решение владельца):** см. [CLEAN-START-2026-12-14.md](./CLEAN-START-2026-12-14.md). Прежние пользовательские данные не импортируются и не удаляются автоматически. Смена инфраструктуры не должна смешивать старую и новую идентичность.
