#!/usr/bin/env node
/**
 * API contract audit.
 *
 * Extracts every backend call the web app and the mobile app make, then checks
 * each METHOD+path against the routes the Express router actually mounts under
 * /api/v1. Run from the repo root:
 *
 *   node tools/audit/api-contract-audit.mjs
 *
 * Exits non-zero when a call has no matching route, so it can gate a release.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');

function dumpRoutes() {
  const out = execFileSync(
    'npx',
    ['tsx', path.join(root, 'tools/audit/dump-routes.ts')],
    {
      cwd: path.join(root, 'backend'),
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://audit:audit@127.0.0.1:5432/audit' },
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  return out.split('\n').filter(Boolean);
}

const HTTP = ['get', 'post', 'put', 'patch', 'delete'];
const HELPERS = { getData: 'GET', postData: 'POST', putData: 'PUT', patchData: 'PATCH', deleteData: 'DELETE' };

function normalise(raw) {
  let value = raw.trim();
  if (!value.startsWith('/')) return null;
  value = value.split('?')[0];
  value = value.replace(/\$\{[^}]*\}/g, ':p');
  value = value.replace(/\/:[A-Za-z0-9_]+/g, '/:p');
  value = value.replace(/\/+/g, '/');
  if (value.length > 1) value = value.replace(/\/$/, '');
  return value;
}

function filesUnder(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.next', 'dist', 'build', 'coverage'].includes(entry.name)) return [];
      return filesUnder(full);
    }
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function extract(dir) {
  const calls = [];
  for (const file of filesUnder(path.join(root, dir))) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(root, file);
    const push = (method, raw, index) => {
      const p = normalise(raw);
      if (!p) return;
      const line = src.slice(0, index).split('\n').length;
      calls.push({ method, path: p, file: rel, line, raw });
    };
    for (const match of src.matchAll(/\bapi\.(get|post|put|patch|delete)\s*(?:<[^>]*>)?\(\s*([`"'])([^`"']+)\2/g)) {
      push(match[1].toUpperCase(), match[3], match.index);
    }
    for (const match of src.matchAll(/\b(getData|postData|putData|patchData|deleteData)\s*(?:<[^>]*>)?\(\s*([`"'])([^`"']+)\2/g)) {
      push(HELPERS[match[1]], match[3], match.index);
    }
    // fetch('/api/v1/...') or axios({ url: '...', method: '...' })
    for (const match of src.matchAll(/\baxios\s*\(\s*\{[\s\S]{0,400}?url:\s*([`"'])([^`"']+)\1[\s\S]{0,200}?method:\s*([`"'])([a-z]+)\3/g)) {
      push(match[4].toUpperCase(), match[2].replace(/^\/api\/v1/, ''), match.index);
    }
  }
  return calls;
}

const backend = new Set(dumpRoutes().map((line) => {
  const [method, ...rest] = line.split(' ');
  return `${method} ${normalise(rest.join(' '))}`;
}));

/**
 * Some call sites interpolate a *literal* verb into a trailing segment, e.g.
 * ``/ai-workforce/tasks/${taskId}/${action}`` — the auditor only sees
 * `/ai-workforce/tasks/:p/:p` while the router declares `.../:id/approve`,
 * `.../:id/reject`, … . Comparing those strings verbatim reported seven
 * endpoints as missing that do exist.
 *
 * A call therefore matches a route when both have the same number of segments
 * and every segment agrees, where an interpolated call segment (`:p`) may stand
 * for a route parameter (`:p`) or for one of the route's literal options. Every
 * non-interpolated call segment must match exactly, so a genuinely undeclared
 * endpoint is still reported.
 */
function routeSegments(key) {
  return key.split(' ')[1]?.split('/').filter(Boolean) ?? [];
}

const backendByMethod = new Map();
for (const key of backend) {
  const method = key.split(' ')[0];
  if (!backendByMethod.has(method)) backendByMethod.set(method, []);
  backendByMethod.get(method).push(routeSegments(key));
}

function matchesRoute(call) {
  const callSegments = call.path.split('/').filter(Boolean);
  const candidates = backendByMethod.get(call.method) ?? [];
  return candidates.some((routeSegmentsList) => {
    if (routeSegmentsList.length !== callSegments.length) return false;
    return callSegments.every((segment, index) => {
      const routeSegment = routeSegmentsList[index];
      if (segment === ':p') return true;
      return segment === routeSegment;
    });
  });
}

function report(name, calls) {
  const unique = new Map();
  for (const call of calls) {
    const key = `${call.method} ${call.path}`;
    if (!unique.has(key)) unique.set(key, call);
  }
  const unmatched = [...unique.values()].filter(
    (call) => !backend.has(`${call.method} ${call.path}`) && !matchesRoute(call),
  );
  console.log(`\n=== ${name}: ${unique.size} unique calls, ${calls.length} call sites ===`);
  if (!unmatched.length) {
    console.log('all calls resolve to a mounted backend route');
  } else {
    for (const call of unmatched.sort((a, b) => a.path.localeCompare(b.path))) {
      console.log(`MISSING  ${call.method.padEnd(6)} ${call.path}  ← ${call.file}:${call.line}`);
    }
  }
  return unmatched.length;
}

let failures = 0;
failures += report('web', extract('frontend/src'));
failures += report('mobile', extract('mobile/src'));

if (failures) {
  console.error(`\n${failures} endpoint(s) have no backend route.`);
  process.exit(1);
}
console.log('\nAPI contract audit passed.');
