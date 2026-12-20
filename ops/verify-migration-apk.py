"""Fail closed on accidental legacy packaging. Only for the offline variant."""
import hashlib
import json
import os
import pathlib
import re
import sys
import zipfile

apk, manifest_path, dist_path, *args = sys.argv[1:]
mode = args[0] if args else 'offline'
if len(args)>1 or mode not in ('offline','vpn'):
    raise SystemExit('Unknown test build mode')
manifest = pathlib.Path(manifest_path).read_text()
dist = pathlib.Path(dist_path)
def require(ok, message):
    if not ok:
        raise SystemExit(message)
for flag in ("allowBackup", "usesCleartextTraffic", "debuggable"):
    rows = [line for line in manifest.splitlines() if re.search(r"android:" + flag + r"\(", line)]
    if flag == "debuggable" and not rows:
        continue
    require(len(rows) == 1 and re.search(r"\(type 0x12\)0x0$", rows[0]), "Unsafe manifest flag: " + flag)
require("android:networkSecurityConfig" in manifest, "Missing network security config")
require("/vk-callback" not in manifest, "Legacy callback in test manifest")
require("device-test.sportbuddy78.pro" in manifest and "/invite" in manifest, "Private invite intent missing")
require('"sportbuddy78.pro"' not in manifest, "Public invite domain in test manifest")
with zipfile.ZipFile(apk) as z:
    cfg = json.loads(z.read("assets/capacitor.config.json"))
    require(cfg.get("appId") == "ru.sportbuddy.mobile.migrationtest", "Wrong Capacitor identity")
    require(cfg.get("webDir") == "dist-russian-stage", "Wrong web directory")
    server = cfg.get("server", {})
    require(server.get("androidScheme") == "https" and server.get("cleartext") is False and not server.get("url") and not server.get("allowNavigation"), "Unsafe WebView configuration")
    require(cfg.get("android", {}).get("allowMixedContent") is False, "Mixed content allowed")
    names = set(z.namelist())
    for path in dist.rglob("*"):
        if path.is_file():
            rel = path.relative_to(dist).as_posix()
            name = "assets/public/" + rel
            require(name in names and hashlib.sha256(z.read(name)).digest() == hashlib.sha256(path.read_bytes()).digest(), "Packaged asset mismatch: " + rel)
    index = z.read("assets/public/index.html").decode()
    connect = "'none'" if mode == 'offline' else 'https://device-test.sportbuddy78.pro'
    require(f'name="sb78-build-scope" content="migration-android-{mode}"' in index and f'connect-src {connect};' in index, 'Missing test marker or CSP')
    revision = os.environ.get('GITHUB_SHA', '')
    if re.fullmatch(r'[0-9a-f]{40}', revision):
        require(any(revision[:7].encode() in z.read(n) for n in names if n.startswith('assets/public/assets/') and n.endswith('.js')), 'Missing visible build revision')
    require(not any(n.startswith("assets/public/") and n.endswith(".js.map") for n in names), "Source maps packaged")
print("Isolated test APK: identity, security flags and bundled asset bytes verified")

