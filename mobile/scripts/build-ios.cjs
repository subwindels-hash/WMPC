#!/usr/bin/env node
/**
 * WMPC — build the iOS artifact locally with Xcode.
 *
 * macOS only. iOS binaries cannot be produced anywhere else: the toolchain
 * (Xcode, the iOS SDK, codesign, the Apple notarisation chain) exists only on
 * Apple hardware, and no cross-compiler is supported by Apple. A Linux/Windows
 * checkout can *generate* the Xcode project (npm run native:generate) and can
 * build iOS in the cloud (EAS, or a macOS CI runner), but not compile it.
 *
 * Usage:
 *   node scripts/build-ios.cjs                      # unsigned simulator .app (no Apple account)
 *   node scripts/build-ios.cjs --simulator          # same, explicit
 *   node scripts/build-ios.cjs --method app-store-connect --team-id ABCDE12345
 *   node scripts/build-ios.cjs --export-options ./ios-export.plist
 *
 * Flags:
 *   --simulator                   build a Debug .app for the iOS Simulator and
 *                                 zip it. No signing identity or Apple Developer
 *                                 account is required.
 *   --method <method>             export method for a device build:
 *                                 app-store-connect | release-testing | debugging |
 *                                 enterprise | validation (Xcode 15+),
 *                                 or app-store | ad-hoc | development | enterprise
 *                                 (Xcode 13/14). Default: app-store-connect.
 *   --team-id <TEAMID>            Apple Developer team id (or WMPC_APPLE_TEAM_ID).
 *   --scheme <name>               Xcode scheme. Default: WMPC.
 *   --export-options <file>       use a hand-written ExportOptions.plist instead
 *                                 of generating one.
 *
 * Signing needs, on the Mac: a valid "Apple Distribution" certificate in the
 * login keychain and an App Store Connect provisioning profile matching
 * com.windels.wmpc (or Xcode-managed signing with the team id above).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const iosDir = path.join(root, 'ios');
const argv = process.argv.slice(2);

function option(name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`[ios] ${name} needs a value`);
    process.exit(2);
  }
  return value;
}

const simulator = argv.includes('--simulator');
const method = option('--method', 'app-store-connect');
const teamId = option('--team-id', process.env.WMPC_APPLE_TEAM_ID ?? '');
const scheme = option('--scheme', 'WMPC');
const exportOptionsFile = option('--export-options', null);

function fail(message, hint) {
  console.error(`[ios] ${message}`);
  if (hint) console.error(`[ios] ${hint}`);
  process.exit(1);
}

function which(binary) {
  const result = spawnSync('which', [binary], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.split('\n')[0].trim() : null;
}

function run(command, args, options = {}) {
  console.log(`[ios] $ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) fail(`${command} failed (exit ${result.status})`);
}

function findWorkspace() {
  if (!fs.existsSync(iosDir)) return null;
  const entries = fs.readdirSync(iosDir).filter((name) => name.endsWith('.xcworkspace'));
  return entries.length > 0 ? path.join(iosDir, entries[0]) : null;
}

function appVersion() {
  const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  return {
    version: expo.version,
    buildNumber: String(expo.ios?.buildNumber ?? '1'),
    bundleId: expo.ios?.bundleIdentifier ?? 'com.windels.wmpc',
  };
}

function preflight() {
  if (process.platform !== 'darwin') {
    fail(
      `this host is ${process.platform}; the iOS toolchain only exists on macOS.`,
      'Build the APK locally on this host, and get the .ipa from Cloud build instead — see docs/mobile/build-runbook.md (EAS profile "production", or the Mobile native build workflow).',
    );
  }
  if (!which('xcodebuild')) {
    fail('xcodebuild not found.', 'Install Xcode from the App Store and run `sudo xcode-select -s /Applications/Xcode.app`.');
  }
  if (!findWorkspace()) {
    fail('ios/ has not been generated yet.', 'Run `npm run native:generate -- --platform ios` first (it also needs CocoaPods).');
  }
}

function podInstallIfNeeded() {
  const lockfile = path.join(iosDir, 'Podfile.lock');
  if (fs.existsSync(lockfile)) return;
  if (!which('pod')) {
    fail('CocoaPods is missing.', 'Run `sudo gem install cocoapods` (or `brew install cocoapods`).');
  }
  run('pod', ['install'], { cwd: iosDir });
}

function outDir() {
  const dir = path.join(root, 'dist-native');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function buildSimulator() {
  const derivedData = path.join(root, 'build', 'ios-derived');
  const app = path.join(derivedData, 'Build', 'Products', 'Debug-iphonesimulator', `${scheme}.app`);

  run('xcodebuild', [
    '-workspace', findWorkspace(),
    '-scheme', scheme,
    '-configuration', 'Debug',
    '-sdk', 'iphonesimulator',
    '-destination', 'generic/platform=iOS Simulator',
    '-derivedDataPath', derivedData,
    'CODE_SIGNING_ALLOWED=NO',
    'build',
  ]);

  if (!fs.existsSync(app)) fail(`expected ${path.relative(root, app)} but it is missing`);

  const { version, buildNumber } = appVersion();
  const zip = path.join(outDir(), `wmpc-${version}-${buildNumber}-simulator.zip`);
  fs.rmSync(zip, { force: true });
  run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip]);
  console.log(`\n[ios] simulator build: ${path.relative(root, zip)}`);
  console.log('[ios] unzip and drag the .app onto a booted simulator, or: xcrun simctl install booted <path to .app>');
}

function writeExportOptions() {
  if (exportOptionsFile) {
    const absolute = path.resolve(process.cwd(), exportOptionsFile);
    if (!fs.existsSync(absolute)) fail(`--export-options file not found: ${absolute}`);
    return absolute;
  }
  if (!teamId) {
    fail(
      'a device build needs an Apple Developer team id.',
      'Pass --team-id ABCDE12345 (or set WMPC_APPLE_TEAM_ID), or use --simulator for an unsigned build.',
    );
  }
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>${method}</string>
  <key>teamID</key>
  <string>${teamId}</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>stripSwiftSymbols</key>
  <true/>
  <key>compileBitcode</key>
  <false/>
  <key>destination</key>
  <string>export</string>
</dict>
</plist>
`;
  const file = path.join(root, 'build', 'ExportOptions.plist');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, plist);
  return file;
}

function buildDevice() {
  const { version, buildNumber } = appVersion();
  const archivePath = path.join(root, 'build', `${scheme}.xcarchive`);
  const exportPath = outDir();
  const optionsPlist = writeExportOptions();

  run('xcodebuild', [
    '-workspace', findWorkspace(),
    '-scheme', scheme,
    '-configuration', 'Release',
    '-sdk', 'iphoneos',
    '-archivePath', archivePath,
    'DEVELOPMENT_TEAM=' + teamId,
    'CODE_SIGN_STYLE=Automatic',
    'archive',
  ]);

  run('xcodebuild', [
    '-exportArchive',
    '-archivePath', archivePath,
    '-exportPath', exportPath,
    '-exportOptionsPlist', optionsPlist,
    '--allowProvisioningUpdates',
  ]);

  const produced = fs
    .readdirSync(exportPath)
    .filter((name) => name.endsWith('.ipa'))
    .map((name) => path.join(exportPath, name));

  if (produced.length === 0) fail('Xcode exported no .ipa — check the signing identity and provisioning profile.');
  for (const ipa of produced) {
    const stats = fs.statSync(ipa);
    console.log(`\n[ios] built ${path.relative(root, ipa)} (${(stats.size / 1024 / 1024).toFixed(1)} MiB)`);
  }
  console.log(`[ios] version ${version} (${buildNumber}), method ${method}`);
  console.log('[ios] upload with: xcrun altool --upload-app -f <ipa> -t ios --apiKey <KEY_ID> --apiIssuer <ISSUER_ID>');
}

function main() {
  preflight();
  podInstallIfNeeded();
  if (simulator) {
    buildSimulator();
  } else {
    buildDevice();
  }
}

main();
