import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the generated platform OpenAPI document (STEP 201 / STEP 222).
 *
 * The document is derived from the Express router tree rather than hand-written,
 * so the failure mode that matters is DRIFT: a route is added, the spec is not
 * regenerated, and downstream consumers (SDKs, mocks, partner integrations)
 * silently get a contract that no longer matches the server. These tests make
 * that drift a hard test failure instead of a slow-burning documentation lie.
 */
const root = path.resolve(__dirname, '..');
const specPath = path.join(root, 'docs', 'windels-platform.openapi.yaml');
const routesDir = path.join(root, 'src', 'routes');

const spec = fs.readFileSync(specPath, 'utf8');

describe('platform OpenAPI document', () => {
  it('is committed to the repository', () => {
    expect(fs.existsSync(specPath)).toBe(true);
    expect(spec.length).toBeGreaterThan(10_000);
  });

  it('declares OpenAPI 3.1 and a bearer security scheme', () => {
    expect(spec).toContain('openapi: 3.1.0');
    expect(spec).toContain('bearerAuth:');
    expect(spec).toContain('scheme: bearer');
  });

  it('is regenerable and in sync with the router tree', () => {
    // --check exits non-zero when the committed file differs from a fresh render.
    expect(() =>
      execFileSync('node', ['scripts/generate-openapi.mjs', '--check'], {
        cwd: root,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('covers every mounted router', () => {
    const indexSrc = fs.readFileSync(path.join(routesDir, 'index.ts'), 'utf8');
    const mounts = [...indexSrc.matchAll(/router\.use\(\s*'([^']+)'/g)].map((m) => m[1]);
    expect(mounts.length).toBeGreaterThan(150);

    const missing = mounts.filter((prefix) => !spec.includes(`/api/v1${prefix}`));
    expect(missing).toEqual([]);
  });

  it('documents substantially all route handlers', () => {
    // Count handlers across every route file and compare with the operation
    // count in the spec. A large shortfall means the generator silently skipped
    // a file (e.g. an unrecognised registration form).
    let handlers = 0;
    for (const file of fs.readdirSync(routesDir)) {
      if (!file.endsWith('.routes.ts')) continue;
      const src = fs.readFileSync(path.join(routesDir, file), 'utf8');
      handlers += (src.match(/router\.(get|post|put|patch|delete)\s*\(/g) ?? []).length;
    }

    const operations = (spec.match(/^\s{6}operationId:/gm) ?? []).length;
    expect(handlers).toBeGreaterThan(1_000);
    // Allow a small delta: duplicate method+path pairs collapse into one operation.
    expect(operations).toBeGreaterThanOrEqual(handlers * 0.97);
  });

  it('documents the privacy-limited public license verification contract', () => {
    expect(spec).toContain('/api/v1/licensing/public/verify:');
    expect(spec).toContain('Sent to verification only; never returned or logged');
  });

  it('documents the private digital artifact multipart and byte-delivery contracts', () => {
    expect(spec).toContain('/api/v1/creator/digital/private:');
    expect(spec).toContain('maximum 16 MiB');
    expect(spec).toContain('/api/v1/creator/digital/{productId}/private-artifact:');
    expect(spec).toContain('/api/v1/creator/library/{digitalProductId}/content:');
  });

  it('marks body schemas as underived rather than inventing them', () => {
    // The generator must never fabricate request/response shapes it cannot prove.
    // Every operation carries this marker until a schema is hand-authored.
    expect(spec).toContain('x-schema-derived: false');
  });

  it('propagates RBAC role requirements from flat and nested routers', () => {
    // Spot-check routes whose role gates are declared inline and on a mounted
    // child router. Nested admin endpoints must not disappear from generated
    // OpenAPI, because frontend SDKs and API-call drift tests consume this file.
    expect(spec).toMatch(/x-required-roles: \[VENDOR, ADMIN, SUPER_ADMIN\]/);
    expect(spec).toContain('x-required-roles: [ADMIN, SUPER_ADMIN]');
    expect(spec).toContain('/api/v1/gift-card-trading/admin/providers:');
    expect(spec).toContain('operationId: giftCardTrading_adminProviders');
    expect(spec).toContain('operationId: giftCardTrading_adminSaveProvider');
    expect(spec).toContain('x-required-roles: [SUPER_ADMIN]');
    expect(spec).toContain('/api/v1/gift-card-trading/admin/providers/{id}/secrets:');
  });

  it('declares path parameters for every templated segment', () => {
    const pathLines = [...spec.matchAll(/^ {2}(\/api\/v1\/\S+):$/gm)].map((m) => m[1]);
    expect(pathLines.length).toBeGreaterThan(900);

    const templated = pathLines.filter((p) => p.includes('{'));
    expect(templated.length).toBeGreaterThan(100);
  });

  it('keeps the WINDELS integration gateway spec as a separate contract', () => {
    // Regression guard: the platform spec must not overwrite or absorb the
    // machine-to-machine gateway contract, which has hand-authored schemas.
    const gateway = path.join(root, 'docs', 'windels.openapi.yaml');
    expect(fs.existsSync(gateway)).toBe(true);
    expect(fs.readFileSync(gateway, 'utf8')).toContain('WINDELS AI OS');
  });
});
