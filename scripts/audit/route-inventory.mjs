#!/usr/bin/env node
/**
 * WMPC dashboard audit — backend route inventory extractor.
 *
 * Builds the real Express route table by:
 *   1. reading mount points from src/routes/index.ts,
 *   2. resolving each mounted symbol to its source file + local variable,
 *   3. collecting every `<routerVar>.<verb>('<path>')` in that file,
 *   4. following in-file nested mounts (`parent.use('/x', child)`) recursively,
 *   5. applying the role gate / auth middleware visible on each handler line.
 *
 * Router variables are discovered rather than hard-coded: several route files
 * name theirs `customer`, `adminRoute`, etc., and an inventory that only knows
 * `router` silently reports live endpoints as missing.
 *
 * Usage: node scripts/audit/route-inventory.mjs [--out path]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const backend = path.join(repoRoot, 'backend');
const routesDir = path.join(backend, 'src/routes');
const indexPath = path.join(routesDir, 'index.ts');

const indexSrc = fs.readFileSync(indexPath, 'utf8');

// ---- resolve exported symbols to files ---------------------------------
const exportToFile = new Map();
for (const m of indexSrc.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/([^']+)'/g)) {
  const file = path.join(routesDir, m[2].replace(/\.js$/, '.ts'));
  for (const raw of m[1].split(',')) {
    const name = raw.trim().split(/\s+as\s+/).pop();
    if (name) exportToFile.set(name, file);
  }
}
// `import xRoutes from './x.routes.js'` default imports
for (const m of indexSrc.matchAll(/import\s+([A-Za-z0-9_]+)\s+from\s*'\.\/([^']+)'/g)) {
  if (!exportToFile.has(m[1])) exportToFile.set(m[1], path.join(routesDir, m[2].replace(/\.js$/, '.ts')));
}

const mounts = [];
for (const m of indexSrc.matchAll(/router\.use\(\s*'([^']+)'\s*,\s*([A-Za-z0-9_]+)\s*\)/g)) {
  mounts.push({ prefix: m[1], varName: m[2], file: exportToFile.get(m[2]) });
}
// Mount without a path segment: `router.use(invoiceRoutes)`. Such a router
// declares absolute paths itself (/invoices, /customer/invoices, ...).
const prefixedSymbols = new Set(mounts.map((m) => m.varName));
for (const m of indexSrc.matchAll(/router\.use\(\s*([A-Za-z0-9_]+)\s*\)/g)) {
  const name = m[1];
  if (prefixedSymbols.has(name)) continue;
  if (!exportToFile.has(name)) continue; // plain middleware, not a router
  mounts.push({ prefix: '', varName: name, file: exportToFile.get(name) });
}

// ---- per-file router discovery -----------------------------------------
const routeCache = new Map();

/** Find `const NAME = Router()` / `express.Router()` declarations. */
function routerVars(src) {
  const names = new Set();
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z0-9_]+)\s*=\s*(?:express\.)?Router\(\)/g)) names.add(m[1]);
  return names;
}

/** Collect endpoints declared on the given router variable in one file. */
function endpointsInFile(file, varName, prefix, seen = new Set(), srcOverride, inherited) {
  const key = `${file}::${varName}`;
  if (seen.has(key)) return [];
  seen.add(key);

  const src = srcOverride ?? fs.readFileSync(file, 'utf8');
  const names = routerVars(src);
  if (!names.has(varName)) names.add(varName);

  // Router-level guards: `router.use(authenticate)` and
  // `router.use(requireRoles('ADMIN'))` apply only to the routes declared
  // AFTER them. Positions are recorded so a public route that precedes the
  // guard (e.g. GET /localization/languages before router.use(authenticate))
  // is not misreported as protected.
  const guards = [];
  const escVar0 = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const m of src.matchAll(new RegExp(`\\b${escVar0}\\.use\\(`, 'g'))) {
    // m[0] ends with '(' — start just after it with the paren already counted.
    const args = callText(src, m.index + m[0].length, 1);
    // A leading string argument scopes the guard to that path prefix, e.g.
    // router.use('/admin', authenticate, requireRoles('ADMIN')). Without this,
    // every buyer route declared after an admin block was reported as
    // admin-only.
    const scopeMatch = args.match(/^\s*(['"`])([^'"`]*)\1/);
    const scope = scopeMatch ? scopeMatch[2] : null;
    if (/optionalAuthenticate/.test(args)) guards.push({ pos: m.index, scope, auth: 'optional', roles: null });
    else if (/\bauthenticate\b/.test(args)) guards.push({ pos: m.index, scope, auth: 'required', roles: null });
    const rolesMatch = args.match(/requireRoles\(([^)]*)\)/);
    if (rolesMatch) {
      guards.push({ pos: m.index, scope, auth: 'required', roles: [...rolesMatch[1].matchAll(/'([^']+)'/g)].map((r) => r[1]) });
    }
  }
  /** Effective guard for a route declared at `pos`. */
  const guardAt = (pos, routePath, routerRelative = routePath) => {
    let auth = inherited?.auth ?? null;
    let roles = inherited?.roles ?? null;
    for (const g of guards) {
      if (g.pos > pos) break;
      // Path-scoped guard: only applies to routes under its prefix.
      // `scope` is relative to the router's own mount prefix (e.g. '/admin'
      // inside a router mounted at /gift-cards/store), so it is matched
      // against the route's path within this router.
      if (g.scope && routerRelative && !routerRelative.startsWith(g.scope)) continue;
      if (g.auth) auth = g.auth;
      if (g.roles) roles = g.roles;
    }
    return { auth, roles };
  };

  const out = [];
  const esc = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // <var>.<verb>('/path', ...) — the argument list may span several lines
  // (common for routes with inline middleware), so the call text is captured
  // with paren balancing instead of stopping at the end of the line.
  const verbRe = new RegExp(`\\b${esc}\\.(get|post|put|patch|delete|all)\\(\\s*(['"\\\`])([^'"\\\`]*)\\2`, 'g');
  for (const m of src.matchAll(verbRe)) {
    const verb = m[1] === 'all' ? 'ALL' : m[1].toUpperCase();
    const sub = m[3];
    // Start after the path literal with the call's opening paren already
    // counted, otherwise the first ')' seen drives depth negative and the
    // scan runs on into the next routes (which is how one route inherited a
    // later route's role gate).
    const rest = callText(src, m.index + m[0].length, 1).trim();
    const rolesMatch = rest.match(/requireRoles\(([^)]*)\)/);
    // Granular permission gate: requirePermission('products', 'create').
    const permMatch = rest.match(/requirePermission\(([^)]*)\)/);
    const permissions = permMatch
      ? [...permMatch[1].matchAll(/'([^']+)'/g)].map((r) => r[1])
      : null;
    const g = guardAt(m.index, joinPath(prefix, sub), sub);
    out.push({
      verb,
      path: joinPath(prefix, sub),
      sub,
      file: path.relative(backend, file),
      roles: rolesMatch ? [...rolesMatch[1].matchAll(/'([^']+)'/g)].map((r) => r[1]) : g.roles,
      permissions,
      auth: /optionalAuthenticate/.test(rest) ? 'optional' : /authenticate/.test(rest) ? 'required' : g.auth,
      source: rest.slice(0, 200),
    });
  }

  // <var>.<verb>('/path') — no trailing args (multi-line handler)
  const bareRe = new RegExp(`\\b${esc}\\.(get|post|put|patch|delete)\\(\\s*(['"\\\`])([^'"\\\`]*)\\2\\s*\\)`, 'g');
  for (const m of src.matchAll(bareRe)) {
    const p = joinPath(prefix, m[3]);
    if (!out.some((e) => e.path === p && e.verb === m[1].toUpperCase())) {
      out.push({ verb: m[1].toUpperCase(), path: p, sub: m[3], file: path.relative(backend, file), roles: null, auth: null, source: '' });
    }
  }

  // <var>.route('/path').get(...).post(...)
  const routeRe = new RegExp(`\\b${esc}\\.route\\(\\s*(['"\\\`])([^'"\\\`]*)\\1\\s*\\)([\\s\\S]{0,400}?);`, 'g');
  for (const m of src.matchAll(routeRe)) {
    const sub = m[2];
    for (const v of m[3].matchAll(/\.(get|post|put|patch|delete)\(/g)) {
      out.push({ verb: v[1].toUpperCase(), path: joinPath(prefix, sub), sub, file: path.relative(backend, file), roles: null, auth: null, source: 'router.route()' });
    }
  }

  // Nested in-file mounts: <var>.use('/sub', childVar)
  const useRe = new RegExp(`\\b${esc}\\.use\\(\\s*(['"\\\`])([^'"\\\`]+)\\1\\s*,\\s*([A-Za-z0-9_]+)`, 'g');
  for (const m of src.matchAll(useRe)) {
    const child = m[3];
    if (names.has(child)) {
      out.push(...endpointsInFile(file, child, joinPath(prefix, m[2]), seen, src, guardAt(m.index)));
    } else {
      out.push({ verb: 'MOUNT', path: joinPath(prefix, m[2]), sub: m[2], file: path.relative(backend, file), roles: null, auth: null, source: `unresolved child ${child}`, unresolvedChild: child });
    }
  }

  return out;
}


/** Return the full text of the call starting at `start` (index of the open paren). */
function callText(src, start, initialDepth = 0) {
  let depth = initialDepth;
  let i = start;
  let inStr = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return src.slice(start);
}

function joinPath(prefix, sub) {
  const p = `${prefix}${sub}`.replace(/\/+/g, '/').replace(/\/$/, '');
  return p || '/';
}

// ---- build the table ----------------------------------------------------
const routes = [];
for (const mount of mounts) {
  if (!mount.file || !fs.existsSync(mount.file)) {
    routes.push({ ...mount, file: mount.file ?? null, error: 'router file not found', endpoints: [] });
    continue;
  }
  const src = fs.readFileSync(mount.file, 'utf8');
  const names = routerVars(src);
  // The mounted symbol may be an alias for a local router (export { router as xRoutes }).
  const alias = src.match(new RegExp(`export\\s*\\{[^}]*\\bas\\s*${mount.varName}\\s*\\}`));
  let target = names.has(mount.varName) ? mount.varName : null;
  if (!target && alias) target = 'router';
  if (!target) target = names.values().next().value ?? 'router';
  routes.push({ ...mount, endpoints: endpointsInFile(mount.file, target, mount.prefix) });
}

const all = routes
  .flatMap((r) => r.endpoints.map((e) => ({ ...e, mount: r.prefix })))
  .filter((e) => e.verb !== 'MOUNT');

const summary = {
  generatedAt: new Date().toISOString(),
  mountCount: routes.length,
  endpointCount: all.length,
  missingRouterFiles: routes.filter((r) => r.error).map((r) => r.prefix),
  unresolvedChildMounts: routes.flatMap((r) => r.endpoints.filter((e) => e.unresolvedChild).map((e) => ({ prefix: r.prefix, child: e.unresolvedChild, file: e.file }))),
  byVerb: all.reduce((acc, e) => ((acc[e.verb] = (acc[e.verb] ?? 0) + 1), acc), {}),
  endpoints: all,
};

const outFlag = process.argv.indexOf('--out');
const outPath = outFlag > -1 ? process.argv[outFlag + 1] : path.join(__dirname, 'route-inventory.json');
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({
  mounts: summary.mountCount,
  endpoints: summary.endpointCount,
  byVerb: summary.byVerb,
  missingRouterFiles: summary.missingRouterFiles,
  unresolvedChildMounts: summary.unresolvedChildMounts.length,
  out: path.relative(repoRoot, outPath),
}, null, 2));
