# SportBuddy78 — резервное копирование и восстановление

Статус: подготовлено для изолированного контура. Не выполнялось на рабочем VPS. Прежние Firebase/Cloudinary данные не затрагиваются.

## Границы копии

`ops/russian-db-backup.sh` создаёт логическую согласованную копию только схемы `sb78` в PostgreSQL (custom-format pg_dump). Включаются данные, таблицы, индексы, последовательности, ограничения и ACL. Не включаются роли кластера, другие схемы, Supabase Auth, метаданные Storage, содержимое файлов, настройки SMTP, FCM, ключи шифрования и конфигурация приложения. Это **не полный план аварийного восстановления**.

## До включения в production

- Подтвердить локальный контейнер `supabase-db`, его принадлежность проекту Supabase и свободное место. Не создавать второй стек на основном VPS.
- Выбрать закрытое шифрованное место резервного хранения на территории РФ и отдельную копию вне VPS. Локальный каталог защищён правами, но **не шифруется скриптом**.
- Согласовать отдельное резервирование Supabase Auth (включая соответствие identity), Storage metadata и фактических объектов приватного bucket, конфигурации и секретов. Зафиксировать версии, требования согласованности, защищённое хранение и порядок восстановления.
- Проверить восстановление в отдельном изолированном PostgreSQL 17 с нужными ролями и версиями, включая реальную авторизацию и медиа. Не выполнять восстановление поверх работающей базы.
- Утвердить сроки хранения резервов, процедуру безопасного удаления и соответствие политике 30-дневного хранения ленты (резервы тоже содержат персональные данные). Не копировать резервные архивы в GitHub, чат, публичное хранилище или сторонний зарубежный сервис.

## Создание копии

Только после проверки условий, от root на VPS, из проверенной ревизии:

```bash
SB_RUSSIAN_DB_BACKUP_ENABLED=yes bash ops/russian-db-backup.sh --apply
```

Каталог `/var/backups/sportbuddy78/` (0700), уникальные подкаталоги, файлы 0600. Одна копия за раз (flock); незавершённый архив не публикуется. SHA256 и список TOC проверяются до публикации. Скрипт не останавливает сервис, не изменяет SQL и не удаляет старые копии. Проверка TOC не доказывает восстановимость всех данных — отдельный тест обязателен.

## Восстановление

CI создаёт отдельную одноразовую БД PostgreSQL, выполняет pg_restore с остановкой при ошибке и одной транзакцией, сравнивает количества строк каждой таблицы и значения последовательностей, проверяет права доступа и отсутствие чужих схем. Для реального восстановления нужен изолированный целевой экземпляр, заранее проверенные роли, расширения и версия PostgreSQL, проверенная контрольная сумма и согласованный набор Auth/Storage резервов. Не использовать --clean или --create на общей БД VPS. Не запускать ci-* на VPS.

## Предлагаемый регламент (не включён)

Ежедневно: проверка свободного места, размеров sb78, резервная копия после согласования полного набора. Еженедельно: проверка восстановления в изолированной среде. Очистка ленты и push — отдельные bounded-задачи с dry-run и явно разрешённым apply; запускать вне пикового времени, не совмещать с резервированием. Не выполнять VACUUM FULL автоматически. Сроки и график резервирования утвердить после проверки диска и времени восстановления. Фактические RPO/RTO пока не измерены.

Ни один таймер, cron, systemd или VPS не изменён.

## Private media export (next stage)
`ops/russian-media-backup.mjs` exports registered live Supabase objects one at a time, verifies owner-specific key, length and SHA-256, rejects queued cleanup or registry changes, and writes an authenticated AES-256-GCM encrypted archive. No plaintext object files are written. Header SB78MEDIA1 + 12-byte random IV; encrypted newline-delimited JSON records (header, objects including base64 bytes and original metadata, footer), 16-byte authentication tag. Key: independent raw 32-byte root-owned file, no group/other access, kept separately from backups; do not log or commit it. The operator must first pause every writer and cleanup worker and verify the freeze; the flag does not stop services. Run only from a protected root environment with the stage loopback DB/Storage credentials already configured:
```bash
SB_RUSSIAN_MEDIA_BACKUP_ENABLED=yes SB_BACKUP_WRITES_PAUSED=yes node ops/russian-media-backup.mjs --apply
```
The protected backup directory must already exist. Interrupted runs may leave a lock and incomplete encrypted file; investigate before manually clearing. Registered objects only; unregistered bucket objects and Storage database metadata not included. Coordinate with schema snapshot during the same confirmed write freeze. Archive restore tooling and real Storage round-trip remain pending; do not treat as complete disaster recovery. Unit tests cover authenticated decryption, content integrity, tampering and changing registry.
## Auth scope preflight
`ops/russian-auth-backup-preflight.sql` is read-only and returns only aggregate counts of auth.users and mapped Supabase identities. Run through the verified local database owner, not the application role. Unlinked accounts may be pending registration or outside project scope; missing identities require investigation. No automatic full Auth dump or credential export until ownership, storage location and approved recovery method are confirmed. Matching counts alone do not prove ownership. Auth schema dependencies and global roles still need a separately tested restore.

## Проверка и восстановление медиа
По умолчанию оператор выбирает `--verify /absolute/path/media.enc`: проверяются GCM-тег, порядок и уникальность UUID, безопасный путь, MIME, размер, SHA-256 каждого объекта и итоговый digest реестра. Данные не записываются.
Режим `--apply /absolute/path/media.enc` предназначен только для заранее подготовленного отдельного восстановительного контура, с отдельной восстановленной БД, пустым приватным бакетом `sb78-restore-*` и защищённым зашифрованным staging-разделом. Требует явных SB_RUSSIAN_MEDIA_RESTORE_ENABLED=yes, SB_BACKUP_WRITES_PAUSED=yes, SB_RESTORE_ISOLATED_TARGET_CONFIRMED=yes, SB_RESTORE_ENCRYPTED_STAGING_CONFIRMED=yes и SB_RESTORE_ENCRYPTED_STAGING_DIR. Флаги — подтверждение оператора, не автоматическая проверка изоляции или шифрования.
До загрузки проверяются полный архив и соответствие восстановленному реестру sb78.media_assets. Загрузка без перезаписи; каждый объект читается обратно и сверяется по SHA-256. Временная папка удаляется при штатном завершении/ошибке; после аварии процесса оператор проверяет остатки на зашифрованном разделе. При сбое Storage возможна частичная запись в отдельный бакет, не повторять автоматически и не удалять рабочие данные. Тесты используют синтетические данные и mock Storage; реальные Supabase Storage, Auth, резервирование секретов и внеплощадочной копии ещё требуют проверки. Не запускать на рабочем контуре.

## Diagnostic receipts
After successful database or media backup the operator script atomically writes a small root-owned receipt under `/var/lib/sportbuddy78-backup-status/` (no archive path, credentials or user data). Failure to write the receipt does not invalidate a successfully published archive. The admin service reads only the two fixed receipts, never the protected backup directory. No receipt is not a backup failure, and a receipt is not a proof of current existence or recoverability. No new backup schedule or deletion policy is enabled by diagnostics.
