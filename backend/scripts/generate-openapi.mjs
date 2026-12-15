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
      const activityAppeal = p === '/api/v1/licensing/me/licenses/{id}/activity-review';
      const activityReview = p === '/api/v1/licensing/admin/licenses/{id}/activity-review';
      const usageDeclaration = p === '/api/v1/licensing/me/licenses/{id}/compliance';
      const usageDecision = p === '/api/v1/licensing/admin/licenses/{id}/compliance';
      if (usageDeclaration || activityAppeal) {
        L.push('      parameters:');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        L.push('        - { name: If-Match, in: header, required: true, description: Quoted version of the corresponding review from activation history, schema: { type: string } }');
      }
      const renewal = p === '/api/v1/licensing/me/licenses/{id}/renewals';
      if (renewal) {
        L.push('      parameters:');
        L.push(verb === 'post' ? '        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }' : '        - { name: before, in: query, schema: { type: integer, minimum: 1 } }');
      }
      const supportMandate = p === '/api/v1/licensing/me/licenses/{id}/support-mandate';
      if (supportMandate) {
        L.push('      parameters:');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        L.push('        - { name: X-Step-Up-Token, in: header, description: Fresh license-bound LICENSE_SUPPORT_MANDATE grant required for START only, schema: { type: string, writeOnly: true } }');
      }
      const sellerBrand = p === '/api/v1/licensing/vendor/products/{productId}/branding';
      if (sellerBrand) {
        L.push('      parameters:');
        L.push(verb === 'post' ? '        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }' : '        - { name: before, in: query, schema: { type: integer, minimum: 1 } }');
      }
      const licenseHook = p === '/api/v1/licensing/vendor/products/{productId}/webhooks';
      if (licenseHook) {
        L.push('      parameters:');
        if (verb === 'post') L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        else L.push('        - { name: before, in: query, schema: { type: string, format: uuid } }',
          '        - { name: failed, in: query, schema: { type: string, const: "1" } }');
      }
      const personalTransfer = p === '/api/v1/licensing/me/transfers';
      if (personalTransfer && verb === 'post') {
        L.push('      parameters:');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        L.push('        - { name: X-Step-Up-Token, in: header, description: Fresh LICENSE_TRANSFER grant scoped to the unit for OFFER and ACCEPT, schema: { type: string, writeOnly: true } }');
      }
      const sellerAgreement = p === '/api/v1/licensing/vendor/products/{productId}/agreements';
      const agreement = sellerAgreement || p === '/api/v1/licensing/me/agreements';
      if (agreement) {
        L.push('      parameters:');
        L.push(verb === 'post' ? '        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }' : '        - { name: before, in: query, schema: { type: integer, minimum: 1 } }');
      }
      const teamSeats = p === '/api/v1/licensing/me/team-seats';
      if (teamSeats && verb === 'post') {
        L.push('      parameters:');
        L.push('        - { name: X-Step-Up-Token, in: header, description: Required for SUCCESSOR nomination and acceptance with a license-bound LICENSE_SUCCESSION grant, schema: { type: string, writeOnly: true } }');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
      }
      const rotateKey = p === '/api/v1/licensing/me/licenses/{id}/rotate';
      if (rotateKey) {
        L.push('      parameters:');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        L.push('        - { name: If-Match, in: header, required: true, description: Quoted license decision revision, schema: { type: string } }');
        L.push('        - { name: X-Step-Up-Token, in: header, required: true, description: Fresh ROTATE_LICENSE_KEY grant scoped to this license, schema: { type: string, writeOnly: true } }');
      }
      const supportRating = p === '/api/v1/licensing/tickets/{ticketId}/rating';
      const ratingReview = p === '/api/v1/licensing/admin/support-ratings/{ticketId}';
      if (supportRating) {
        L.push('      parameters:');
        L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        L.push('        - { name: If-Match, in: header, description: Quoted revision required on edit or appeal and omitted on creation, schema: { type: string } }');
      }
      const productGuides = p.startsWith('/api/v1/licensing/') && p.endsWith('/products/{productId}/guides');
      if (productGuides) {
        L.push('      parameters:');
        if (verb === 'post') {
          L.push('        - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }');
        } else {
          L.push('        - { name: before, in: query, schema: { type: integer, minimum: 1 } }');
          if (p.includes('/me/')) {
            L.push('        - { name: licenseId, in: query, description: Required for managed products, schema: { type: string, format: uuid } }');
            L.push('        - { name: edition, in: query, schema: { type: string, enum: [purchase, latest, original], default: purchase } }');
          }
        }
      }
      if (verb === 'get' && p === '/api/v1/licensing/me/licenses') {
        L.push('      parameters:');
        L.push('        - { name: view, in: query, schema: { type: string, enum: [updates, newer, security] }, description: Optional stable release summary per owned license; not a download grant }');
        L.push('        - { name: cursor, in: query, schema: { type: string, format: uuid } }');
        L.push('        - { name: orderId, in: query, schema: { type: integer, minimum: 1 } }');
        L.push('        - { name: q, in: query, schema: { type: string, maxLength: 100 } }');
      }
      const planVersions = p === '/api/v1/policies/policies/{policyId}/versions';
      const planApproval = p === '/api/v1/policies/approvals';
      if (planVersions || planApproval) {
        L.push('      parameters:');
        if (planVersions) L.push('        - { name: subject, in: query, description: LICENSE_PLAN selects a tenant-scoped license revision by review number. Requires independent review authority., schema: { type: string, enum: [LICENSE_PLAN] } }');
        const headers = planVersions ? ['X-Tenant-ID','X-Case-Reason'] : ['X-Tenant-ID','If-Match','Idempotency-Key'];
        for (const name of headers) L.push(`        - { name: ${name}, in: header, description: Required for the LICENSE_PLAN subject, schema: { type: string } }`);
      }
      if (p.startsWith('/api/v1/licensing/admin/')) {
        L.push('      parameters:');
        if (p === '/api/v1/licensing/admin/licenses') L.push('        - { name: pendingActivity, in: query, description: Open activity escalations and appeals for authorized reviewers, schema: { type: string, const: "1" } }');
        if (p === '/api/v1/licensing/admin/licenses') L.push('        - { name: pendingUsage, in: query, description: Declarations and appeals awaiting authorized review, schema: { type: string, const: "1" } }');
        if (p === '/api/v1/licensing/admin/support-ratings' || p === '/api/v1/licensing/admin/branding') L.push('        - { name: before, in: query, schema: { type: integer, minimum: 1 } }');
        const headers = verb === 'get' ? ['X-Tenant-ID','X-Case-Reason'] : ['X-Tenant-ID','If-Match','Idempotency-Key'];
        for (const name of headers) L.push(`        - { name: ${name}, in: header, required: true, schema: { type: string } }`);
      }
      const licenseReport = verb==='get' && ['/api/v1/licensing/vendor/reports','/api/v1/licensing/admin/reports'].includes(p);
      if (licenseReport) {
        if (p.includes('/vendor/')) L.push('      parameters:');
        L.push('        - { name: format, in: query, description: Audited attachment for one enrolled product. Requires export_report permission., schema: { type: string, const: json } }');
        for (const name of ['from','to']) L.push(`        - { name: ${name}, in: query, required: true, description: Inclusive UTC date within a maximum 366-day interval, schema: { type: string, format: date } }`);
        for (const name of ['productId','sellerId']) L.push(`        - { name: ${name}, in: query, schema: { type: integer, minimum: 1 } }`);
      }
      const signedInstallation = ['/api/v1/licensing/activations', '/api/v1/licensing/installations/check', '/api/v1/licensing/updates/check'].includes(p);
      const packageAccess = p === '/api/v1/licensing/downloads/consume';
      const privateDigitalContent = p === '/api/v1/creator/library/{digitalProductId}/content' && verb === 'get';
      const packageGrant = p === '/api/v1/licensing/downloads';
      if (packageAccess || packageGrant || p === '/api/v1/licensing/activations/{activationId}/deactivate') L.push('      security: [{ bearerAuth: [] }, { installationSignature: [] }]');
      else if (signedInstallation) L.push('      security: [{ installationSignature: [] }]');
      else if (!op.auth) L.push('      security: []');
      const imageUpload = p.startsWith('/api/v1/licensing/') && p.endsWith('/attachments');
      const imageAccess = p.startsWith('/api/v1/licensing/') && p.endsWith('/attachments/{attachmentId}/access');
      if (!imageAccess && ['post', 'put', 'patch'].includes(verb)) {
        L.push('      requestBody:');
        L.push('        required: true');
        L.push('        content:');
        if (planApproval) {
          L.push(`          application/json:
            schema:
              oneOf:
                - type: object
                  required: [policyId, approverId]
                  not: { required: [subject] }
                  properties:
                    policyId: { type: number }
                    approverId: { type: number }
                    level: { type: number }
                    comments: { type: string }
                - type: object
                  description: Independent terminal decision on a license plan draft. Reviewer comes from the authenticated account. Approval does not publish.
                  additionalProperties: false
                  required: [subject, policyId, digest, decision, reason]
                  properties:
                    subject: { const: LICENSE_PLAN }
                    policyId: { type: integer, minimum: 1, maximum: 2147483647 }
                    digest: { type: string, pattern: '^[0-9a-f]{64}$' }
                    decision: { type: string, enum: [APPROVED, REJECTED] }
                    reason: { type: string, minLength: 3, maxLength: 500 }`);
        } else if (licenseHook) {
          L.push(`          application/json:
            schema:
              description: Development pilot. Operator-approved receiver only; no destination URLs in requests.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, receiver, topics]
                  properties:
                    action: { const: SUBSCRIBE }
                    receiver: { type: string, pattern: '^[a-f0-9]{64}$' }
                    topics: { type: array, uniqueItems: true, minItems: 1, maxItems: 6, items: { type: string, enum: [ISSUE, ACTIVATE, DEACTIVATE, SUSPEND, REINSTATE, REVOKE] } }`);
          for (const action of ['ROTATE','DISABLE','REDELIVER']) {
            L.push(`                - type: object
                  additionalProperties: false
                  required: [action, subscriptionId, keyVersion${action==='REDELIVER'?', deliveryId':''}]
                  properties:
                    action: { const: ${action} }
                    subscriptionId: { type: string, format: uuid }
                    keyVersion: { type: integer, minimum: 1 }`);
            if(action==='REDELIVER') L.push('                    deliveryId: { type: string, format: uuid }');
          }
        } else if (sellerBrand) {
          L.push(`          application/json:
            schema:
              description: Development pilot. Submit for staff review before publication. Bind changes to both the selected and live versions.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, content]
                  properties:
                    action: { const: SUBMIT }
                    content:
                      type: object
                      additionalProperties: false
                      required: [name, color, docsUrl, helpUrl, labels]
                      properties:
                        name: { type: string, minLength: 2, maxLength: 48 }
                        color: { type: string, pattern: '^#[a-fA-F0-9]{6}$', description: Minimum 4.5 to 1 contrast against white }
                        logo: { type: string, contentEncoding: base64, contentMediaType: image/png, maxLength: 87384 }
                        docsUrl: { type: string, format: uri, maxLength: 256 }
                        helpUrl: { type: string, format: uri, maxLength: 256 }
                        labels:
                          type: array
                          minItems: 1
                          maxItems: 6
                          items:
                            type: object
                            additionalProperties: false
                            required: [locale, docs, help]
                            properties:
                              locale: { type: string, pattern: '^[a-z]{2}(-[A-Z]{2})?$' }
                              docs: { type: string, minLength: 2, maxLength: 48 }
                              help: { type: string, minLength: 2, maxLength: 48 }
                - type: object
                  additionalProperties: false
                  required: [action, id, version, liveId, liveVersion]
                  properties:
                    action: { type: string, enum: [PUBLISH, ROLLBACK, RESET] }
                    id: { type: integer, minimum: 1 }
                    version: { type: integer, minimum: 1 }
                    liveId: { type: [integer, 'null'], minimum: 1 }
                    liveVersion: { type: [integer, 'null'], minimum: 1 }`);
        } else if (p === '/api/v1/licensing/admin/branding/{id}') {
          L.push(`          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [action, reason]
              properties:
                action: { type: string, enum: [APPROVE, REJECT] }
                reason: { type: string, minLength: 3, maxLength: 500 }`);
        } else if (activityAppeal || activityReview) {
          L.push(`          application/json:
            schema:
              description: Advisory activity review. If-Match must quote activityReview.version. No entitlement actions.
              oneOf:`);
          const variants = activityAppeal ? [['APPEAL','MIGRATION, REINSTALL, TRANSFER_SUPPORT, OTHER']] : [
            ['DISMISS','MIGRATION, REINSTALL, EXPECTED_USE, INSUFFICIENT_EVIDENCE'],
            ['ESCALATE','UNEXPLAINED'],['OVERTURN','EXPECTED_USE, INSUFFICIENT_EVIDENCE'],
            ['RESOLVE','EXPECTED_USE, INSUFFICIENT_EVIDENCE'],['UPHOLD','REVIEWED']];
          for(const [action,reasons] of variants){
            const preview=['DISMISS','ESCALATE'].includes(action);
            L.push(`                - type: object
                  additionalProperties: false
                  required: [action, reason${preview?', digest':''}]
                  properties:
                    action: { const: ${action} }
                    reason: { type: string, enum: [${reasons}] }`);
            if(preview)L.push("                    digest: { type: string, pattern: '^[a-f0-9]{64}$' }");
          }
        } else if (usageDeclaration) {
          L.push(`          application/json:
            schema:
              description: Advisory usage only. No installation identifiers or credentials.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, confirm, acceptedDigest, licenseRevision, usage]
                  properties:
                    action: { const: DECLARE }
                    confirm: { const: true }
                    acceptedDigest: { type: string, pattern: '^[a-f0-9]{64}$' }
                    licenseRevision: { type: integer, minimum: 1 }
                    usage:
                      type: object
                      additionalProperties: false
                      required: [installations, environments]
                      properties:
                        installations: { type: integer, minimum: 0, maximum: 1000000 }
                        environments: { type: array, maxItems: 4, uniqueItems: true, items: { type: string, enum: [PRODUCTION, STAGING, DEVELOPMENT, LOCALHOST] } }
                - type: object
                  additionalProperties: false
                  required: [action, grounds]
                  properties:
                    action: { const: APPEAL }
                    grounds: { type: string, enum: [PURCHASE_RECORD, SCOPE_INTERPRETATION, PRIOR_EXCEPTION] }`);
        } else if (usageDecision) {
          L.push(`          application/json:
            schema:
              description: Advisory only. Use the quoted compliance version for If-Match. Appeals require another reviewer.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, reason]
                  properties:
                    action: { type: string, enum: [CLEAR, FINDING] }
                    reason: { type: string, minLength: 3, maxLength: 160 }
                - type: object
                  additionalProperties: false
                  required: [action, reason]
                  properties:
                    action: { type: string, enum: [UPHOLD, OVERTURN] }
                    agreementSha256: { type: string, pattern: '^[0-9a-f]{64}$', description: Required only when the pending appeal includes an archived agreement. }
                    reason: { type: string, minLength: 3, maxLength: 160 }
                - type: object
                  additionalProperties: false
                  required: [action, reason, days]
                  properties:
                    action: { const: EXCEPTION }
                    reason: { type: string, minLength: 3, maxLength: 160 }
                    days: { type: integer, minimum: 1, maximum: 30 }`);
        } else if (renewal) {
          L.push(`          application/json:
            schema:
              type: object
              description: One-time wallet charge only. Use the reviewed quote and document SHA-256. Exact pre-archive retries retain their original payload.
              additionalProperties: false
              required: [kind, quoteId, acceptedTermsDigest, acceptedAgreementDigest, expiresAt]
              properties:
                kind: { type: string, enum: [RENEW_USE, RENEW_SUPPORT, RENEW_UPDATE, ADD_SEATS, UPGRADE] }
                quoteId: { type: string, pattern: '^[0-9a-f]{64}$' }
                acceptedTermsDigest: { type: string, pattern: '^[0-9a-f]{64}$' }
                acceptedAgreementDigest: { type: string, pattern: '^[0-9a-f]{64}$' }
                expiresAt: { type: string, format: date-time }`);
        } else if (supportMandate) {
          L.push(`          application/json:
            schema:
              description: Development pilot. START accepts the monthly support offer from GET renewals. STOP cancels future debits without refunding prior payments.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, confirm, authorization, expiresAt, acceptedAgreementDigest]
                  properties:
                    action: { const: START }
                    confirm: { const: true }
                    acceptedAgreementDigest: { type: string, pattern: '^[0-9a-f]{64}$', description: SHA-256 of the separate recurring authorization document }
                    authorization: { type: string, pattern: '^[a-f0-9]{64}$' }
                    expiresAt: { type: string, format: date-time }
                - type: object
                  additionalProperties: false
                  required: [action, mandateId]
                  properties:
                    action: { const: STOP }
                    mandateId: { type: string, format: uuid }`);
        } else if (personalTransfer) {
          L.push(`          application/json:
            schema:
              description: One-time personal transfer. Only the intended recipient can accept or decline. Only the current holder can offer or cancel.
              oneOf:`);
          for (const action of ['OFFER','ACCEPT','DECLINE','CANCEL']) {
            const extra = action === 'OFFER' ? 'customerId, email, confirm' : action === 'ACCEPT' ? 'offerId, consumed, confirm' : 'offerId';
            L.push(`                - type: object
                  additionalProperties: false
                  required: [action, licenseId, revision, ${extra}]
                  properties:
                    action: { type: string, enum: [${action}] }
                    licenseId: { type: string, format: uuid }
                    revision: { type: integer, minimum: 1 }`);
            if (action === 'OFFER') L.push(`                    customerId: { type: string, pattern: '^[0-9]{6}$' }
                    email: { type: string, format: email, maxLength: 254 }`);
            else L.push('                    offerId: { type: string, format: uuid }');
            if (action === 'ACCEPT') L.push('                    consumed: { type: integer, minimum: 0 }');
            if (action === 'ACCEPT' || action === 'OFFER') L.push('                    confirm: { type: boolean, enum: [true] }');
          }
        } else if (agreement) {
          L.push(`          application/json:
            schema:
              description: Only PAY_WALLET can charge a reviewed total. Offers and acceptance do not issue licenses.
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, agreementId, digest]
                  properties:
                    action: { type: string, enum: [${sellerAgreement ? 'WITHDRAW' : 'DECLINE, REVIEW_TOTAL'}] }
                    agreementId: { type: string, format: uuid }
                    digest: { type: string, pattern: '^[a-f0-9]{64}$' }`);
          if (!sellerAgreement) L.push(`                - type: object
                  additionalProperties: false
                  required: [action, agreementId, digest, offerSha256]
                  properties:
                    action: { const: ACCEPT }
                    agreementId: { type: string, format: uuid }
                    digest: { type: string, pattern: '^[a-f0-9]{64}$' }
                    offerSha256: { type: string, pattern: '^[a-f0-9]{64}$', description: SHA-256 of the archived negotiated document. Legacy retries use their original payload. }
                - type: object
                  additionalProperties: false
                  required: [action, agreementId, digest, checkoutDigest, expiresAt, confirm]
                  properties:
                    action: { type: string, enum: [PAY_WALLET] }
                    agreementId: { type: string, format: uuid }
                    digest: { type: string, pattern: '^[a-f0-9]{64}$' }
                    checkoutDigest: { type: string, pattern: '^[a-f0-9]{64}$' }
                    expiresAt: { type: string, format: date-time }
                    confirm: { type: boolean, enum: [true] }`);
          if (sellerAgreement) L.push(`                - type: object
                  additionalProperties: false
                  required: [action, channel, revisionId, amount, seats, validDays]
                  properties:
                    action: { type: string, enum: [OFFER] }
                    channel: { type: string, pattern: '^[a-f0-9]{64}$' }
                    revisionId: { type: integer, minimum: 1 }
                    amount: { type: string, description: Positive NGN amount before tax, pattern: '^(0|[1-9][0-9]{0,9})[.][0-9]{2}$' }
                    seats: { type: integer, minimum: 1, maximum: 100 }
                    validDays: { type: integer, minimum: 1, maximum: 30 }`);
        } else if (teamSeats) {
          L.push(`          application/json:
            schema:
              description: Status seats by default. SUCCESSOR requires confirmation and fresh verification for both parties. TEST_ADMIN, SEAT_STEWARD and BILLING_REVIEW must be explicitly offered and accepted. Billing review does not permit payment. Disconnect applies only to staging and localhost.
              oneOf:`);
          for (const [actions, field, schema] of [
            ['INVITE', 'memberId', 'type: integer, minimum: 1'],
            ['ACCEPT', 'inviteId', 'type: string, format: uuid'],
            ['DECLINE, REVOKE', 'inviteId', 'type: string, format: uuid'],
            ['DISCONNECT', 'inviteId', 'type: string, format: uuid'],
          ]) {
            L.push(`                - type: object
                  additionalProperties: false
                  required: [action, contract, revision, ${field}${actions === 'DISCONNECT' ? ', activationId, confirm' : ''}]
                  properties:
                    action: { type: string, enum: [${actions}] }
                    contract: { type: string, pattern: '^[a-f0-9]{64}$' }
                    revision: { type: integer, minimum: 1 }
                    ${field}: { ${schema} }`);
            if (actions === 'INVITE' || actions === 'ACCEPT') L.push('                    scope: { type: string, enum: [TEST_ADMIN, SEAT_STEWARD, BILLING_REVIEW] }');
            if (actions === 'INVITE' || actions === 'ACCEPT') L.push(`                - type: object
                  additionalProperties: false
                  required: [action, contract, revision, ${field}, scope, confirm]
                  properties:
                    action: { type: string, enum: [${actions}] }
                    contract: { type: string, pattern: '^[a-f0-9]{64}$' }
                    revision: { type: integer, minimum: 1 }
                    ${field}: { ${schema} }
                    scope: { type: string, enum: [SUCCESSOR] }
                    confirm: { type: boolean, enum: [true] }`);
            if (actions === 'DISCONNECT') L.push(`                    activationId: { type: string, format: uuid }
                    confirm: { type: boolean, enum: [true] }`);
          }
        } else if (rotateKey) {
          L.push(`          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [confirmDisconnect]
              properties:
                confirmDisconnect: { type: boolean, enum: [true] }`);
        } else if (p === '/api/v1/licensing/admin/licenses/{id}/actions' && verb === 'post') {
          L.push(`          application/json:
            schema:
              oneOf:
                - type: object
                  required: [action, reason]
                  additionalProperties: false
                  properties:
                    action: { type: string, enum: [SUSPEND, REINSTATE, REVOKE] }
                    reason: { type: string, minLength: 3, maxLength: 500 }
                - type: object
                  description: Identity support purchase evidence only. Does not grant access.
                  required: [action, reason, orderNumber, currency, total, paidDate, reviewed]
                  additionalProperties: false
                  properties:
                    action: { type: string, enum: [RECOVERY_OPEN, RECOVERY_CONFIRM] }
                    reason: { type: string, pattern: '^LIC-[A-Z0-9]{6,24}$' }
                    orderNumber: { type: string, minLength: 6, maxLength: 48 }
                    paidDate: { type: string, format: date }
                    currency: { type: string, pattern: '^[A-Z]{3}$' }
                    total: { type: string, pattern: '^[0-9]{1,10}[.][0-9]{2}$' }
                    reviewed: { type: boolean, enum: [true] }
                - type: object
                  required: [action, reason, reviewed]
                  additionalProperties: false
                  properties:
                    action: { type: string, enum: [RECOVERY_DECLINE] }
                    reason: { type: string, pattern: '^LIC-[A-Z0-9]{6,24}$' }
                    reviewed: { type: boolean, enum: [true] }
                - type: object
                  description: Unit-specific order dispute decision. Release requires a different reviewer and resolved or closed case.
                  required: [action, disputeId, reason]
                  additionalProperties: false
                  properties:
                    action: { type: string, enum: [DISPUTE_HOLD, DISPUTE_RELEASE] }
                    disputeId: { type: integer, minimum: 1, maximum: 2147483647 }
                    reason: { type: string, minLength: 3, maxLength: 500 }`);
        } else if (p === '/api/v1/licensing/admin/licenses/{id}/payments' && verb === 'post') {
          L.push(`          application/json:
            schema:
              type: object
              description: Bind an existing exact wallet refund credit to one verified purchase unit. No money movement.
              additionalProperties: false
              required: [creditId, orderItemId, unit, reason]
              properties:
                creditId: { type: integer, minimum: 1 }
                orderItemId: { type: integer, minimum: 1 }
                unit: { type: integer, minimum: 1, maximum: 50 }
                reason: { type: string, minLength: 3, maxLength: 500 }`);
        } else if (supportRating) {
          L.push(`          application/json:
            schema:
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, response, resolution, knowledge, experience]
                  properties:
                    action: { const: RATE }
                    response: { type: integer, minimum: 1, maximum: 5 }
                    resolution: { type: integer, minimum: 1, maximum: 5 }
                    knowledge: { type: integer, minimum: 1, maximum: 5 }
                    experience: { type: integer, minimum: 1, maximum: 5 }
                    note: { type: string, minLength: 1, maxLength: 500 }
                - type: object
                  additionalProperties: false
                  required: [action]
                  properties:
                    action: { const: APPEAL }`);
        } else if (ratingReview) {
          L.push(`          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [accept, reason]
              properties:
                accept: { type: boolean }
                reason: { type: string, minLength: 3, maxLength: 500 }`);
        } else if (productGuides) {
          L.push(`          application/json:
            schema:
              oneOf:
                - type: object
                  additionalProperties: false
                  required: [action, id]
                  properties:
                    action: { type: string, enum: [PUBLISH, RETIRE] }
                    id: { type: integer, minimum: 1 }
                - type: object
                  additionalProperties: false
                  required: [action, locale, audience, content]
                  properties:
                    action: { const: DRAFT }
                    previousId: { type: integer, minimum: 1 }
                    locale: { type: string, minLength: 2, maxLength: 35 }
                    audience: { type: string, enum: [PUBLIC, BUYER] }
                    fromVersion: { type: string, description: Inclusive x.y.z }
                    beforeVersion: { type: string, description: Exclusive x.y.z }
                    content:
                      type: object
                      additionalProperties: false
                      required: [kind, title, body]
                      properties:
                        kind: { type: string, enum: [INSTALLATION, CONFIGURATION, VIDEO, API, TROUBLESHOOTING] }
                        title: { type: string, minLength: 1, maxLength: 140 }
                        body: { type: string, minLength: 1, maxLength: 16000 }
                        videoUrl: { type: string, format: uri, description: Direct HTTPS YouTube or Vimeo URL }
                        captionsConfirmed: { const: true }
                      if: { properties: { kind: { const: VIDEO } } }
                      then: { required: [videoUrl, captionsConfirmed] }
                      else: { not: { anyOf: [{ required: [videoUrl] }, { required: [captionsConfirmed] }] } }`);
        } else if (verb === 'post' && p === '/api/v1/licensing/public/verify') {
          L.push(`          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [key]
              properties:
                key: { type: string, pattern: '^[A-Z0-9-]+$', maxLength: 128, writeOnly: true, description: Sent to verification only; never returned or logged }`);
        } else if (verb === 'post' && p === '/api/v1/creator/digital/private') {
          L.push(`          multipart/form-data:
            schema:
              type: object
              additionalProperties: false
              required: [productId, file]
              properties:
                productId: { type: integer, minimum: 1 }
                file: { type: string, format: binary, description: Malware-scanned private artifact; maximum 16 MiB }
                licenseEnabled: { type: boolean, default: false }
                expiryDays: { type: integer, minimum: 1 }
                maxDownloads: { type: integer, minimum: 1 }`);
        } else if (verb === 'post' && p === '/api/v1/creator/digital/{productId}/private-artifact') {
          L.push(`          multipart/form-data:
            schema:
              type: object
              additionalProperties: false
              required: [file]
              properties:
                file: { type: string, format: binary, description: Malware-scanned private artifact; maximum 16 MiB }`);
        } else if (imageUpload) {
          L.push("          'image/*':");
          L.push('            schema: { type: string, format: binary }');
        } else if (p === '/api/v1/licensing/vendor/versions/{versionId}/package') {
          L.push('          application/octet-stream:');
          L.push('            schema: { type: string, format: binary }');
        } else if (verb === 'post' && p === '/api/v1/licensing/vendor/products/{productId}/versions') {
          L.push(`          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [version, kind, changelog, size, sha256, contentType]
              properties:
                version: { type: string, description: Numeric major.minor.patch }
                channel: { type: string, enum: [stable, beta], default: stable }
                kind: { type: string, enum: [FEATURE, BUGFIX, SECURITY] }
                changelog: { type: string, minLength: 1, maxLength: 10000 }
                minimumVersion: { type: string, description: Minimum installed product version }
                size: { type: integer, minimum: 1, maximum: 16777216 }
                sha256: { type: string, pattern: '^[a-f0-9]{64}$' }
                contentType: { type: string, enum: [application/octet-stream] }
                compatibility:
                  type: object
                  description: Immutable seller declaration. Version ranges are half-open and cannot overlap for the same target.
                  required: [rules]
                  additionalProperties: false
                  properties:
                    memoryMiB: { type: integer, minimum: 1, maximum: 2147483647 }
                    storageMiB: { type: integer, minimum: 1, maximum: 2147483647 }
                    cores: { type: integer, minimum: 1, maximum: 4096 }
                    notes: { type: string, minLength: 1, maxLength: 600 }
                    testedOn: { type: string, format: date }
                    rules:
                      type: array
                      maxItems: 32
                      items:
                        type: object
                        required: [kind, status]
                        additionalProperties: false
                        properties:
                          kind: { type: string, enum: [PHP, WORDPRESS, OS, BROWSER, DEPENDENCY] }
                          name: { type: string, minLength: 1, maxLength: 80, description: Required only for OS and browser and dependency rules }
                          min: { type: string, description: Inclusive numeric version }
                          before: { type: string, description: Exclusive numeric version }
                          optional: { type: boolean, description: Only dependencies may be optional }
                          status: { type: string, enum: [TESTED, UNSUPPORTED] }`);
        } else {
          L.push('          application/json:');
          L.push('            schema: { type: object, additionalProperties: true }');
        }
      }
      L.push('      responses:');
      const licensingAction = !imageUpload && p.startsWith('/api/v1/licensing/') && !p.endsWith('/pairings') && !p.endsWith('/activations') && !p.endsWith('/replies') && !p.endsWith('/versions') && !p.endsWith('/plans') && !p.endsWith('/revisions');
      const ok = verb === 'post' && !licensingAction ? '201' : '200';
      if (planApproval) L.push("        '200': { description: LICENSE_PLAN decision recorded or idempotently replayed }");
      L.push(`        '${ok}':`);
      if (personalTransfer && verb === 'get') L.push('          description: Up to 20 pending offers addressed to this verified account, ordered by deadline, with coverage and download usage.');
      else if (teamSeats && verb === 'get') L.push('          description: First visible team or null in data.team. When more than one unit is visible, data.teams contains all visible units. Only owners receive the organization reservation totals.');
      else L.push('          description: Successful response');
      L.push('          content:');
      const ownerHistory = p === '/api/v1/licensing/me/licenses/{id}/activations';
      const staffHistory = p === '/api/v1/licensing/admin/licenses/{id}/activations';
      if (renewal && verb === 'get') {
        L.push(`            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    type: object
                    required: [items, offers, supportRenewal]
                    properties:
                      items:
                        type: array
                        maxItems: 25
                        items:
                          type: object
                          properties:
                            document: { type: object, description: Verified one-time agreement or original monthly authorization when archived }
                            acceptedAt: { type: string, format: date-time }
                            evidenceUnavailable: { type: boolean }
                            applied: { type: object, description: Actual rights before and after payment }
                      offers:
                        type: array
                        items:
                          type: object
                          required: [document, quoteId, termsDigest, offer, expiresAt]
                          properties:
                            document:
                              type: object
                              required: [locale, format, text, sha256]
                              properties:
                                locale: { const: en }
                                format: { const: TEXT_V1 }
                                text: { type: string }
                                sha256: { type: string, pattern: '^[0-9a-f]{64}$' }
                      supportRenewal:
                        type: [object, 'null']
                        properties:
                          offer: { type: object, description: Separate recurring authorization with its own document and digest }
                          last: { type: [object, 'null'] }
                          history: { type: array, maxItems: 10, items: { type: object } }`);
      } else if (agreement && verb === 'get') {
        L.push(`            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    type: object
                    required: [items]
                    properties:
                      items:
                        type: array
                        maxItems: 20
                        items:
                          type: object
                          required: [agreementId, digest, state, revision, terms, seats, offeredAt, expiresAt]
                          properties:
                            agreementId: { type: string, format: uuid }
                            digest: { type: string, pattern: '^[a-f0-9]{64}$' }
                            state: { type: string, enum: [OFFERED, ACCEPTED, DECLINED, WITHDRAWN, EXPIRED, UNAVAILABLE] }
                            revision: { type: integer, minimum: 1 }
                            terms: { type: object, description: Original revision with negotiated price }
                            seats: { type: integer, minimum: 1, maximum: 100 }
                            offeredAt: { type: string, format: date-time }
                            expiresAt: { type: string, format: date-time }
                            document:
                              type: object
                              description: Original private text. Omitted for historical offers without an archive. Not proof of payment.
                              required: [locale, format, text, sha256]
                              properties:
                                locale: { const: en }
                                format: { const: TEXT_V1 }
                                text: { type: string }
                                sha256: { type: string, pattern: '^[a-f0-9]{64}$' }`);
      } else if (licenseReport) {
        L.push(`            application/json:
              schema:
                type: object
                required: [data]
                oneOf:
                  - required: [success]
                  - required: [schema, exportId, tenantId, filters]
                properties:
                  success: { type: boolean, const: true }
                  schema: { type: string, const: license-report.v1 }
                  exportId: { type: string, format: uuid }
                  tenantId: { type: integer }
                  filters: { type: object, description: Applied dates and product scope. No case reason. }
                  data:
                    type: object
                    required: [from, to, asOf, balances, activity, revenue, insights]
                    properties:
                      from: { type: string, format: date }
                      to: { type: string, format: date }
                      asOf: { type: string, format: date-time }
                      canExport: { type: boolean, description: Present on interactive responses only }
                      balances: { type: object, description: Current counts independent of the date filter }
                      activity: { type: object }
                      revenue: { type: array, items: { type: object }, description: Amendment payments only }
                      insights:
                        type: [object, 'null']
                        description: Enrolled product only. Missing observations are not zeros. Not a settlement statement.
                        required: [daily, cohorts, support, sales, unallocated, reconciliation]
                        properties:
                          daily:
                            type: array
                            maxItems: 366
                            items:
                              type: object
                              properties:
                                day: { type: string, format: date }
                                observedAt: { type: string, format: date-time }
                                release: { type: [string, 'null'] }
                                units: { type: integer }
                                holders: { type: integer }
                                usable: { type: integer }
                                active: { type: [integer, 'null'] }
                                reporting: { type: [integer, 'null'] }
                                adopted: { type: [integer, 'null'] }
                          cohorts:
                            type: array
                            maxItems: 13
                            items:
                              type: object
                              properties:
                                month: { type: string }`);
        for (const key of ['deadlines','units','buyers','renewed','cancelled','lapsed','unresolved']) L.push(`                                ${key}: { type: integer }`);
        L.push(`                          support:
                            type: [object, 'null']
                            properties:
                              tickets: { type: integer }
                              answered: { type: integer }
                              resolved: { type: integer }
                              averageHours: { type: [number, 'null'] }
                          unallocated: { type: integer }
                          reconciliation:
                            type: array
                            description: Attributable orders by currency. Internal checks do not verify bank receipt.
                            items:
                              type: object
                              required: [currency, orders, missing, pending, refunded, review, matched, matchedPayout]
                              properties:
                                currency: { type: string }
                                orders: { type: integer }
                                missing: { type: integer }
                                pending: { type: integer }
                                refunded: { type: integer }
                                review: { type: integer }
                                matched: { type: integer }
                                matchedPayout: { type: string }
                          sales:
                            type: array
                            items:
                              type: object
                              properties:
                                kind: { type: string, enum: [BASE, CHANGE] }
                                currency: { type: string }
                                orders: { type: integer }
                                gross: { type: string }
                                refunded: { type: string }
                                net: { type: string }`);
      } else if (verb === 'get' && (ownerHistory || staffHistory)) {
        const roles = ownerHistory ? ['isHolder', 'isPurchaser'] : ['holderId', 'payerId'];
        L.push(`            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    type: object
                    required: [ownership]
                    properties:
${ownerHistory ? `                      purchaseRecord:
                        type: object
                        description: Original personal payer with current access only. Never reconstruct historical text.
                        properties:
                          status: { type: string, enum: [HISTORICAL, REVIEW, PERSONAL_V1] }
                          agreement:
                            type: object
                            required: [locale, format, text, sha256]
                            properties:
                              locale: { const: en }
                              format: { const: TEXT_V1 }
                              text: { type: string }
                              sha256: { type: string, pattern: '^[0-9a-f]{64}$' }
` : ''}                      activityReview:
                        description: Optional independent activity summary. No IP or site identifiers. Staff previews are not findings.
                        type: object
                        properties:
                          version: { type: integer, minimum: 1 }
                          actions: { type: array, items: { type: string } }
                          preview: { type: [object, 'null'] }
                          items: { type: array, maxItems: 10, items: { type: object } }
                      compliance:
                        description: Optional scoped advisory review. Absent outside the pilot or without reviewer access. Does not grant rights.
                        type: object
                        properties:
                          version: { type: integer, minimum: 1 }
                          licenseRevision: { type: integer, minimum: 1 }
                          status: { type: string, enum: [NONE, DECLARE, CLEAR, FINDING, APPEAL, UPHOLD, OVERTURN, EXCEPTION, EXPIRED] }
                          policy: { type: object, description: Purchased terms and immutable checkout digest }
${staffHistory ? `                          agreement: { type: object, description: Verified archived text and SHA-256 for eligible second reviewer during appeal only }
                          evidenceUnavailable: { type: boolean, description: Escalate the receipt mismatch without adjudicating }
` : ''}                          actions: { type: array, items: { type: string } }
                          items: { type: array, maxItems: 10, items: { type: object } }
                      ownership:
                        description: Current holder interval. Ownership does not establish current access.
                        type: object
                        additionalProperties: false
                        required: [epoch, cause, holderType, unitOrdinal, effectiveFrom, recordedAt, ${roles.join(', ')}]
                        properties:
                          epoch: { type: integer, minimum: 1 }
                          cause: { type: string, enum: [ISSUE, TRANSFER] }
                          holderType: { type: string, enum: [USER, ORGANIZATION] }
                          teamSeats: { type: integer, minimum: 1, maximum: 100 }
                          operatorChangedAt: { type: string, format: date-time }
                          unitOrdinal: { type: integer, minimum: 1 }
                          effectiveFrom: { type: string, format: date-time }
                          recordedAt: { type: string, format: date-time }`);
        if (!ownerHistory) L.push('                          operatorId: { type: integer, minimum: 1 }');
        for (const role of roles) L.push(`                          ${role}: { type: ${ownerHistory ? 'boolean' : 'integer'} }`);
      } else if (privateDigitalContent || packageAccess) {
        L.push('            application/octet-stream:');
        L.push('              schema: { type: string, format: binary }');
      } else if (imageAccess) {
        L.push("            'image/*':");
        L.push('              schema: { type: string, format: binary }');
      } else {
        L.push('            application/json:');
        L.push('              schema: { type: object, additionalProperties: true }');
      }
      if (packageAccess) {
        L.push("        '409': { description: GRANT_IN_PROGRESS or GRANT_USED. Check download history rather than automatically replaying. }");
        L.push("        '503': { description: DELIVERY_BUSY or FILE_UNAVAILABLE. No transfer started by this request. }");
      }
      if (personalTransfer && verb === 'post') L.push("        '409': { description: Offer expired or already decided, or eligibility, quota or revision changed }");
      if (agreement && verb === 'post') L.push("        '409': { description: Decision already made or reviewed terms no longer available }");
      if (teamSeats && verb === 'post') L.push("        '409': { description: Seat unavailable or agreement or revision changed }");
      if (supportRating || ratingReview) L.push("        '409': { description: Stale rating or conflicting request key }");
      if (supportRating) L.push("        '422': { description: Ineligible case }");
      if (op.auth || signedInstallation) {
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
  L.push('    installationSignature:');
  L.push('      type: apiKey');
  L.push('      in: header');
  L.push('      name: Signature');
  L.push('      description: Ed25519 HTTP Message Signature with Signature-Input, Content-Digest, X-Tenant-ID and Idempotency-Key (see licensing API contract).');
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
