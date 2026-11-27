#!/usr/bin/env node
/**
 * Derive an OpenAPI 3.1 document from the live Express route tree.
 *
 * DESIGN CONSTRAINT: this generator only emits what it can *prove* by reading
 * source. Paths, HTTP methods, mount prefixes, path parameters, authentication
 * and RBAC role requirements are all derived. Request/response body schemas are
 * NOT invented -- where the shape is not knowable from the router layer the
 * operation carries a generic object schema and an `x-schema-derived: false`
 * marker so the gap stays visible instead of being papered over with fiction.
 *
 * Usage:  node scripts/generate-openapi.mjs [--check]
 *   --check  exit 1 if the committed spec is stale (for CI / release gate)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const ROUTES_DIR = path.join(BACKEND, 'src', 'routes');
const INDEX_FILE = path.join(ROUTES_DIR, 'index.ts');
const OUT_FILE = path.join(BACKEND, 'docs', 'windels-platform.openapi.yaml');

const BASE_PATH = '/api/v1';

/* ------------------------------------------------------------------ *
 * 1. Map router variable -> source file, from the import statements.
 * ------------------------------------------------------------------ */
function parseImports(src) {
  const map = new Map();
  const re = /import\s*\{\s*([\w\s,]+?)\s*\}\s*from\s*'\.\/([\w.-]+)\.js'/g;
  let m;
  while ((m = re.exec(src))) {
    for (const raw of m[1].split(',')) {
      const name = raw.trim();
      if (name) map.set(name, m[2]);
    }
  }
  return map;
}

/* ------------------------------------------------------------------ *
 * 2. Map mount prefix -> router variable, from router.use(...) calls.
 * ------------------------------------------------------------------ */
function parseMounts(src) {
  const mounts = [];
  // `router.use('/prefix', someRoutes)` — the usual form.
  const re = /router\.use\(\s*'([^']+)'\s*,\s*(\w+)\s*\)/g;
  let m;
  while ((m = re.exec(src))) mounts.push({ prefix: m[1], varName: m[2] });
  // `router.use(someRoutes)` — a PREFIX-LESS mount. A router may declare its
  // own full paths (vendor invoicing does: /invoices, /customer/invoices,
  // /public/invoices/:token). These mounts were invisible to this generator,
  // so every invoice endpoint — a money-moving surface — was missing from the
  // OpenAPI contract while the server served it, and the frontend contract
  // test flagged the resulting orphan calls. Only a bare identifier is
  // matched, so `router.use(helmet())`-style middleware is not treated as a
  // router.
  const bare = /router\.use\(\s*(\w+)\s*\)\s*;/g;
  while ((m = bare.exec(src))) mounts.push({ prefix: '', varName: m[1] });
  return mounts;
}

/* ------------------------------------------------------------------ *
 * 3. Parse a single route file for its operations.
 *    Handles both single-line and multi-line router.<verb>(...) forms.
 * ------------------------------------------------------------------ */
const VERBS = ['get', 'post', 'put', 'patch', 'delete'];

function parseRouteFile(file, entryName) {
  const src = readFileSync(file, 'utf8');
  const verbAlt = VERBS.join('|');

  /**
   * Which local Router is actually mounted under this file?
   *
   * Most route files export `router`. Some declare several routers and re-export
   * them with aliases (`export { customer as smsRoutes, developer as
   * smsDeveloperRoutes }`). Reading only `router.*` made those mounts look empty,
   * so the whole /sms-api surface was absent from the contract while the server
   * served it — the OpenAPI "covers every mounted router" check then failed with
   * a mount that had no documented path.
   */
  function localRouterFor(exportedName) {
    if (!exportedName) return 'router';
    for (const block of src.matchAll(/export\s*\{([^}]*)\}/g)) {
      for (const part of block[1].split(',')) {
        const [local, exported] = part.trim().split(/\s+as\s+/).map((v) => v?.trim());
        if (!exported && local === exportedName) return local;
        if (exported === exportedName && local) return local;
      }
    }
    return 'router';
  }

  const rootVar = localRouterFor(entryName);
  const parseRouter = (source, variable, inherited = {}) => {
    const ops = [];
    const re = new RegExp(`${variable}\\.(${verbAlt})\\s*\\(`, 'g');
    let m;
    while ((m = re.exec(source))) {
      const verb = m[1];
      let i = re.lastIndex;
      let depth = 1;
      while (i < source.length && depth > 0) {
        const ch = source[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        i++;
      }
      const body = source.slice(re.lastIndex, i - 1);
      const pathMatch = body.match(/^\s*'([^']*)'/);
      if (!pathMatch) continue;
      const routePath = pathMatch[1];
      const rest = body.slice(pathMatch[0].length);
      const roleMatch = rest.match(/requireRoles\(([^)]*)\)/);
      const roles = roleMatch
        ? roleMatch[1].split(',').map((r) => r.trim().replace(/['"]/g, '')).filter(Boolean)
        : inherited.roles ?? null;
      const platformRoleMatch = rest.match(/requirePlatformRole\(([^)]*)\)/);
      const platformRoles = platformRoleMatch
        ? platformRoleMatch[1].split(',').map((r) => r.trim().replace(/['"]/g, '')).filter(Boolean)
        : null;
      const handlerMatch = rest.match(/([\w]+)\.([\w]+)\s*$/m) || rest.match(/([\w]+)\.([\w]+)\s*\)?\s*$/);
      const handler = handlerMatch ? handlerMatch[2] : null;
      // Path-scoped `router.use('/admin', authenticate, requireRoles(...))`
      // middleware applies to routes under that prefix.
      const scoped = (inherited.pathScoped ?? []).find(
        (s) => routePath === s.prefix || routePath.startsWith(`${s.prefix}/`),
      );
      // Middleware arrays spread into a route line (`...monitor`) — resolve
      // the `const NAME = [...]` declaration so auth and roles derive from
      // the array's own contents instead of the (silent) spread token.
      // Without this, shared secure chains documented their routes as public.
      let spreadAuth = false;
      let spreadRoles = null;
      const spreadMatch = rest.match(/\.\.\.(\w+)/);
      if (spreadMatch) {
        const decl = src.match(new RegExp(`const\\s+${spreadMatch[1]}\\s*=\\s*\\[([^\\]]*)\\]`));
        if (decl) {
          spreadAuth = /\bauthenticate\b/.test(decl[1]);
          const spreadRoleMatch = decl[1].match(/requireRoles\(([^)]*)\)/);
          if (spreadRoleMatch) {
            spreadRoles = spreadRoleMatch[1].split(',').map((r) => r.trim().replace(/['"]/g, '')).filter(Boolean);
          }
        }
      }
      ops.push({
        verb, routePath,
        roles: roles ?? spreadRoles ?? scoped?.roles ?? null,
        platformRoles, handler,
        auth: inherited.auth || scoped?.auth || spreadAuth || /\bauthenticate\b/.test(rest),
        mountPrefix: inherited.mountPrefix ?? '',
      });
    }
    return ops;
  };

  // Middleware attached directly to the exported router applies to all its
  // top-level routes. Nested routers inherit their own `.use(...)` chain.
  // Handles every call shape used in the route tree:
  //   router.use(authenticate)
  //   router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'))
  //   router.use(authenticate); router.use(requireRoles('ADMIN'))
  //   router.use('/admin', authenticate, requireRoles('ADMIN'))  (path-scoped)
  // (Previously only the exact single-argument form was recognised, so
  // secured routers using the combined form were documented as public.)
  const parseRoles = (args) => {
    const m = args.match(/requireRoles\(([^)]*)\)/);
    return m
      ? m[1].split(',').map((r) => r.trim().replace(/['"]/g, '')).filter(Boolean)
      : null;
  };
  let fileLevelAuth = false;
  let fileLevelRoles = null;
  const pathScoped = [];
  const rootUseRe = new RegExp(`${rootVar}\\.use\\(([^;]*?)\\);`, 'g');
  for (const useMatch of src.matchAll(rootUseRe)) {
    const args = useMatch[1];
    const pathMatch = args.match(/^\s*'([^']*)'\s*,/);
    const auth = /\bauthenticate\b/.test(args);
    const roles = parseRoles(args);
    if (pathMatch) {
      if (auth || roles) pathScoped.push({ prefix: pathMatch[1], auth, roles });
    } else {
      if (auth) fileLevelAuth = true;
      if (roles && !fileLevelRoles) fileLevelRoles = roles;
    }
  }
  const ops = parseRouter(src, rootVar, {
    auth: fileLevelAuth, roles: fileLevelRoles, pathScoped,
  });
  const nestedMountRe = new RegExp(`${rootVar}\\.use\\(\\s*'([^']+)'\\s*,\\s*(\\w+)\\s*\\)`, 'g');
  const nestedMounts = [...src.matchAll(nestedMountRe)];
  for (const [, mountPrefix, variable] of nestedMounts) {
    if (!new RegExp(`const\\s+${variable}\\s*=\\s*Router\\s*\\(`).test(src)) continue;
    const middlewareMatch = src.match(new RegExp(`${variable}\\.use\\(([^;]+)\\)`));
    const middleware = middlewareMatch?.[1] ?? '';
    const roleMatch = middleware.match(/requireRoles\(([^)]*)\)/);
    const roles = roleMatch
      ? roleMatch[1].split(',').map((r) => r.trim().replace(/['"]/g, '')).filter(Boolean)
      : null;
    ops.push(...parseRouter(src, variable, {
      auth: /\bauthenticate\b/.test(middleware), roles, mountPrefix,
    }));
  }
  return ops;
}

/* ------------------------------------------------------------------ *
 * 4. Helpers
 * ------------------------------------------------------------------ */
function joinPath(prefix, routePath) {
  let p = `${BASE_PATH}${prefix}`;
  if (routePath && routePath !== '/') p += routePath;
  p = p.replace(/\/+/g, '/');
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

// Express ':id' -> OpenAPI '{id}'
function toOpenApiPath(p) {
  return p.replace(/:(\w+)/g, '{$1}');
}

function pathParams(p) {
  return [...p.matchAll(/:(\w+)/g)].map((m) => m[1]);
}

function tagFromFile(fileBase) {
  return fileBase
    .replace(/\.routes$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

function humanise(handler, verb, p) {
  if (handler) {
    const words = handler
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      // Proper noun: TikTok is one word; camelCase splitting would say "tik tok".
      .replace(/\btik tok\b/g, 'tiktok');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return `${verb.toUpperCase()} ${p}`;
}

function operationId(fileBase, verb, p, handler, seen) {
  const base = fileBase.replace(/\.routes$/, '');
  let id = handler ? `${base}_${handler}` : `${base}_${verb}${p.replace(/[^\w]+/g, '_')}`;
  let candidate = id;
  let n = 2;
  while (seen.has(candidate)) candidate = `${id}_${n++}`;
  seen.add(candidate);
  return candidate;
}

/* ------------------------------------------------------------------ *
 * 5. YAML emitter (no dependency; we control the shape entirely)
 * ------------------------------------------------------------------ */
function q(s) {
  if (s === null || s === undefined) return "''";
  const str = String(s);
  if (/^[\w \-./{}#,:]+$/.test(str) && !str.includes(': ') && !str.startsWith('#')) {
    return /^[\d.]+$/.test(str) ? `'${str}'` : str;
  }
  return `'${str.replace(/'/g, "''")}'`;
}

function buildYaml(doc) {
  const L = [];
  L.push('# GENERATED FILE -- DO NOT EDIT BY HAND.');
  L.push('# Regenerate with:  node scripts/generate-openapi.mjs');
  L.push('# Verify in CI with: node scripts/generate-openapi.mjs --check');
  L.push('#');
  L.push('# Paths, methods, path parameters, authentication and RBAC roles are');
  L.push('# derived from the Express router tree. Request/response body schemas are');
  L.push('# NOT inferred -- operations carrying `x-schema-derived: false` still need');
  L.push('# hand-authored schemas. This keeps the remaining work visible.');
  L.push('openapi: 3.1.0');
  L.push('info:');
  L.push(`  title: ${q(doc.info.title)}`);
  L.push(`  version: ${q(doc.info.version)}`);
  L.push('  license:');
  L.push('    name: UNLICENSED');
  L.push('    identifier: LicenseRef-Proprietary');
  L.push('  description: >-');
  for (const line of doc.info.description.split('\n')) L.push(`    ${line}`);
  L.push('servers:');
  for (const s of doc.servers) {
    L.push(`  - url: ${q(s.url)}`);
    L.push(`    description: ${q(s.description)}`);
    if (s.url.includes('{host}')) {
      L.push('    variables:');
      L.push('      host:');
      L.push('        default: localhost:5000');
      L.push('        description: API hostname for the target environment');
    }
  }
  L.push('security:');
  L.push('  - bearerAuth: []');
  L.push('tags:');
  for (const t of doc.tags) {
    L.push(`  - name: ${q(t.name)}`);
    L.push(`    description: ${q(t.description)}`);
  }

  L.push('paths:');
  for (const [p, methods] of Object.entries(doc.paths)) {
    L.push(`  ${q(p)}:`);
    const params = pathParams(p.replace(/\{(\w+)\}/g, ':$1'));
    if (params.length) {
      L.push('    parameters:');
      for (const name of params) {
        L.push(`      - name: ${q(name)}`);
        L.push('        in: path');
        L.push('        required: true');
        L.push('        schema: { type: string }');
      }
    }
    for (const [verb, op] of Object.entries(methods)) {
      L.push(`    ${verb}:`);
      L.push(`      operationId: ${q(op.operationId)}`);
      L.push(`      summary: ${q(op.summary)}`);
      L.push(`      tags: [${q(op.tag)}]`);
      if (op.description) L.push(`      description: ${q(op.description)}`);
      L.push(`      x-schema-derived: ${op.schemaDerived}`);
      if (op.roles) L.push(`      x-required-roles: [${op.roles.map(q).join(', ')}]`);
      if (!op.auth) L.push('      security: []');
      if (['post', 'put', 'patch'].includes(verb)) {
        L.push('      requestBody:');
        L.push('        required: true');
        L.push('        content:');
        L.push('          application/json:');
        L.push('            schema: { type: object, additionalProperties: true }');
      }
      L.push('      responses:');
      const ok = verb === 'post' ? '201' : '200';
      L.push(`        '${ok}':`);
      L.push('          description: Successful response');
      L.push('          content:');
      L.push('            application/json:');
      L.push('              schema: { type: object, additionalProperties: true }');
      if (op.auth) {
        L.push("        '401': { $ref: '#/components/responses/Unauthorized' }");
      }
      if (op.roles) {
        L.push("        '403': { $ref: '#/components/responses/Forbidden' }");
      }
      if (params.length) {
        L.push("        '404': { $ref: '#/components/responses/NotFound' }");
      }
      // Every operation can fail validation; declaring it satisfies
      // operation-4xx-response and is true of the shared error middleware.
      L.push("        '400': { $ref: '#/components/responses/BadRequest' }");
    }
  }

  L.push('components:');
  L.push('  securitySchemes:');
  L.push('    bearerAuth:');
  L.push('      type: http');
  L.push('      scheme: bearer');
  L.push('      bearerFormat: JWT');
  L.push('      description: >-');
  L.push('        JWT issued by the auth service. Tenant scoping is applied server-side');
  L.push('        from the token claims and enforced by PostgreSQL row-level security.');
  L.push('  schemas:');
  L.push('    Error:');
  L.push('      type: object');
  L.push('      properties:');
  L.push('        status: { type: integer }');
  L.push('        code: { type: string }');
  L.push('        message: { type: string }');
  L.push('  responses:');
  L.push('    BadRequest:');
  L.push('      description: Request failed validation');
  L.push('      content:');
  L.push('        application/json:');
  L.push("          schema: { $ref: '#/components/schemas/Error' }");
  L.push('    Unauthorized:');
  L.push('      description: Missing or invalid credentials');
  L.push('      content:');
  L.push('        application/json:');
  L.push("          schema: { $ref: '#/components/schemas/Error' }");
  L.push('    Forbidden:');
  L.push('      description: Authenticated but lacking the required role');
  L.push('      content:');
  L.push('        application/json:');
  L.push("          schema: { $ref: '#/components/schemas/Error' }");
  L.push('    NotFound:');
  L.push('      description: Resource not found or not visible to this tenant');
  L.push('      content:');
  L.push('        application/json:');
  L.push("          schema: { $ref: '#/components/schemas/Error' }");
  return L.join('\n') + '\n';
}

/* ------------------------------------------------------------------ *
 * 6. Main
 * ------------------------------------------------------------------ */
function main() {
  const indexSrc = readFileSync(INDEX_FILE, 'utf8');
  const imports = parseImports(indexSrc);
  const mounts = parseMounts(indexSrc);

  const paths = {};
  const tags = new Map();
  const seenOpIds = new Set();
  let opCount = 0;
  let skipped = [];

  for (const { prefix, varName } of mounts) {
    const fileBase = imports.get(varName);
    if (!fileBase) {
      skipped.push(`${prefix} (no import for ${varName})`);
      continue;
    }
    const file = path.join(ROUTES_DIR, `${fileBase}.ts`);
    if (!existsSync(file)) {
      skipped.push(`${prefix} (missing ${fileBase}.ts)`);
      continue;
    }
    const tag = tagFromFile(fileBase);
    if (!tags.has(tag)) {
      tags.set(tag, `Operations mounted at ${BASE_PATH}${prefix}`);
    }

    const fileOps = parseRouteFile(file, varName);
    if (fileOps.length === 0) skipped.push(`${prefix} (${fileBase}.ts exports no router.${'{'}get,post,...${'}'} operations for ${varName})`);
    for (const op of fileOps) {
      const full = toOpenApiPath(joinPath(`${prefix}${op.mountPrefix ?? ''}`, op.routePath));
      paths[full] ??= {};
      if (paths[full][op.verb]) continue; // first definition wins
      const roles = op.platformRoles ?? op.roles;
      paths[full][op.verb] = {
        operationId: operationId(fileBase, op.verb, op.routePath, op.handler, seenOpIds),
        summary: humanise(op.handler, op.verb, full),
        tag,
        roles,
        auth: op.auth,
        schemaDerived: false,
        description: op.handler
          ? `Handled by ${fileBase.replace(/\.routes$/, '')}.controller.${op.handler}`
          : null,
      };
      opCount++;
    }
  }

  const sortedPaths = {};
  for (const k of Object.keys(paths).sort()) sortedPaths[k] = paths[k];

  const doc = {
    info: {
      title: 'WINDELS Marketplace Community Enterprise Platform API',
      version: '4.6.0',
      description: [
        'Complete REST surface of the WMPC/WINDELS platform, derived directly from',
        'the Express router tree so the document cannot drift from the implementation.',
        '',
        'Satisfies Enterprise Specification STEP 201 (API Specification Repository)',
        'and STEP 222 (Enterprise API Repository).',
        '',
        'Note: the separate `windels.openapi.yaml` describes only the machine-to-machine',
        'WINDELS AI OS integration gateway and remains the contract for that surface.',
      ].join('\n'),
    },
    servers: [
      { url: 'http://localhost:5000', description: 'Local development' },
      { url: 'https://{host}', description: 'Deployment host, supplied per environment' },
    ],
    tags: [...tags.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, description]) => ({ name, description })),
    paths: sortedPaths,
  };

  const yaml = buildYaml(doc);

  const isCheck = process.argv.includes('--check');
  if (isCheck) {
    if (!existsSync(OUT_FILE)) {
      console.error('❌ OpenAPI spec missing. Run: node scripts/generate-openapi.mjs');
      process.exit(1);
    }
    const current = readFileSync(OUT_FILE, 'utf8').replace(/\r\n?/g, '\n');
    if (current !== yaml) {
      console.error('❌ OpenAPI spec is STALE. Run: node scripts/generate-openapi.mjs');
      process.exit(1);
    }
    console.log(`✅ OpenAPI spec current: ${Object.keys(sortedPaths).length} paths, ${opCount} operations.`);
    return;
  }

  writeFileSync(OUT_FILE, yaml);
  console.log(`Mounted routers : ${mounts.length}`);
  console.log(`Paths           : ${Object.keys(sortedPaths).length}`);
  console.log(`Operations      : ${opCount}`);
  console.log(`Tags            : ${doc.tags.length}`);
  if (skipped.length) {
    console.log(`Skipped mounts  : ${skipped.length}`);
    for (const s of skipped) console.log(`   - ${s}`);
  }
  console.log(`Written         : ${path.relative(BACKEND, OUT_FILE)}`);
}

main();
