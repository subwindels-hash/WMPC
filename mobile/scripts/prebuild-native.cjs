#!/usr/bin/env node
/**
 * WMPC — generate the native Android/iOS projects (`expo prebuild`).
 *
 * The native folders are generated, not committed (`mobile/android`,
 * `mobile/ios` are ignored), so *any* APK/AAB/IPA build starts here. This
 * wrapper exists because three things about running prebuild in this
 * repository are not obvious:
 *
 *  1. Expo 51 downloads `expo-template-bare-minimum` with node-fetch, which in
 *     IPv6-only / proxied sandboxes and CI runners times out even though plain
 *     HTTPS works ("network timeout at: ...tgz"). We resolve and cache the
 *     tarball with the platform `fetch` and hand it to prebuild as a local
 *     file, so an already-warmed cache also builds offline.
 *  2. Prebuild rewrites `package.json` (`android`/`ios` scripts become
 *     `expo run:android` / `expo run:ios`). That silently drops this repo's
 *     offline-capable launcher (`scripts/start-expo.cjs`), so the two script
 *     entries are restored afterwards while every other prebuild edit is kept.
 *  3. Prebuild cannot start until the toolchain patches in
 *     scripts/patch-expo-toolchain.cjs are applied to node_modules. They are
 *     applied here (and by postinstall) before the CLI is invoked.
 *
 * Usage:
 *   node scripts/prebuild-native.cjs                     # android + ios
 *   node scripts/prebuild-native.cjs --platform android
 *   node scripts/prebuild-native.cjs --platform ios --clean
 *   node scripts/prebuild-native.cjs --template ./template.tgz
 *
 * Flags:
 *   --platform <android|ios|all>  default: all
 *   --clean                       delete the existing native folder(s) first
 *                                 (keeps android/local.properties and
 *                                 android/keystore.properties, which are your
 *                                 machine/signing config, not generated code)
 *   --template <file>             use a local bare template tarball
 *   --no-cache                    re-download the bare template
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);

function flag(name) {
  return argv.includes(name);
}

function option(name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`[prebuild] ${name} needs a value`);
    process.exit(2);
  }
  return value;
}

const platform = option('--platform', 'all');
if (!['android', 'ios', 'all'].includes(platform)) {
  console.error(`[prebuild] unknown --platform ${platform} (expected android, ios or all)`);
  process.exit(2);
}

const clean = flag('--clean');
const useCache = !flag('--no-cache');
const explicitTemplate = option('--template', null);

const TEMPLATE_PACKAGE = 'expo-template-bare-minimum';
const CACHE_DIR = path.join(root, '.cache', 'expo-template');

function log(message) {
  console.log(`[prebuild] ${message}`);
}

function expoVersion() {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(root, 'node_modules', 'expo', 'package.json'), 'utf8'),
    ).version;
  } catch {
    return null;
  }
}

/** Cached `expo-template-bare-minimum@sdk-<major>` tarball, or null. */
async function resolveTemplateFile() {
  if (explicitTemplate) {
    const absolute = path.resolve(process.cwd(), explicitTemplate);
    if (!fs.existsSync(absolute)) {
      console.error(`[prebuild] --template file not found: ${absolute}`);
      process.exit(2);
    }
    return absolute;
  }

  const version = expoVersion();
  if (!version) {
    log('expo is not installed yet; run `npm install` in mobile/ first');
    process.exit(2);
  }
  const major = version.split('.')[0];
  const tag = `sdk-${major}`;
  const target = path.join(CACHE_DIR, `${TEMPLATE_PACKAGE}-${tag}.tgz`);

  if (useCache && fs.existsSync(target) && fs.statSync(target).size > 0) {
    log(`using cached bare template (${path.relative(root, target)})`);
    return target;
  }

  try {
    log(`resolving ${TEMPLATE_PACKAGE}@${tag} from the npm registry`);
    const metadataResponse = await fetch(`https://registry.npmjs.org/${TEMPLATE_PACKAGE}`, {
      headers: { accept: 'application/vnd.npm.install-v1+json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!metadataResponse.ok) throw new Error(`registry responded ${metadataResponse.status}`);
    const metadata = await metadataResponse.json();
    const templateVersion = metadata['dist-tags']?.[tag];
    const tarball = templateVersion && metadata.versions?.[templateVersion]?.dist?.tarball;
    if (!tarball) throw new Error(`no dist-tags.${tag} entry`);

    log(`downloading ${tarball}`);
    const archiveResponse = await fetch(tarball, { signal: AbortSignal.timeout(60000) });
    if (!archiveResponse.ok) throw new Error(`tarball responded ${archiveResponse.status}`);
    const bytes = Buffer.from(await archiveResponse.arrayBuffer());

    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(target, bytes);
    log(`cached bare template (${(bytes.length / 1024).toFixed(0)} KiB)`);
    return target;
  } catch (error) {
    log(`could not fetch the bare template (${error.message}); letting expo resolve it itself`);
    return null;
  }
}

function runPatchCheck() {
  execFileSync(process.execPath, [path.join(__dirname, 'patch-expo-toolchain.cjs'), '--check'], {
    cwd: root,
    stdio: 'inherit',
  });
}

function prebuildArgs(templateFile) {
  const args = ['prebuild', '--no-install', '--platform', platform];
  if (clean) args.push('--clean');
  if (templateFile) args.push('--template', templateFile);
  return args;
}

function restoreLauncherScripts(before) {
  const packagePath = path.join(root, 'package.json');
  const after = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const changed = [];
  for (const key of ['android', 'ios']) {
    if (after.scripts?.[key] !== before.scripts?.[key]) {
      after.scripts[key] = before.scripts[key];
      changed.push(key);
    }
  }
  if (changed.length > 0) {
    fs.writeFileSync(packagePath, `${JSON.stringify(after, null, 2)}\n`);
    log(`restored package.json script(s): ${changed.join(', ')} (prebuild rewrote them)`);
  }
}

async function main() {
  runPatchCheck();

  const packagePath = path.join(root, 'package.json');
  const packageBefore = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const templateFile = await resolveTemplateFile();

  const expoBin = path.join(
    root,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'expo.cmd' : 'expo',
  );
  if (!fs.existsSync(expoBin)) {
    console.error('[prebuild] expo CLI is missing; run `npm install` in mobile/ first');
    process.exit(2);
  }

  log(`expo prebuild --platform ${platform}${clean ? ' --clean' : ''}`);
  const result = spawnSync(expoBin, prebuildArgs(templateFile), {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      // Never let the CLI block on an interactive prompt in CI.
      CI: process.env.CI ?? (process.stdout.isTTY ? process.env.CI : '1'),
    },
  });

  restoreLauncherScripts(packageBefore);

  if (result.status !== 0) {
    console.error('\n[prebuild] failed — see the expo output above.');
    process.exit(result.status ?? 1);
  }

  const requested = platform === 'all' ? ['android', 'ios'] : [platform];
  const generated = requested.filter((dir) => fs.existsSync(path.join(root, dir)));
  console.log(`\n[prebuild] native project(s) ready: ${generated.join(', ')}`);
  if (generated.includes('android')) {
    console.log('[prebuild]   Android APK : npm run build:android -- --variant release --artifact apk');
    console.log('[prebuild]   Android AAB : npm run build:android -- --variant release --artifact aab');
  }
  if (generated.includes('ios')) {
    console.log('[prebuild]   iOS .ipa    : npm run build:ios -- --method app-store-connect --team-id <TEAMID>   (macOS + Xcode only)');
    console.log('[prebuild]   iOS .app    : EAS profile "ios-simulator" (no Apple certificates needed)');
  }
  console.log('[prebuild] Cloud builds (no local SDKs): see docs/mobile/build-runbook.md');
}

main().catch((error) => {
  console.error(`[prebuild] ${error.stack ?? error.message}`);
  process.exit(1);
});
