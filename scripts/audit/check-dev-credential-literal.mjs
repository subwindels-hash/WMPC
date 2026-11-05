#!/usr/bin/env node
/**
 * SEC-15 ratchet guard — Session 8, 2026-11-05.
 *
 * Fails when a TRACKED file contains the Session 7 development-credential token and is not listed in
 * scripts/audit/dev-credential-baseline.txt. It does not scan Git history (gitleaks does that in CI).
 *
 * It is a ratchet, not an allowlist of the value: the value itself is never written in this repository by
 * this script. Entries in the baseline may only be removed (after redaction) or added with an owner note.
 *
 * Usage:
 *   node scripts/audit/check-dev-credential-literal.mjs            # check tracked files in cwd
 *   WMPC_GUARD_ROOT=/some/dir node scripts/audit/check-dev-credential-literal.mjs   # check a directory (tests)
 *
 * Exit codes: 0 = no new occurrence; 1 = new occurrence found; 2 = guard misconfigured.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Built from fragments so this file does not itself contain the token.
const TOKEN = ['wmpc', 'dev'].join('_');
const root = resolve(process.env.WMPC_GUARD_ROOT || process.cwd());
const baselinePath = join(root, 'scripts/audit/dev-credential-baseline.txt');
if (!existsSync(baselinePath)) {
  console.error(`check-dev-credential-literal: baseline missing at ${relative(process.cwd(), baselinePath)}`);
  process.exit(2);
}
const baseline = new Set(
  readFileSync(baselinePath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#')),
);

function trackedFiles() {
  if (process.env.WMPC_GUARD_ROOT) return walk(root);
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\0').filter(Boolean);
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else acc.push(relative(root, p));
  }
  return acc;
}

const hits = [];
for (const rel of trackedFiles()) {
  const abs = join(root, rel);
  if (!existsSync(abs) || statSync(abs).isDirectory()) continue;
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch {
    continue;
  }
  if (text.includes('\u0000')) continue; // binary
  if (text.includes(TOKEN)) hits.push(rel.split('\\').join('/'));
}

const newHits = hits.filter((f) => !baseline.has(f)).sort();
const stale = [...baseline].filter((f) => !hits.includes(f)).sort();

if (stale.length) {
  console.log(`check-dev-credential-literal: ${stale.length} baseline entr${stale.length === 1 ? 'y' : 'ies'} no longer contain the token (remove from baseline to ratchet down):`);
  for (const f of stale) console.log(`  - ${f}`);
}
if (newHits.length) {
  console.error('check-dev-credential-literal: FAIL — new file(s) contain the SEC-15 development credential token:');
  for (const f of newHits) console.error(`  + ${f}`);
  console.error('Remove the credential from the file (use an environment variable or a placeholder). Do not add to the baseline without owner approval (D-22).');
  process.exit(1);
}
console.log(`check-dev-credential-literal: OK — ${hits.length} tracked file(s) still contain the token; all are in the baseline (${baseline.size} entries).`);
process.exit(0);
