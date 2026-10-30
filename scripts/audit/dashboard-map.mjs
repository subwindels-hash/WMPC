#!/usr/bin/env node
/**
 * WMPC dashboard audit — page → API mapping.
 *
 * For every dashboard page it lists the endpoints that page calls, so the
 * workflow harness can exercise exactly what a dashboard's buttons and forms
 * hit. Grouped by feature area to make coverage auditable.
 *
 * Usage: node scripts/audit/dashboard-map.mjs [--json out]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const report = JSON.parse(fs.readFileSync(path.join(__dirname, 'contract-report.json'), 'utf8'));

const DASHBOARD_ROOTS = ['/dashboard', '/vendor', '/admin', '/control-admin', '/super-admin'];

function pageRoute(file) {
  // frontend/src/app/dashboard/admin/blog/page.tsx -> /dashboard/admin/blog
  const rel = file.replace(/^frontend\/src\/app/, '').replace(/\/(page\.tsx?|layout\.tsx?)$/, '');
  return rel.replace(/\/\([^)]+\)/g, '') || '/';
}

const byPage = new Map();
for (const call of report.resolvedCalls) {
  if (!DASHBOARD_ROOTS.some((r) => call.file.startsWith(`frontend/src/app${r}`))) continue;
  const route = pageRoute(call.file);
  if (!byPage.has(route)) byPage.set(route, []);
  byPage.get(route).push({ verb: call.verb, path: call.norm, raw: call.raw, line: call.line, file: call.file });
}

const pages = [...byPage.entries()]
  .map(([route, calls]) => ({ route, callCount: calls.length, calls }))
  .sort((a, b) => a.route.localeCompare(b.route));

const outFlag = process.argv.indexOf('--json');
const out = outFlag > -1 ? process.argv[outFlag + 1] : path.join(__dirname, 'dashboard-map.json');
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), pages }, null, 2));

console.log(`${pages.length} dashboard pages make API calls\n`);
for (const p of pages) {
  const verbs = p.calls.reduce((a, c) => ((a[c.verb] = (a[c.verb] ?? 0) + 1), a), {});
  console.log(`${p.route.padEnd(52)} ${String(p.callCount).padStart(3)} calls  ${JSON.stringify(verbs)}`);
}
console.log(`\nWrote ${path.relative(repoRoot, out)}`);
