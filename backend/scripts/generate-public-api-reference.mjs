#!/usr/bin/env node
/** Build the PUBLIC API reference, never a copy of the engineering inventory.
 * --check: verify sources, generated files, OpenAPI and example schemas (CI).
 * --accept-source-changes: explicitly accept the reviewed source fingerprints.
 * A normal regeneration refuses changed backend semantics until reviewed.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { z } from 'zod';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import { parse } from 'yaml';
import { PUBLIC_OPERATIONS } from './api-reference-contracts.mjs';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.dirname(backend);
const check = process.argv.includes('--check');
const accept = process.argv.includes('--accept-source-changes');
const reviewFile = path.join(backend, 'docs/api-reference-review.json');
const outputFile = path.join(repo, 'frontend/src/lib/public-api-reference.json');
const read = (relative) => fs.readFileSync(path.join(backend, relative), 'utf8');
// Git may check these UTF-8 files out with CRLF on Windows. Pin semantic source
// content independent of the checkout's line-ending convention.
const hash = (text) => createHash('sha256').update(text.replace(/\r\n?/g, '\n')).digest('hex');

// These private source paths are NEVER emitted into the frontend artifact.
const sources = new Set([
  'prisma/schema.prisma', 'src/config/database.ts', 'src/middleware/rbac.middleware.ts',
  'src/routes/developerPlatform.routes.ts', 'src/controllers/developerPlatform.controller.ts', 'src/services/developerPlatform.service.ts',
  'src/routes/index.ts', 'src/index.ts', 'src/utils/response.ts', 'src/utils/pagination.ts',
  'src/middleware/auth.middleware.ts', 'src/middleware/rateLimit.middleware.ts',
  'src/middleware/tenant.middleware.ts', 'src/middleware/errorHandler.ts',
  'src/services/auth.service.ts', 'src/services/user.service.ts', 'src/services/product.service.ts',
  'src/services/productReaction.service.ts',
  'src/services/search.service.ts', 'src/services/storefront.service.ts', 'src/services/location.service.ts', 'src/services/order.service.ts', 'src/services/wallet.service.ts',
  'src/services/shipment.service.ts', 'src/services/paymentGateway.service.ts',
  'src/services/digitalProduct.service.ts', 'src/services/appointment.service.ts', 'src/services/event.service.ts',
  // The developer gift-card reference has richer, hand-reviewed partial
  // projections. Pin both those projections and every runtime contract that
  // defines their authentication, idempotency, routing and serialization.
  'docs/gift-card-public-api-reference.json',
  'src/controllers/giftCardPublicApi.controller.ts', 'src/routes/giftCardPublicApi.routes.ts', 'src/routes/developers.routes.ts',
  'src/middleware/developerApiAuth.middleware.ts', 'src/services/giftCardPublicApi.service.ts',
  'src/services/apiIdempotency.service.ts', 'src/services/giftCardWebhook.service.ts',
]);
const prismaDomainsDir = path.join(backend, 'prisma/domains');
if (fs.existsSync(prismaDomainsDir) && fs.statSync(prismaDomainsDir).isDirectory()) {
  for (const domainFile of fs.readdirSync(prismaDomainsDir).filter((f) => f.endsWith('.prisma')).sort()) {
    sources.add(`prisma/domains/${domainFile}`);
  }
}
const giftCardReference = JSON.parse(read('docs/gift-card-public-api-reference.json'));
for (const entry of PUBLIC_OPERATIONS) sources.add(`src/controllers/${entry.controller}.controller.ts`);
// Inventory freshness is checked before trusting even a single operation ID.
execFileSync(process.execPath, ['scripts/generate-openapi.mjs', '--check'], { cwd: backend, stdio: 'pipe' });
const inventory = parse(read('docs/windels-platform.openapi.yaml'));
const byId = new Map();
const byRoute = new Map();
for (const [url, methods] of Object.entries(inventory.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    if (!op || typeof op !== 'object' || !op.operationId) continue;
    if (byId.has(op.operationId) && PUBLIC_OPERATIONS.some((entry) => entry.id === op.operationId)) throw new Error(`Ambiguous reviewed operation ID: ${op.operationId}`);
    const found = { url, method, op };
    byId.set(op.operationId, found);
    byRoute.set(`${method} ${url}`, found);
  }
}
const giftCardOperationIds = new Set();
for (const [url, methods] of Object.entries(giftCardReference.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    if (giftCardOperationIds.has(op.operationId) || PUBLIC_OPERATIONS.some((entry) => entry.id === op.operationId)) throw new Error(`Duplicate reviewed operation ID: ${op.operationId}`);
    giftCardOperationIds.add(op.operationId);
    // Public operation IDs are deliberately stable and need not expose the
    // internal inventory's controller-derived IDs. The route + method is the
    // authoritative existence check; source fingerprints pin the semantics.
    const found = byRoute.get(`${method} ${url}`);
    if (!found) throw new Error(`Reviewed operation no longer exists: ${op.operationId} (${method.toUpperCase()} ${url})`);
  }
}
// Pin route files too: the inventory is not a request/response contract.
for (const entry of PUBLIC_OPERATIONS) {
  const found = byId.get(entry.id);
  if (!found) throw new Error(`Reviewed operation no longer exists: ${entry.id}`);
  const routeBase = entry.id.slice(0, entry.id.indexOf('_'));
  sources.add(`src/routes/${routeBase}.routes.ts`);
}
const fingerprints = Object.fromEntries([...sources].sort().map((file) => [file, hash(read(file))]));
const previous = fs.existsSync(reviewFile) ? JSON.parse(fs.readFileSync(reviewFile, 'utf8')) : {};
if (JSON.stringify(previous) !== JSON.stringify(fingerprints)) {
  if (!accept || check) throw new Error('Reviewed API sources changed. Review contracts, then run api-reference:generate -- --accept-source-changes. Do not auto-accept in CI.');
  fs.writeFileSync(reviewFile, JSON.stringify(fingerprints, null, 2) + '\n');
}

/** Read only the selected Zod expression, not controller imports/startup code. */
function controllerSchema(controller, symbol) {
  const text = read(`src/controllers/${controller}.controller.ts`);
  const ast = ts.createSourceFile('controller.ts', text, ts.ScriptTarget.Latest, true);
  let expression;
  const visit = (node) => {
    if (!symbol.startsWith('@') && ts.isVariableDeclaration(node) && node.name.getText(ast) === symbol) expression = node.initializer;
    if (symbol.startsWith('@') && ts.isFunctionDeclaration(node) && node.name?.text === symbol.slice(1)) {
      const findParse = (child) => {
        if (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression) && child.expression.name.text === 'parse') {
          const expr = child.expression.expression;
          if (expr.getText(ast).startsWith('z.')) expression = expr;
        }
        ts.forEachChild(child, findParse);
      };
      ts.forEachChild(node, findParse);
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  if (!expression) throw new Error(`Cannot derive schema: ${controller}.${symbol}`);
  // Repository source is trusted; no request/user text is evaluated here.
  const schema = vm.runInNewContext(`(${expression.getText(ast)})`, { z }, { timeout: 1000 });
  // Zod 4 converts its own schemas; the third-party converter only understands
  // the v3 internals and silently returns an empty schema. draft-7 is kept
  // because the generated document and the Ajv validator below are draft-7.
  const json = z.toJSONSchema(schema, { target: 'draft-7', io: 'input' });
  delete json.$schema;
  // Normalise the converter's output to the published contract.
  //
  // Zod object schemas strip unknown fields rather than rejecting a request, so
  // never advertise additionalProperties:false as if it were a rejection.
  //
  // Zod 4's own converter also adds two things the reviewed document has never
  // published: safe-integer bounds on every `z.number()` (implementation detail,
  // number 2^53-1 is not a business limit) and a regex alongside `format: email`.
  // They are dropped so the public contract stays byte-identical across the
  // converter change and consumers do not see a spurious contract diff.
  const normalise = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(normalise); return; }
    if (node.additionalProperties === false) node.additionalProperties = true;
    if (node.type === 'object' && node.additionalProperties === undefined) node.additionalProperties = true;
    if (node.minimum === -Number.MAX_SAFE_INTEGER) delete node.minimum;
    if (node.maximum === Number.MAX_SAFE_INTEGER) delete node.maximum;
    if (node.format === 'email' && typeof node.pattern === 'string') delete node.pattern;
    // Zod 4 emits `default` ahead of the type keywords; the reviewed document
    // has always listed it last. Re-insert it in that position so the published
    // bytes do not churn on every consumer diff.
    if (Object.hasOwn(node, 'default')) {
      const value = node.default;
      delete node.default;
      node.default = value;
    }
    for (const value of Object.values(node)) normalise(value);
  };
  normalise(json);
  return json;
}

const errorSchema = {
  type: 'object', required: ['success', 'error'],
  properties: { success: { const: false }, error: { type: 'object', required: ['code', 'message'], properties: {
    code: { type: 'string' }, message: { type: 'string' }, details: {},
  } } },
};
const errorExample = { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid request data', details: [{ field: '<field-name>', message: 'Invalid input' }] } };
const rateHeaders = Object.fromEntries(['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After'].map((name) => [name, { description: name === 'Retry-After' ? 'On throttled responses, seconds before retrying.' : 'Actual deployment quota; follow these headers rather than hard-coding a budget.', schema: { type: 'string' } }]));
const paginationSchema = { type: 'object', required: ['page', 'limit', 'total', 'totalPages'], properties: Object.fromEntries(['page', 'limit', 'total', 'totalPages'].map((key) => [key, { type: 'integer' }])) };
const tenant = { name: 'X-Tenant-ID', in: 'header', required: false, description: 'Assigned tenant numeric ID or slug where required for the integration. Must match the caller’s authorized tenant; never select an unrelated tenant.', schema: { type: 'string' } };
const paths = {};
const groups = [...new Set(PUBLIC_OPERATIONS.map((entry) => entry.group))];
const ajv = new Ajv({ allErrors: true, unknownFormats: 'ignore' });
const queryAjv = new Ajv({ allErrors: true, unknownFormats: 'ignore', coerceTypes: true });

for (const entry of PUBLIC_OPERATIONS) {
  const { url, method, op } = byId.get(entry.id);
  if (op['x-required-roles']?.length || op['x-required-platform-roles']?.length || /\/(admin|secrets|internal|documentation)(\/|$)/.test(url)) {
    throw new Error(`Privileged operation cannot be published: ${entry.id}`);
  }
  const secured = !(Array.isArray(op.security) && op.security.length === 0);
  const schema = entry.schema ? controllerSchema(entry.controller, entry.schema) : null;
  const query = entry.manualQuery ?? (schema && !entry.body ? schema : null);
  const body = entry.manualBody ?? (entry.body ? schema : null);
  if (entry.queryExample) {
    const exampleQuery = Object.fromEntries(new URLSearchParams(entry.queryExample));
    if (!query || Object.keys(exampleQuery).some((name) => !Object.hasOwn(query.properties, name)) || !queryAjv.validate(query, exampleQuery)) throw new Error(`${entry.id}: query example contradicts reviewed query fields/schema`);
  }
  const parameters = [tenant];
  for (const name of url.matchAll(/\{(\w+)\}/g)) {
    parameters.push({ name: name[1], in: 'path', required: true, description: 'Numeric resource ID. Access is checked on the server.', schema: { type: 'integer' }, example: 101 });
  }
  if (query) {
    for (const [name, property] of Object.entries(query.properties ?? {})) {
      parameters.push({ name, in: 'query', required: query.required?.includes(name) ?? false, schema: property, description: name === 'tags' ? 'Comma-separated tag values.' : `See schema constraints for ${name}.` });
    }
  }
  const responseSchema = {
    type: 'object', required: ['success', 'data', ...(entry.paginated ? ['meta'] : [])],
    properties: { success: { const: true }, data: entry.data, ...(entry.paginated ? { meta: { type: 'object', required: ['pagination'], properties: { pagination: paginationSchema }, additionalProperties: true } } : {}) },
    additionalProperties: true,
  };
  const example = { success: true, data: entry.example, ...(entry.paginated ? { meta: { pagination: entry.pagination } } : {}) };
  if (!ajv.validate(responseSchema, example)) throw new Error(`${entry.id}: invalid response example: ${ajv.errorsText()}`);
  if (body && !ajv.validate(body, entry.request)) throw new Error(`${entry.id}: request example contradicts actual controller schema: ${ajv.errorsText()}`);
  const errorStatuses = new Set(['403', '404', '429', '500', ...(schema ? ['400'] : []), ...(secured ? ['401'] : []), ...(entry.errors ?? [])]);
  const responses = { '200': { description: 'Successful response. Synthetic example, not live account data. The data schema is a partial, extensible projection of the actual service response.', headers: rateHeaders, content: { 'application/json': { schema: responseSchema, example } } } };
  const descriptions = { '400': 'Validation or request failure', '401': 'Missing, expired, invalid credential or inactive account', '403': 'Tenant, resource ownership or account authorization denied', '404': 'Resource or tenant not found', '429': 'Rate limit exceeded; honor Retry-After', '500': 'Unexpected failure; internal details are not returned' };
  for (const status of errorStatuses) {
    responses[status] = { description: descriptions[status], ...(status === '429' ? { headers: rateHeaders } : {}), content: { 'application/json': { schema: errorSchema, example: status === '400' ? (schema ? errorExample : { success: false, error: { code: 'INVALID_INPUT', message: 'Invalid order ID' } }) : { success: false, error: { code: ({ '401': ({ auth_login: 'INVALID_CREDENTIALS', auth_loginWithTwoFactor: 'INVALID_2FA_CODE', auth_refreshToken: 'INVALID_REFRESH_TOKEN' })[entry.id] ?? 'UNAUTHORIZED', '403': 'TENANT_INACTIVE', '404': 'TENANT_NOT_FOUND', '429': 'RATE_LIMIT_EXCEEDED', '500': 'INTERNAL_ERROR' })[status], message: descriptions[status] } } } } };
  }
  const publicOp = {
    operationId: entry.id, tags: [entry.group], summary: entry.title,
    description: entry.description, security: secured ? [{ bearerAuth: [] }] : [], parameters,
    ...(body ? { requestBody: { required: entry.id !== 'auth_logout', content: { 'application/json': { schema: body, example: entry.request } } } } : {}),
    responses, 'x-response-completeness': 'partial',
    'x-request-schema-source': entry.schema ? 'controller-zod' : 'reviewed-controller-or-service',
    'x-rate-limit': `Global default: 200 requests per 15 minutes per IP (deployment-adjustable). ${entry.limit ?? ''}`.trim(),
    'x-notes': entry.notes ?? 'Not paginated. Additional response fields may be returned.',
    'x-example-query': entry.queryExample ?? '',
  };
  (paths[url] ??= {})[method] = publicOp;
}
for (const [url, methods] of Object.entries(giftCardReference.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    if (paths[url]?.[method]) throw new Error(`Public operation collision at ${method.toUpperCase()} ${url}`);
    (paths[url] ??= {})[method] = op;
  }
}
const document = {
  openapi: '3.1.0',
  info: { title: 'WMPC API Documentation', version: '1.0.0', description: 'Reviewed marketplace REST v1 reference. Deliberately limited to supported operations listed here; not the complete internal platform inventory. Where Zod validation exists, request schemas are generated from it; other parameters are source-reviewed. Response data schemas are partial source-reviewed projections, not exhaustive validation contracts.' },
  servers: [{ url: '/', description: 'Same-origin API host. For an authorized integration, use the deployment origin assigned to you; paths below include /api/v1.' }],
  tags: [...groups.map((name) => ({ name, description: `${name} operations included in this reviewed reference.` })), ...giftCardReference.tags],
  paths,
  components: { securitySchemes: {
    bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Access token from sign-in or refresh. API keys and OAuth application records are not interchangeable with this JWT on these endpoints.' },
    ...giftCardReference.components.securitySchemes,
  } },
};
// No network or file resolution: the published artifact is self-contained.
await SwaggerParser.validate(structuredClone(document), { resolve: { external: false } });
const json = JSON.stringify(document, null, 2) + '\n';
if (check) {
  if (!fs.existsSync(outputFile) || fs.readFileSync(outputFile, 'utf8').replace(/\r\n?/g, '\n') !== json) throw new Error('Public API reference is stale. Run api-reference:generate after reviewing sources.');
  console.log(`PASS: public API reference — ${PUBLIC_OPERATIONS.length + giftCardOperationIds.size} reviewed operations; OpenAPI and examples valid; sources unchanged.`);
} else {
  fs.writeFileSync(outputFile, json);
  console.log(`Wrote public API reference: ${PUBLIC_OPERATIONS.length + giftCardOperationIds.size} operations, ${groups.length + giftCardReference.tags.length} groups. No privileged inventory published.`);
}
