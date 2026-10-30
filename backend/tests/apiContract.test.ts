import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const auditDir = path.join(repoRoot, 'scripts/audit');

/**
 * Dashboard → API contract guard.
 *
 * Every dashboard is a client component whose panels, tables and forms load
 * through `api.<verb>('/path')`. If a page calls a path the backend does not
 * serve, the panel renders an empty state or an error and no amount of clicking
 * fixes it — the failure is invisible to type-checking because the URL is a
 * string.
 *
 * This test rebuilds the real Express route table from backend/src/routes and
 * fails when any frontend call site has no matching route. It is the regression
 * guard for "dashboard calls a missing endpoint".
 */
describe('frontend ↔ backend API contract', () => {
  it('every API call site used by the app matches a mounted backend route', () => {
    execFileSync(process.execPath, [path.join(auditDir, 'route-inventory.mjs')], { cwd: repoRoot, stdio: 'pipe' });
    execFileSync(process.execPath, [path.join(auditDir, 'check-contract.mjs')], { cwd: repoRoot, stdio: 'pipe' });

    const report = JSON.parse(fs.readFileSync(path.join(auditDir, 'contract-report.json'), 'utf8'));

    expect(report.callSites).toBeGreaterThan(500);
    expect(report.unresolvedCalls).toEqual([]);
  }, 120_000);

  it('every mounted router source file exists and exports endpoints', () => {
    execFileSync(process.execPath, [path.join(auditDir, 'route-inventory.mjs')], { cwd: repoRoot, stdio: 'pipe' });
    const inventory = JSON.parse(fs.readFileSync(path.join(auditDir, 'route-inventory.json'), 'utf8'));

    expect(inventory.missingRouterFiles).toEqual([]);
    expect(inventory.endpointCount).toBeGreaterThan(1500);
  }, 120_000);
});
