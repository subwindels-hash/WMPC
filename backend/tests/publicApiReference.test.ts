import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '..');
const artifact = path.join(root, '../frontend/src/lib/public-api-reference.json');
const spec = JSON.parse(fs.readFileSync(artifact, 'utf8'));
const operations = Object.entries(spec.paths).flatMap(([url, methods]) => Object.entries(methods as Record<string, any>).map(([method, operation]) => ({ url, method, ...operation })));
const operation = (id: string) => operations.find((entry) => entry.operationId === id)!;

describe('reviewed public API reference', () => {
  it('validates OpenAPI, synthetic examples, source fingerprints and generated drift', () => {
    expect(() => execFileSync('node', ['scripts/generate-public-api-reference.mjs', '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
  });

  it('has exactly the explicitly reviewed operation IDs, not the internal inventory', () => {
    expect(operations.map((entry) => entry.operationId).sort()).toEqual([
      'auth_login', 'auth_loginWithTwoFactor', 'auth_refreshToken', 'auth_logout',
      'user_getProfile', 'user_updateProfile', 'product_listProducts', 'product_listCategories', 'product_getProduct',
      'search_search', 'order_listOrders', 'order_getOrder', 'wallet_getMyWallet', 'wallet_getTransactions',
      'payment_listConfiguredGateways', 'shipment_getByOrder', 'creator_myLibrary', 'appointment_upcoming', 'event_myTickets',
      'giftCards_issue', 'giftCards_get', 'giftCards_balance', 'giftCards_redeem', 'giftCards_validate',
      'giftCards_transactions', 'giftCards_cancel', 'giftCards_reverse', 'giftCards_sandboxTestCards', 'developers_me',
    ].sort());
    expect(spec.tags).toHaveLength(13);
    const text = JSON.stringify(spec);
    for (const pattern of [/key_hash/, /secret_hash/, /SESSION_TRACKER/, /src\/controllers/, /x-required-roles/, /\/admin\//, /\/documentation\//, /\/secrets\//]) expect(text).not.toMatch(pattern);
    expect(spec.servers).toEqual([{ url: '/', description: expect.any(String) }]);
    expect(spec.components.securitySchemes).not.toHaveProperty('apiKey');
  });

  it('preserves documented public, bearer and developer-key authentication and success statuses', () => {
    for (const id of ['auth_login', 'auth_loginWithTwoFactor', 'auth_refreshToken', 'product_listProducts', 'product_listCategories', 'product_getProduct', 'search_search', 'payment_listConfiguredGateways']) expect(operation(id).security).toEqual([]);
    for (const id of ['auth_logout', 'user_getProfile', 'order_listOrders', 'wallet_getMyWallet', 'event_myTickets']) expect(operation(id).security).toEqual([{ bearerAuth: [] }]);

    const developerOperations = new Set(['giftCards_issue', 'giftCards_get', 'giftCards_balance', 'giftCards_redeem', 'giftCards_validate', 'giftCards_transactions', 'giftCards_cancel', 'giftCards_reverse', 'giftCards_sandboxTestCards', 'developers_me']);
    for (const op of operations) {
      expect(op['x-response-completeness']).toBe('partial');
      if (developerOperations.has(op.operationId)) {
        expect(op.security).toEqual([{ developerApiKey: [] }]);
        expect(op.responses[['giftCards_issue', 'giftCards_sandboxTestCards'].includes(op.operationId) ? '201' : '200']).toBeDefined();
      } else {
        expect(op.responses['200']).toBeDefined();
        expect(op.responses['201']).toBeUndefined();
        expect(op.responses['403'].content['application/json'].example).toMatchObject({ success: false, error: { code: 'TENANT_INACTIVE' } });
      }
    }
    expect(operation('giftCards_issue').responses['200']).toBeUndefined();
  });

  it('derives request constraints and accurately distinguishes pagination implementations', () => {
    const param = (id: string, name: string) => operation(id).parameters.find((entry: any) => entry.name === name);
    expect(param('product_listProducts', 'limit').schema.maximum).toBe(100);
    expect(param('search_search', 'q').schema.maxLength).toBe(200);
    expect(param('order_listOrders', 'limit').schema.default).toBe(20);
    expect(param('wallet_getTransactions', 'limit').schema.maximum).toBeUndefined();
    expect(param('event_myTickets', 'limit').schema.default).toBe(20);
    expect(operation('event_myTickets').responses['200'].content['application/json'].schema.required).toContain('meta');
    expect(operation('auth_login').requestBody.content['application/json'].schema.required).toEqual(expect.arrayContaining(['email', 'password']));
    expect(operation('user_updateProfile').requestBody.content['application/json'].schema.properties).not.toHaveProperty('role');
    expect(operation('product_getProduct').responses['200'].content['application/json'].schema.properties.data.properties.price.type).toBe('string');
  });

  it('pins the actual reviewed source bytes, including ownership, serializers and tenant middleware', () => {
    const pins = JSON.parse(fs.readFileSync(path.join(root, 'docs/api-reference-review.json'), 'utf8'));
    expect(Object.keys(pins)).toEqual(expect.arrayContaining(['src/services/order.service.ts', 'src/middleware/auth.middleware.ts', 'src/middleware/tenant.middleware.ts', 'prisma/schema.prisma']));
    for (const [file, digest] of Object.entries(pins)) {
      const source = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
      expect(createHash('sha256').update(source).digest('hex')).toBe(digest);
    }
  });

  it('fails closed on source changes, without touching the real checkout', ({ skip }) => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-api-reference-'));
    const backend = path.join(temp, 'backend');
    const copy = (relative: string) => { const dest = path.join(backend, relative); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(path.join(root, relative), dest); };
    try {
      const pins = JSON.parse(fs.readFileSync(path.join(root, 'docs/api-reference-review.json'), 'utf8'));
      for (const file of Object.keys(pins)) copy(file);
      fs.cpSync(path.join(root, 'src/routes'), path.join(backend, 'src/routes'), { recursive: true });
      for (const file of ['scripts/generate-openapi.mjs', 'scripts/generate-public-api-reference.mjs', 'scripts/api-reference-contracts.mjs', 'docs/windels-platform.openapi.yaml', 'docs/api-reference-review.json']) copy(file);
      try {
        fs.symlinkSync(path.join(root, 'node_modules'), path.join(backend, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'EPERM' || code === 'EACCES' || code === 'ENOTSUP') skip('This environment does not permit temporary dependency junctions/symlinks.');
        throw error;
      }
      fs.appendFileSync(path.join(backend, 'src/services/order.service.ts'), '\n// simulated backend contract change\n');
      const result = spawnSync('node', ['scripts/generate-public-api-reference.mjs', '--check'], { cwd: backend, encoding: 'utf8' });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Reviewed API sources changed');
      expect(fs.existsSync(path.join(temp, 'frontend/src/lib/public-api-reference.json'))).toBe(false);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  });
});
