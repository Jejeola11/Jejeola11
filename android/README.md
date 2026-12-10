# Fuse Atelier for Android

The launcher opens the live Atelier site in a verified browser tab. When an app tab cannot start, it opens the same page in the device's browser. It uses the Fuse logo already in the repository.

## Build a signed APK

Use JDK 17 or newer, Android SDK platform 36, and Android Build Tools 36.1.0. Set `JAVA_HOME` and `ANDROID_HOME` before building. Keep the release keystore and password file outside Git.

```sh
android/build-apk.sh /path/to/fuse-atelier-release.p12 /path/to/password-file Fuse-Atelier-1.0.1.apk
```

Preserve the package ID and signing key for updates, and increment the version code and version name in the build script. Verify an upgrade from the previous release and confirm that the signing certificate matches `https://fuseatelier.com/.well-known/assetlinks.json`.
