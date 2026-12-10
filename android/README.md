# Fuse Atelier for Android

This Trusted Web Activity launches the live Atelier Home screen. The website remains the source of the Android app's content.

## Build a signed APK

Use JDK 17, Android SDK platform 36, Android Build Tools 36.1.0, and Bubblewrap 1.28.1. Work from a separate build directory and copy `twa-manifest.json` there. Keep the release keystore outside Git. Use alias `fuse-atelier-release`.

```sh
npx --yes @bubblewrap/cli@1.28.1 update --skipVersionUpgrade
./gradlew :app:assembleRelease
zipalign -P 16 -f 4 app/build/outputs/apk/release/app-release-unsigned.apk app-release-aligned.apk
apksigner sign --ks /path/to/fuse-atelier-release.p12 --ks-key-alias fuse-atelier-release --out Fuse-Atelier.apk app-release-aligned.apk
apksigner verify --print-certs Fuse-Atelier.apk
```

Use the existing package ID and signing key for APK updates, and increment `appVersionCode`. Verify that the certificate from the signed APK matches the one served at `https://fuseatelier.com/.well-known/assetlinks.json`. Share the signed APK as a document.
