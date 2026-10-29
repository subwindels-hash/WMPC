# Shipping the WMPC mobile binaries (APK / AAB / IPA)

> **Short answer to "can you build the APK and the iOS file?"**
> The Android binaries (.apk / .aab) can be built on any Linux, macOS or Windows
> machine with JDK 17 + the Android SDK, or on a free GitHub-hosted runner, or in
> the cloud with EAS. The iOS installable (.ipa) **cannot** be built on Linux or
> Windows at all — it needs Xcode on macOS (or EAS). An unsigned iOS *Simulator*
> build can be produced on a macOS runner without an Apple Developer account.
>
> Nothing is built automatically by `npm install`, `next build` or CI: the
> native folders are generated (not committed) and the toolchain lives outside
> Node. This runbook is the supported path for each target.

Companion documents: [`MOBILE_APP.md`](../../MOBILE_APP.md) (what the app is and
which backend it talks to), [`docs/mobile/redesign-report.md`](redesign-report.md)
(current build evidence).

---

## 1. What can be built where

| Target | File | Where it can be built | Signing needed |
|---|---|---|---|
| Android debug APK | `.apk` | Linux / macOS / Windows / GitHub runner | none (debug key) |
| Android release APK | `.apk` | Linux / macOS / Windows / GitHub runner | upload key (optional; debug key works for sideloading) |
| Google Play bundle | `.aab` | Linux / macOS / Windows / GitHub runner / EAS | upload key (mandatory for Play) |
| iOS Simulator app | `.zip` of `.app` | **macOS only** (or the `ios-simulator` EAS profile) | none |
| iOS ad-hoc / TestFlight / App Store | `.ipa` | **macOS + Xcode, or EAS** | Apple Distribution certificate + provisioning profile |
| Store submission | — | Google Play Console, App Store Connect / Transporter | store accounts |

App identity (from `mobile/app.json`): bundle id / package
`com.windels.wmpc`, URL scheme `wmpc`, marketing version `2.0.0`,
`android.versionCode` 1, `ios.buildNumber` 1, minimum iOS 13.4, Android minSdk 23
/ targetSdk 34.

---

## 2. Prerequisites (local Android build)

| Requirement | Notes |
|---|---|
| Node 20+ and `npm ci` in `mobile/` | installs the Expo/RN toolchain |
| JDK 17 | Gradle 8 / AGP 8 target 17. `java -version` must answer; or set `JAVA_HOME` |
| Android SDK | platform 34, build-tools 34.0.0, platform-tools. Point `ANDROID_HOME` at it |
| Disk | ~4 GB for the Gradle caches + build |

The build scripts check all of this *before* invoking Gradle and print the exact
missing piece instead of a 400-line Gradle stack trace.

---

## 3. Generate the native projects (always step one)

```bash
cd mobile
npm ci                                  # postinstall applies the toolchain patches
npm run native:generate                 # android + ios
npm run native:generate -- --platform android
npm run native:generate -- --platform ios --clean
```

What it does, and why it is a wrapper instead of a raw `expo prebuild`:

- applies the two compatibility patches that the repository's security
  overrides require (node-tar 7 and @xmldom/xmldom 0.9 break Expo 51's prebuild);
  verified separately by `npm run toolchain:check`;
- resolves and caches the bare template itself, because Expo's downloader times
  out on some runners even when the network is fine (cache lives in
  `mobile/.cache/expo-template`);
- restores the `android` / `ios` npm scripts that prebuild rewrites.

Output: `mobile/android` and `mobile/ios` (both git-ignored). Keep
`android/local.properties` (SDK path) and `android/keystore.properties` (signing)
when you re-run — `--clean` deletes generated code, not those two files.

---

## 4. Android: build the files locally

```bash
cd mobile
export EXPO_PUBLIC_API_URL=https://api.windels.com/api/v1
export EXPO_PUBLIC_WEB_BASE_URL=https://www.windelslife.com
export EXPO_PUBLIC_WS_URL=https://api.windels.com

npm run build:android -- --variant release --artifact apk   # → dist-native/wmpc-2.0.0-1-release.apk
npm run build:android -- --variant release --artifact aab   # → Play upload bundle
npm run build:android -- --variant debug                    # → debug APK
```

Equivalent raw Gradle (what the wrapper runs):

```bash
cd mobile/android
./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease       # app/build/outputs/bundle/release/app-release.aab
```

Install on a connected device:

```bash
adb install -r mobile/dist-native/wmpc-2.0.0-1-release.apk
```

**Release builds refuse to run without `EXPO_PUBLIC_API_URL`.** Without it the
bundle would be compiled against the `app.json` default
(`http://localhost:5000`), which cannot resolve from a phone — the app would look
"offline" on every screen. Pass `--allow-default-api` only for a throwaway build.

### Signing the Android release

`mobile/plugins/withAndroidReleaseSigning.js` adds a `release` signing config that
reads `mobile/android/keystore.properties` when the file exists, and falls back
to the template debug keystore when it does not. The build script prints which
key signed the APK (via `apksigner`) when `apksigner` is on `PATH`.

Create the WMPC upload key once, and keep it in the password manager — losing it
means losing the ability to update the app under the same listing:

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore wmpc-upload.jks -alias wmpc-upload \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=WINDELS MarketPlace Community, O=WINDELS, L=Abuja, C=NG"
```

`mobile/android/keystore.properties` (git-ignored, never commit it):

```
storeFile=wmpc-upload.jks
storePassword=<store password>
keyAlias=wmpc-upload
keyPassword=<key password>
```

`storeFile` is resolved relative to `mobile/android/`. Play Console also accepts
an upload key registered under Play App Signing — rotate there, not here.

---

## 5. iOS: what is possible, and the two ways to get it

iOS binaries require Apple's toolchain. There is no cross-compiler: a Linux or
Windows checkout can generate the Xcode project, but not compile it, and an
`.ipa` additionally needs a signing identity issued by Apple.

### 5a. macOS with Xcode (local)

```bash
cd mobile
npm ci
npm run native:generate -- --platform ios      # needs CocoaPods for pods
npm run build:ios -- --simulator              # unsigned .app zip, no Apple account
npm run build:ios -- --method app-store-connect --team-id ABCDE12345
```

- `--simulator` builds `Debug-iphonesimulator`, no codesigning, and zips the
  `.app` into `dist-native`. Suitable for QA on a simulator, not for devices.
- The device path runs `pod install` when `ios/Podfile.lock` is missing, archives
  with `xcodebuild archive`, then exports with a generated `ExportOptions.plist`.
  `--method` accepts `app-store-connect` / `release-testing` / `debugging` /
  `enterprise` / `validation` (Xcode 15+) — or supply `--export-options` with a
  hand-written plist.
- Upload to App Store Connect with `xcrun altool --upload-app` (printed by the
  script) or the Transporter app.

### 5b. EAS cloud build (no Mac required)

Expo Application Services builds on Expo's machines and keeps the credentials.

```bash
npm install --global eas-cli
cd mobile
eas login
eas init                       # writes extra.eas.projectId into app.json (once)
eas credentials                # let Expo manage the Android keystore / iOS certificate
eas build --platform android --profile preview          # APK for testers
eas build --platform android --profile production       # AAB for Play
eas build --platform ios --profile ios-simulator        # .app, no Apple account
eas build --platform ios --profile production           # signed .ipa (needs Apple Developer Program)
```

Profiles live in `mobile/eas.json`:
`development` (dev client), `preview` (APK / internal iOS), `ios-simulator`
(unsigned), `production` (AAB + store IPA). Each profile pins the API endpoints
to production; change them there for a staging build. Download the finished files
with:

```bash
eas build:list --platform android --limit 1 --json > build.json
node scripts/download-eas-artifacts.cjs build.json
```

`eas init` needs an Expo account that owns the `wmpc-mobile` slug; if the slug
belongs to another account, add an `owner` field in `app.json` first.

---

## 6. CI: the one-click path (recommended for this repository)

[`.github/workflows/mobile-native-build.yml`](../../.github/workflows/mobile-native-build.yml)
is a manual workflow ("Run workflow" in the Actions tab) with four tasks:

| Task | Runner | Produces | Credentials |
|---|---|---|---|
| `android-apk` | `ubuntu-latest` (JDK 17 + Android SDK preinstalled) | `wmpc-android-apk-release` | none |
| `android-aab` | `ubuntu-latest` | `wmpc-android-aab-release` | optional upload key secrets |
| `ios-simulator` | `macos-14` (Xcode preinstalled) | `wmpc-ios-simulator` (`.zip` of `.app`) | none |
| `eas-cloud` | `ubuntu-latest` | signed APK / AAB / IPA | `EXPO_TOKEN` + EAS credentials |

Every run attaches the binary to the run page under **Artifacts** (30 days).

Optional repository secrets for a Play-uploadable Android build:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 wmpc-upload.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | store password |
| `ANDROID_KEY_ALIAS` | `wmpc-upload` |
| `ANDROID_KEY_PASSWORD` | key password |
| `EXPO_TOKEN` | Expo access token, for `eas-cloud` only |

Optional repository variables (otherwise the production URLs are used):
`MOBILE_API_URL`, `MOBILE_WEB_BASE_URL`, `MOBILE_WS_URL`.

Without the keystore secrets the Android artifact is debug-signed: installable
for QA, rejected by Google Play. The workflow prints a warning to that effect.

---

## 7. Versioning before an upload

Edit `mobile/app.json` and re-generate:

| Field | Meaning | Rule |
|---|---|---|
| `expo.version` | marketing version (2.0.0) | bump for every store release |
| `expo.android.versionCode` | Android integer | must strictly increase for Play |
| `expo.ios.buildNumber` | iOS string integer | must strictly increase for App Store Connect |

EAS `autoIncrement` is deliberately **off** (`appVersionSource: "local"`), so the
committed `app.json` stays the single source of truth; bump it in the PR that
ships the release.

---

## 8. Verifying a build without a device

```bash
cd mobile
npm run toolchain:check          # compat patches still apply to the installed Expo CLI
npm run native:generate          # android + ios generate cleanly (also a CI gate)
npm run typecheck && npm test -- --ci
npx expo export --platform android --output-dir /tmp/wmpc-export   # Metro bundle smoke
```

The `Mobile gates` job in [`ci.yml`](../../.github/workflows/ci.yml) runs the same
checks, so a broken `app.json`, a broken config plugin or a toolchain regression
fails the PR instead of the release build.

---

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Cannot read properties of undefined (reading 'extract')` | node-tar 7 vs Expo 51 CLI: run `npm ci` (postinstall patches) or `npm run toolchain:check` |
| `network timeout at: ...expo-template-bare-minimum...` | prebuild wrapper downloads it itself; clear `mobile/.cache/expo-template` and retry, or pass `--template` with a local tarball |
| `the provided mimeType "undefined" is not valid` | @xmldom/xmldom 0.9 vs `@expo/plist`; the postinstall patch fixes it — re-run `npm ci` |
| `no JDK found` | install JDK 17, or `export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64` |
| `no Android SDK found` | `export ANDROID_HOME=$HOME/Android/Sdk` or add `sdk.dir` to `mobile/android/local.properties` |
| Gradle killed / out of memory | `export GRADLE_OPTS="-Xmx4096m"` (the wrapper already runs `--no-daemon`) |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | an older build with a different key is installed: `adb uninstall com.windels.wmpc` |
| `[ios] this host is linux` | expected — use macOS, or the `ios-simulator` / `eas-cloud` workflow task |
| `pod install` fails | `cd mobile/ios && pod repo update && pod install` |
| App shows "You appear to be offline" in a release build | `EXPO_PUBLIC_API_URL` was not set at build time; rebuild with the production URL |

---

## 10. Known gaps (deliberately not pretend-solved)

- No automated store submission: Play Console and App Store Connect uploads are
  manual (Play Console for the `.aab`, Transporter / `altool` for the `.ipa`).
- iOS binaries cannot be produced from this Linux-based CI at all; the
  `ios-simulator` task is the ceiling without a Mac or EAS.
- OS push registration is still roadmap work (`expo-notifications` is installed
  but not wired), so a build is not yet a push-capable release.
- Deep-link association files (Apple App Site Association, Digital Asset Links)
  must be published on `wmpc.windels.com` before universal/app links verify —
  that is a hosting task, not a build task.
