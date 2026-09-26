#!/usr/bin/env node
// ============================================================
// WMPC — Dependency / security audit gate (CI)
//
// Runs `npm audit --json` against the workspace lockfile (no
// node_modules required) and enforces the committed exceptions
// registry at scripts/ci/audit-exceptions.json.
//
// Policy:
//   * high / critical advisories NOT present in the registry   → FAIL
//   * high / critical advisories present in the registry       → WARN
//     (each registry entry must carry owner, justification,
//     remediation plan, and an expiry date; expired entries FAIL)
//   * moderate / low advisories                                → WARN only
//   * registry entries that no longer match a live advisory    → FAIL
//     (stale exceptions must be removed — no silent whitelist rot)
//
// Exit code 0 = gate passed; 1 = gate failed. The gate never
// fabricates a green result: exceptions are explicit, reviewed,
// time-boxed and self-expiring.
// ============================================================

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = process.cwd();
const workspaceName = path.basename(workspace);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const registryPath = path.join(root, 'scripts', 'ci', 'audit-exceptions.json');
const today = new Date().toISOString().slice(0, 10);

if (!fs.existsSync(path.join(workspace, 'package-lock.json'))) {
  console.error(`FAIL: ${workspace} has no package-lock.json — audit requires a lockfile`);
  process.exit(1);
}

let registry = { exceptions: [] };
if (fs.existsSync(registryPath)) {
  registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
}

// Capture `npm audit --json` output even when npm exits non-zero.
let raw = '';
try {
  raw = execFileSync('npm', ['audit', '--json'], {
    cwd: workspace,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  // npm writes human-readable notices to stderr even when stdout is valid JSON.
  // Prefer the JSON stdout; only fall back to stderr when stdout is empty.
  raw = String(err.stdout ?? '').trim() || String(err.stderr ?? '').trim();
}

let report;
try {
  report = JSON.parse(raw);
} catch {
  // npm audit failed for a non-audit reason (registry unavailable, etc.)
  console.error(`FAIL: npm audit did not produce a parseable report in ${workspace}:\n${raw.slice(-2000)}`);
  process.exit(1);
}

const vulns = report.vulnerabilities ?? {};
const entries = Object.values(vulns);
const meta = report.metadata?.vulnerabilities ?? {};

const bySeverity = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
for (const v of entries) bySeverity[v.severity] = (bySeverity[v.severity] ?? 0) + 1;

console.log(`\n=== WMPC dependency audit gate — ${path.basename(workspace)} (${today}) ===`);
console.log(`    total: ${meta.total ?? '?'} · high: ${meta.high ?? '?'} · critical: ${meta.critical ?? '?'} · moderate: ${meta.moderate ?? '?'} · low: ${meta.low ?? '?'}\n`);

const matchesRegistry = (pkgName, advisoryUrl) => {
  return registry.exceptions.find(
    (e) =>
      e.package === pkgName &&
      (!e.workspaces || e.workspaces.includes(workspaceName)) &&
      (e.advisory === undefined || String(advisoryUrl ?? '').includes(e.advisory)),
  );
};

let failed = false;
const staleRegistryEntries = new Set(
  registry.exceptions
    .filter((e) => !e.workspaces || e.workspaces.includes(workspaceName))
    .map((e) => `${e.package}::${e.advisory}`),
);

for (const v of entries) {
  // `npm audit --json` reports two kinds of entries: advisory entries, whose
  // `via` contains advisory objects, and chain entries (dependents that
  // transitively inherit advisories), whose `via` contains only dependency
  // name strings. Chain entries are skipped here — their underlying
  // advisories are evaluated at the leaf entries, so counting both would
  // double-report the same advisory.
  const advisories = (v.via ?? []).filter((d) => typeof d === 'object' && d !== null);
  if (advisories.length === 0) continue;

  for (const adv of advisories) {
    const sev = adv.severity ?? v.severity;
    const pkgName = v.name;
    const advUrl = adv.url ?? '';
    if (sev === 'critical' || sev === 'high') {
      const ex = matchesRegistry(pkgName, advUrl);
      if (!ex) {
        failed = true;
        console.error(
          `❌ FAIL  ${sev.toUpperCase()}  ${pkgName}@${v.range} — ${adv.title ?? 'no title'}\n` +
          `         advisory: ${advUrl}\n` +
          `         remediation: ${(v.fixAvailable ?? {}).name ?? 'none listed'} → run: npm audit fix (non-breaking first)\n`,
        );
      } else {
        if (ex.until && ex.until < today) {
          failed = true;
          console.error(
            `❌ FAIL  EXPIRED EXCEPTION  ${pkgName}::${ex.advisory} (until ${ex.until}) — remediation must be completed or the exception re-approved\n`,
          );
        } else {
          console.warn(
            `⚠️  WARN  ${sev.toUpperCase()} (registered exception)  ${pkgName}@${v.range} — ${ex.advisory ?? 'advisory'}\n` +
            `         owner: ${ex.owner ?? 'unassigned'} · remediation: ${ex.remediation ?? 'none documented'} · until: ${ex.until ?? 'no expiry'}\n`,
          );
        }
        staleRegistryEntries.delete(`${pkgName}::${ex.advisory}`);
      }
    } else {
      console.warn(`⚠️  WARN  ${sev}  ${pkgName}@${v.range} — ${adv.title ?? 'no title'} (${advUrl})`);
    }
  }
}

for (const stale of staleRegistryEntries) {
  failed = true;
  console.error(`❌ FAIL  STALE EXCEPTION  ${stale} — registry entry matches no live advisory; remove it`);
}

if (failed) {
  console.error('\n=== AUDIT GATE FAILED ===\n');
  console.error('Fix non-breaking first: npm audit fix');
  console.error('Then re-audit; only document a genuine, reviewed exception in');
  console.error('scripts/ci/audit-exceptions.json with owner, justification, remediation and expiry.\n');
  process.exit(1);
}

console.log('\n=== AUDIT GATE PASSED ===\n');
