#!/usr/bin/env bash
set -euo pipefail
APK="$1"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
AAPT="$ANDROID_HOME/build-tools/36.0.0/aapt"
"$AAPT" dump badging "$APK" > "$work/package"
grep -q "^package: name='ru.sportbuddy.mobile'" "$work/package"
! grep -q '^application-debuggable' "$work/package" || exit 1
"$AAPT" dump xmltree "$APK" AndroidManifest.xml > "$work/manifest"
grep -q 'android:path(.*="/invite"' "$work/manifest"
for flag in allowBackup usesCleartextTraffic; do
  grep -Eq "android:$flag\\(.*\\)=\\(type 0x12\\)0x0$" "$work/manifest"
done
unzip -q "$APK" 'assets/public/*' 'assets/capacitor.config.json' -d "$work"
node - "$work/assets/capacitor.config.json" <<'NODE'
const c=require(process.argv[2]);
if(c.appId!=='ru.sportbuddy.mobile'||c.server?.hostname!=='localhost'||c.server?.androidScheme!=='https'||c.server?.url||c.server?.cleartext!==false||c.android?.allowMixedContent!==false)throw Error('UNSAFE_WEBVIEW_CONFIG');
NODE
node ops/check-public-client.mjs "$work/assets/public"
diff -qr dist-migrated-production "$work/assets/public" --exclude=cordova.js --exclude=cordova_plugins.js --exclude=plugins
