#!/usr/bin/env node
/**
 * WMPC — build the Android artifact (.apk / .aab) locally with Gradle.
 *
 * This is the "no cloud" path. It needs, on the machine that runs it:
 *   - JDK 17            (JAVA_HOME, or `java` on PATH)
 *   - Android SDK 34    (ANDROID_HOME / ANDROID_SDK_ROOT, or android/local.properties)
 *   - the generated native project: `npm run native:generate`
 *
 * Release builds are signed with `android/keystore.properties` when that file
 * exists (the plugin in plugins/withAndroidReleaseSigning.js wires it into
 * Gradle). Without it, Gradle falls back to the template behaviour — a release
 * APK signed with the *debug* key: installable on devices, not uploadable to
 * Google Play.
 *
 * Usage:
 *   node scripts/build-android.cjs                          # release APK
 *   node scripts/build-android.cjs --artifact aab           # release AAB (Play upload)
 *   node scripts/build-android.cjs --variant debug          # debug APK
 *   node scripts/build-android.cjs --allow-default-api      # skip the API URL guard
 *
 * Flags:
 *   --variant  <debug|release>  default: release
 *   --artifact <apk|aab>        default: apk (apk is forced for debug)
 *   --allow-default-api         build even though EXPO_PUBLIC_API_URL is unset
 *                               (the bundle would then call http://localhost:5000,
 *                               which cannot work on a phone)
 *   --no-copy                   leave the artifact in android/app/build/outputs
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const argv = process.argv.slice(2);

function option(name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`[android] ${name} needs a value`);
    process.exit(2);
  }
  return value;
}

const variant = option('--variant', 'release');
const artifact = variant === 'debug' ? 'apk' : option('--artifact', 'apk');
const allowDefaultApi = argv.includes('--allow-default-api');
const copyOut = !argv.includes('--no-copy');

if (!['debug', 'release'].includes(variant)) {
  console.error(`[android] unknown --variant ${variant} (expected debug or release)`);
  process.exit(2);
}
if (!['apk', 'aab'].includes(artifact)) {
  console.error(`[android] unknown --artifact ${artifact} (expected apk or aab)`);
  process.exit(2);
}

function fail(message, hint) {
  console.error(`[android] ${message}`);
  if (hint) console.error(`[android] ${hint}`);
  process.exit(1);
}

function which(binary) {
  const result = spawnSync(process.platform === 'win32' ? 'where' : 'which', [binary], {
    encoding: 'utf8',
  });
  return result.status === 0 ? result.stdout.split('\n')[0].trim() : null;
}

function readLocalProperties() {
  const file = path.join(androidDir, 'local.properties');
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.split('='))
      .filter((pair) => pair.length >= 2 && !pair[0].startsWith('#'))
      .map(([key, ...rest]) => [key.trim(), rest.join('=').trim()]),
  );
}

function appVersion() {
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  return {
    version: appJson.version,
    versionCode: appJson.android?.versionCode ?? 1,
  };
}

function preflight() {
  if (!fs.existsSync(path.join(androidDir, 'gradlew'))) {
    fail('android/ has not been generated yet.', 'Run `npm run native:generate -- --platform android` first.');
  }

  const javaHome = process.env.JAVA_HOME;
  const javaBin = javaHome ? path.join(javaHome, 'bin', 'java') : which('java');
  if (!javaBin || !fs.existsSync(javaBin)) {
    fail(
      'no JDK found (JAVA_HOME unset and `java` not on PATH).',
      'Install JDK 17 (Android Gradle Plugin 8.x rejects JDK 21 in some setups) and re-run.',
    );
  }

  const sdkDir =
    process.env.ANDROID_HOME ||
    process.env.ANDROID_SDK_ROOT ||
    readLocalProperties()['sdk.dir'];
  if (!sdkDir || !fs.existsSync(sdkDir)) {
    fail(
      'no Android SDK found (ANDROID_HOME / ANDROID_SDK_ROOT / android/local.properties sdk.dir).',
      'Install the SDK (platform 34 + build-tools 34.0.0) or use the EAS cloud build documented in docs/mobile/build-runbook.md.',
    );
  }

  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (variant === 'release' && !apiUrl && !allowDefaultApi) {
    fail(
      'EXPO_PUBLIC_API_URL is not set — a release bundle would be built against http://localhost:5000.',
      'Set it (for example EXPO_PUBLIC_API_URL=https://api.windels.com/api/v1) or pass --allow-default-api for a throwaway build.',
    );
  }

  if (variant === 'release') {
    const keystoreProps = path.join(androidDir, 'keystore.properties');
    if (!fs.existsSync(keystoreProps)) {
      console.warn(
        '[android] WARNING: android/keystore.properties is missing — the release artifact will be ' +
          'signed with the DEBUG key (fine for sideloading, rejected by Google Play).',
      );
    }
  }
}

function gradleTask() {
  if (artifact === 'aab') return 'bundleRelease';
  return variant === 'debug' ? 'assembleDebug' : 'assembleRelease';
}

function artifactPath() {
  if (artifact === 'aab') {
    return path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
  }
  return path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    variant,
    `app-${variant}.apk`,
  );
}

function main() {
  preflight();

  const task = gradleTask();
  const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  if (process.platform !== 'win32') fs.chmodSync(gradlew, 0o755);

  console.log(`[android] gradlew ${task}  (variant: ${variant}, artifact: ${artifact})`);

  const build = spawnSync(gradlew, [task, '--no-daemon', '--stacktrace'], {
    cwd: androidDir,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: variant === 'release' ? 'production' : 'development' },
  });

  if (build.status !== 0) {
    fail(`Gradle ${task} failed (exit ${build.status}).`);
  }

  const produced = artifactPath();
  if (!fs.existsSync(produced)) {
    fail(`Gradle reported success but ${path.relative(root, produced)} does not exist.`);
  }

  let finalPath = produced;
  let apkSignerOutput = null;

  if (variant === 'release' && artifact === 'apk') {
    // Report the signer certificate: the difference between "debug key" and
    // "upload key" is the difference between "sideload only" and "Play Store".
    const apksigner = which('apksigner');
    if (apksigner) {
      const verification = spawnSync(apksigner, ['verify', '--print-certs', produced], {
        encoding: 'utf8',
      });
      if (verification.status === 0) {
        apkSignerOutput = verification.stdout
          .split('\n')
          .filter((line) => /certificate DN|SHA-256/.test(line))
          .slice(0, 2)
          .join('\n');
      }
    }
  }

  if (copyOut) {
    const { version, versionCode } = appVersion();
    const outDir = path.join(root, 'dist-native');
    fs.mkdirSync(outDir, { recursive: true });
    finalPath = path.join(
      outDir,
      `wmpc-${version}-${versionCode}-${variant}.${artifact}`,
    );
    fs.copyFileSync(produced, finalPath);
  }

  const stats = fs.statSync(finalPath);
  console.log(`\n[android] built ${path.relative(root, finalPath)} (${(stats.size / 1024 / 1024).toFixed(1)} MiB)`);
  if (apkSignerOutput) console.log(`[android] signer:\n${apkSignerOutput}`);
  if (artifact === 'apk') {
    console.log(`[android] install with: adb install -r ${path.relative(root, finalPath)}`);
  } else {
    console.log('[android] upload the .aab to Google Play (Play Console → Release → App bundle)');
  }
}

main();
