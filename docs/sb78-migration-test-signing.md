# Постоянная подпись закрытого Android-теста

Тестовый пакет `ru.sportbuddy.mobile.migrationtest` не является приложением RuStore.
Пока его подписывают временные debug-ключи CI, каждый новый APK может потребовать удаления предыдущего тестового приложения. Удаление стирает локальные настройки и несинхронизированные маршруты; не удаляйте приложение при незавершенной GPS-записи.

Для обновлений поверх установленного тестового приложения используйте **отдельный** постоянный ключ, не ключ RuStore. Сгенерируйте его локально на доверенном компьютере, где установлен JDK:

```bash
umask 077
keytool -genkeypair -storetype PKCS12 -keystore sb78-migration.p12 -alias sb78-migration -keyalg RSA -keysize 3072 -validity 3650 -dname "CN=SportBuddy78 Private Test"
```

Создайте два Actions repository secrets в Settings → Secrets and variables → Actions:
* `SB78_MIGRATION_KEYSTORE_B64` — результат base64-кодирования файла p12 без переносов строк.
* `SB78_MIGRATION_KEYSTORE_PASSWORD` — пароль p12.

В Linux при настроенном аутентифицированном GitHub CLI можно передать первый секрет через stdin:
```bash
base64 -w0 sb78-migration.p12 | gh secret set SB78_MIGRATION_KEYSTORE_B64 --repo romariomedia/spb78
gh secret set SB78_MIGRATION_KEYSTORE_PASSWORD --repo romariomedia/spb78
```
Вторая команда запрашивает пароль интерактивно. Не отправляйте ключ/пароль в чат, не храните их в репозитории. Сохраните резервную копию ключа в защищенном хранилище. После первой установки APK с постоянной подписью дальнейшие сборки используют этот же ключ; номер версии тестового APK растет с номером запуска CI. Старый APK с другим сертификатом все равно потребуется удалить один раз. Публичный пакет не меняется.
