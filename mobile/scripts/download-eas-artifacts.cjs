#!/usr/bin/env node
/**
 * WMPC — pull the real installable files out of an `eas build --json` report.
 *
 * `eas build --wait --json` prints one object (or an array, for `--platform all`)
 * describing every finished build. The files themselves live behind
 * `artifacts.buildUrl` (APK / AAB / IPA) or `artifacts.applicationArchiveUrl`
 * (iOS simulator .app archive). This script downloads them into a local folder
 * with predictable names so CI can attach them to the run, and so a developer
 * who ran an EAS build from their machine ends up with the same filenames.
 *
 * Usage:
 *   node scripts/download-eas-artifacts.cjs build.json            # → dist-native/
 *   node scripts/download-eas-artifacts.cjs build.json ./out
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const [, , inputPath, outputArg] = process.argv;

if (!inputPath) {
  console.error('usage: node scripts/download-eas-artifacts.cjs <build.json> [output-dir]');
  process.exit(2);
}

const root = path.resolve(__dirname, '..');
const outputDir = path.resolve(process.cwd(), outputArg ?? path.join(root, 'dist-native'));

function buildsFrom(value) {
  if (Array.isArray(value)) return value;
  // `--platform all` in some eas-cli versions nests one level deeper.
  for (const key of ['builds', 'data']) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return [value];
}

function extensionFor(build, url) {
  const fromUrl = new URL(url).pathname.split('.').pop();
  if (fromUrl && fromUrl.length <= 5 && /^[a-z0-9]+$/i.test(fromUrl)) return fromUrl;
  const artifacts = build.artifacts ?? {};
  if (artifacts.buildUrl) {
    if (build.platform === 'IOS') return 'ipa';
    return build.buildProfile === 'production' ? 'aab' : 'apk';
  }
  return build.platform === 'IOS' ? 'tar.gz' : 'zip';
}

function sanitize(value) {
  return String(value ?? 'unknown').replace(/[^a-zA-Z0-9._-]+/g, '-');
}

async function download(url, destination) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  fs.writeFileSync(destination, Buffer.from(await response.arrayBuffer()));
  return fs.statSync(destination).size;
}

async function main() {
  const report = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), inputPath), 'utf8'));
  const builds = buildsFrom(report).filter(Boolean);
  if (builds.length === 0) throw new Error('no builds in the report');

  fs.mkdirSync(outputDir, { recursive: true });
  const written = [];

  for (const build of builds) {
    if (build.status && build.status !== 'FINISHED') {
      console.error(`[eas-artifacts] skipping ${build.id}: status ${build.status}`);
      continue;
    }
    const artifacts = build.artifacts ?? {};
    const url = artifacts.buildUrl ?? artifacts.applicationArchiveUrl;
    if (!url) {
      console.error(`[eas-artifacts] skipping ${build.id}: no artifact URL (cancelled?)`);
      continue;
    }

    const appVersion = build.appVersion ?? '0.0.0';
    const appBuildVersion = build.appBuildVersion ?? build.metadata?.buildNumber ?? '0';
    const name = `wmpc-${sanitize(build.platform?.toLowerCase())}-${sanitize(appVersion)}-${sanitize(
      appBuildVersion,
    )}-${sanitize(build.buildProfile ?? 'build')}.${extensionFor(build, url)}`;
    const destination = path.join(outputDir, name);

    const size = await download(url, destination);
    written.push({ name, size, url });
    console.log(`[eas-artifacts] ${name} (${(size / 1024 / 1024).toFixed(1)} MiB)`);
  }

  if (written.length === 0) {
    console.error('[eas-artifacts] nothing downloaded');
    process.exit(1);
  }

  console.log(`[eas-artifacts] ${written.length} artifact(s) in ${outputDir}`);
}

main().catch((error) => {
  console.error(`[eas-artifacts] ${error.message}`);
  process.exit(1);
});
