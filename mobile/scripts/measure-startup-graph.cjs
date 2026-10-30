#!/usr/bin/env node
/**
 * Cold-start module-evaluation census for the mobile client.
 *
 * Metro evaluates every module that is reachable through *static* imports
 * during app startup. Dynamic `import()` is deliberately not followed: those
 * modules are only evaluated when a screen is opened. This script walks that
 * static graph from App.tsx and reports how many first-party source files are
 * evaluated before the first screen can render, plus their total bytes.
 *
 * Usage: node scripts/measure-startup-graph.cjs [entry]
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const entry = process.argv[2] ? path.resolve(root, process.argv[2]) : path.join(root, 'App.tsx');

const seen = new Set();
let sourceBytes = 0;
let firstParty = 0;
const packageRoots = new Set();

const IMPORT_RE = /(?:^|\n)\s*(?:import\s+(?:[^'"]*?\s+from\s+)?|export\s+[^'"]*?\s+from\s+|require\()\s*['"]([^'"]+)['"]/g;

function resolveFile(fromFile, spec) {
  if (!spec.startsWith('.') && !spec.startsWith('@/')) return null;
  let base = spec.startsWith('@/') ? path.join(root, 'src', spec.slice(2)) : path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx'), path.join(base, 'index.js')];
  for (const candidate of candidates) {
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile()) return candidate;
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

function walk(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const source = fs.readFileSync(file, 'utf8');
  sourceBytes += Buffer.byteLength(source);
  firstParty += 1;
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(source)) !== null) {
    const spec = match[1];
    if (!spec.startsWith('.') && !spec.startsWith('@/')) {
      packageRoots.add(spec.split('/')[0].startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
      continue;
    }
    const resolved = resolveFile(file, spec);
    if (resolved) walk(resolved);
  }
}

walk(entry);

console.log(JSON.stringify({
  entry: path.relative(root, entry),
  firstPartyModulesEvaluated: firstParty,
  sourceBytes,
  sourceKiB: Math.round(sourceBytes / 1024),
  externalPackages: packageRoots.size,
}, null, 2));
