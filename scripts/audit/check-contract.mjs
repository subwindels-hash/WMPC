#!/usr/bin/env node
/**
 * WMPC dashboard audit — frontend↔backend API contract differ.
 *
 * Every dashboard panel loads through the shared axios client, whose baseURL is
 * `/api/v1`. This script extracts each `api.<verb>('...')` call from the
 * frontend, normalises template literals to `:param` segments, and matches it
 * against the real Express route table produced by route-inventory.mjs.
 *
 * An unmatched call is a dashboard request the backend cannot serve: the panel
 * renders an error or an empty state no matter what the user does.
 *
 * Usage: node scripts/audit/check-contract.mjs [--root frontend/src] [--json out]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };

const SRC = path.resolve(repoRoot, arg('root', 'frontend/src'));
const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-inventory.json'), 'utf8'));

// ---- 1. Normalise the backend route table -------------------------------
function segments(p) {
  return p.split('?')[0].split('/').filter(Boolean);
}
const backend = inventory.endpoints.map((e) => ({
  ...e,
  segs: segments(e.path).map((s) => (s.startsWith(':') ? ':' : s.toLowerCase())),
}));

// ---- 2. Walk the frontend source ---------------------------------------
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.next', 'dist'].includes(entry.name)) continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const CALL_RE = /\bapi\.(get|post|put|patch|delete)\(\s*(['"`])([\s\S]*?)\2/g;
const calls = [];

for (const file of walk(SRC)) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  for (const m of src.matchAll(CALL_RE)) {
    const verb = m[1].toUpperCase();
    let raw = m[3];
    if (!raw.startsWith('/')) continue; // absolute URL or variable — not statically checkable
    raw = raw.split('?')[0];
    // `/products/${id}` and `/products/' + id + '` both become /products/:p
    const norm = raw
      .replace(/\$\{[^}]+\}/g, ':p')
      .replace(/['"`]\s*\+\s*[A-Za-z0-9_.]+\s*\+\s*['"`]/g, ':p');
    const segs = segments(norm).map((s) => (s === ':p' ? ':' : s.toLowerCase()));
    const lineNo = src.slice(0, m.index).split('\n').length;
    calls.push({ verb, raw, norm: '/' + segs.map((s) => (s === ':' ? ':p' : s)).join('/'), segs, file: path.relative(repoRoot, file), line: lineNo, codeLine: (lines[lineNo - 1] ?? '').trim().slice(0, 160) });
  }
}

// ---- 3. Match -----------------------------------------------------------
function matches(call) {
  return backend.filter((ep) => {
    if (ep.verb !== call.verb) return false;
    if (ep.segs.length !== call.segs.length) return false;
    return ep.segs.every((s, i) => s === ':' || call.segs[i] === ':' || s === call.segs[i]);
  });
}

const resolved = [];
const unresolved = [];
for (const c of calls) {
  const hits = matches(c);
  if (hits.length) resolved.push({ ...c, matched: hits.map((h) => `${h.verb} ${h.path}`) });
  else unresolved.push(c);
}

const report = {
  generatedAt: new Date().toISOString(),
  callSites: calls.length,
  distinctPaths: new Set(calls.map((c) => `${c.verb} ${c.norm}`)).size,
  resolved: resolved.length,
  unresolved: unresolved.length,
  resolvedCalls: resolved,
  unresolvedCalls: unresolved,
};

const outPath = arg('json', path.join(__dirname, 'contract-report.json'));
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

console.log(`call sites: ${report.callSites}  distinct: ${report.distinctPaths}`);
console.log(`matched:    ${report.resolved}`);
console.log(`UNMATCHED:  ${report.unresolved}\n`);

const seen = new Set();
for (const u of unresolved) {
  const key = `${u.verb} ${u.norm}`;
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(`${u.verb.padEnd(6)} ${u.norm}`);
  console.log(`       ${u.file}:${u.line}  ${u.codeLine}`);
}
