#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 3 ]; then
  printf 'Usage: %s RELEASE_KEYSTORE PASSWORD_FILE OUTPUT_APK\n' "$0" >&2
  exit 2
fi

apk_source="$(cd "$(dirname "$0")" && pwd)"
apk_keystore="$(realpath "$1")"
apk_password="$(realpath "$2")"
apk_output="$(realpath -m "$3")"
apk_sdk="${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
apk_jdk="${JAVA_HOME:?Set JAVA_HOME to JDK 17 or newer}"
apk_tools="$apk_sdk/build-tools/36.1.0"
apk_platform="$apk_sdk/platforms/android-36/android.jar"
apk_logo="${FUSE_ANDROID_LOGO:-$apk_source/../atelier-v2/media/fuse-mark-palette.webp}"
apk_work="$(mktemp -d)"
trap 'rm -rf "$apk_work"' EXIT

# Only the AndroidX Browser Binder interfaces are needed by this launcher.
apk_browser="${FUSE_ANDROID_BROWSER_AAR:-$apk_work/browser.aar}"
if [ ! -f "$apk_browser" ]; then
  curl -fLsS 'https://dl.google.com/dl/android/maven2/androidx/browser/browser/1.8.0/browser-1.8.0.aar' -o "$apk_browser"
fi
printf '2d6167b33bf6a064c37501501543702349e850ac62c732d1efa4e71063675456  %s\n' "$apk_browser" | sha256sum -c -
unzip -p "$apk_browser" classes.jar > "$apk_work/browser.jar"
mkdir -p "$apk_work/wire" "$apk_work/compiled" "$apk_work/generated" "$apk_work/dex" \
  "$apk_work/res/drawable-nodpi" "$apk_work/res/values"
unzip -q "$apk_work/browser.jar" 'android/support/customtabs/*.class' -d "$apk_work/wire"
"$apk_jdk/bin/jar" cf "$apk_work/wire.jar" -C "$apk_work/wire" android/support/customtabs

cp "$apk_logo" "$apk_work/res/drawable-nodpi/fuse_logo.webp"
cp "$apk_source/launcher/strings.xml" "$apk_work/res/values/strings.xml"
"$apk_tools/aapt2" compile --dir "$apk_work/res" -o "$apk_work/resources.zip"
"$apk_tools/aapt2" link -I "$apk_platform" --manifest "$apk_source/launcher/AndroidManifest.xml" \
  --java "$apk_work/generated" --min-sdk-version 24 --target-sdk-version 36 \
  --version-code 2 --version-name 1.0.1 -o "$apk_work/unsigned.apk" "$apk_work/resources.zip"

"$apk_jdk/bin/javac" --release 8 -classpath "$apk_platform:$apk_work/wire.jar" -d "$apk_work/compiled" \
  "$apk_work/generated/com/fuseatelier/app/R.java" "$apk_source/launcher/LauncherActivity.java"
"$apk_jdk/bin/jar" cf "$apk_work/app.jar" -C "$apk_work/compiled" .
JAVA_HOME="$apk_jdk" "$apk_tools/d8" --release --min-api 24 --lib "$apk_platform" \
  --output "$apk_work/dex" "$apk_work/app.jar" "$apk_work/wire.jar"
zip -q -j "$apk_work/unsigned.apk" "$apk_work/dex/classes.dex"

"$apk_tools/zipalign" -P 16 -f 4 "$apk_work/unsigned.apk" "$apk_work/aligned.apk"
JAVA_HOME="$apk_jdk" "$apk_tools/apksigner" sign --ks "$apk_keystore" --ks-key-alias fuse-atelier-release \
  --ks-pass "file:$apk_password" --out "$apk_work/signed.apk" "$apk_work/aligned.apk"
JAVA_HOME="$apk_jdk" "$apk_tools/apksigner" verify --verbose --print-certs "$apk_work/signed.apk"
"$apk_tools/zipalign" -c -P 16 4 "$apk_work/signed.apk"
mv "$apk_work/signed.apk" "$apk_output"
