#!/usr/bin/env node
/**
 * Production preview for the storefront.
 *
 * `next dev` compiles each route on first request. Across 350 routes and 620
 * client components that costs 2-21s per first visit (measured in
 * docs/ops/production-preview-mode.md). This script builds once and serves the
 * compiled output, which is what the Docker image ships.
 *
 *   npm run preview          # build if stale, then serve on :3000
 *   npm run preview -- --no-build   # serve whatever is already built
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nextDir = path.join(root, '.next');
const standalone = path.join(nextDir, 'standalone');
const port = process.env.PORT ?? '3000';
const noBuild = process.argv.includes('--no-build');

/** Newest mtime under a directory, ignoring build output and deps. */
function newestMtime(dir, acc = 0) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) acc = newestMtime(full, acc);
    else {
      try {
        acc = Math.max(acc, fs.statSync(full).mtimeMs);
      } catch {
        /* raced with a delete — ignore */
      }
    }
  }
  return acc;
}

function buildIdMtime() {
  try {
    return fs.statSync(path.join(nextDir, 'BUILD_ID')).mtimeMs;
  } catch {
    return 0;
  }
}

const built = buildIdMtime();
const stale = !built || newestMtime(path.join(root, 'src')) > built || newestMtime(path.join(root, 'public')) > built;

if (noBuild && !built) {
  console.error('No production build found. Run without --no-build.');
  process.exit(1);
}

if (!noBuild && stale) {
  console.log(`▶ ${built ? 'Sources changed' : 'No build found'} — building production bundle (this takes several minutes)…`);
  const build = spawnSync('npx', ['next', 'build'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: process.env.NODE_OPTIONS ?? '--max-old-space-size=3072' },
  });
  if (build.status !== 0) {
    console.error('Build failed — see the output above.');
    process.exit(build.status ?? 1);
  }
} else {
  console.log('▶ Using existing production build.');
}

// Next does not copy these into the standalone tree; without them the server
// answers 404 for every /_next/static asset and every file in public/.
const copies = [
  [path.join(root, 'public'), path.join(standalone, 'public')],
  [path.join(nextDir, 'static'), path.join(standalone, '.next', 'static')],
];
for (const [from, to] of copies) {
  if (!fs.existsSync(from)) continue;
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}
console.log('▶ Copied public/ and .next/static into the standalone tree.');

const serverEntry = path.join(standalone, 'server.js');
if (!fs.existsSync(serverEntry)) {
  console.error(`Missing ${serverEntry}. The build did not produce standalone output.`);
  process.exit(1);
}

console.log(`▶ Serving production build on http://0.0.0.0:${port}`);
const server = spawn(process.execPath, [serverEntry], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, PORT: port, HOSTNAME: process.env.HOSTNAME ?? '0.0.0.0' },
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => process.exit(code ?? 0));
