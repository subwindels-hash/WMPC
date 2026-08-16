import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Identity-resolution read posture.
 *
 * Services routinely check "is this caller a VENDOR / an ADMIN / a DELIVERY
 * driver?" with `prisma.user.findFirst({ where: { role: { name: ... } } })`.
 * Under a tenant-scoped context there is no `app.tenant_id` GUC for a
 * header-less request, so RLS hides the caller's OWN user row and the lookup
 * returns null — the service then rejects a perfectly valid user as
 * unauthorised.
 *
 * Verified end-to-end against real PostgreSQL 17.10 with a seeded,
 * tenant-attributed VENDOR: `POST /products` returned
 * `403 NOT_VENDOR "Only vendors can create products"` and `POST /events`
 * returned `403 NOT_VENDOR`. Twelve call sites across eight services shared
 * the defect.
 *
 * Two rules, both load-bearing:
 *
 *  1. Identity lookups must run under `authIdentityContext()` (module 12
 *     doctrine — a SUPER_ADMIN GUC, so the row is visible regardless of
 *     tenant).
 *  2. They must use `withFreshTenantContext`, NOT `withTenantContext`.
 *     `withTenantContext` reuses an enclosing transaction and silently
 *     discards the context it was handed, so nesting it inside a
 *     tenant-scoped writer is a no-op — which is exactly the trap the first
 *     attempt at this fix fell into.
 */

const SERVICES = path.resolve('src/services');

/** Identity lookups: user.findFirst/findUnique whose where-clause filters on role. */
const IDENTITY_LOOKUP = /prisma\.user\.(?:findFirst|findUnique)\(\{\s*\n?\s*where:\s*\{[^}]*role:\s*\{\s*name:/g;

function serviceFiles(): string[] {
  return fs.readdirSync(SERVICES).filter((f) => f.endsWith('.ts'));
}

describe('identity lookups are not hidden by tenant RLS', () => {
  it('finds service files to check (guards the guard)', () => {
    expect(serviceFiles().length).toBeGreaterThan(100);
  });

  it('never resolves a caller identity under a tenant-scoped context', () => {
    const offenders: string[] = [];
    for (const file of serviceFiles()) {
      const src = fs.readFileSync(path.join(SERVICES, file), 'utf8');
      for (const match of src.matchAll(IDENTITY_LOOKUP)) {
        const before = src.slice(0, match.index);
        const contexts = [...before.matchAll(/with(?:Fresh)?TenantContext\((\w+)\(/g)];
        const enclosing = contexts.length ? contexts[contexts.length - 1][1] : '(none)';
        if (enclosing !== 'authIdentityContext') {
          offenders.push(`${file}:${before.split('\n').length} under ${enclosing}()`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('uses withFreshTenantContext so the identity context is not discarded', () => {
    // withTenantContext short-circuits to the enclosing transaction, ignoring
    // the context argument entirely. Nested identity reads MUST bypass that.
    const offenders: string[] = [];
    for (const file of serviceFiles()) {
      const src = fs.readFileSync(path.join(SERVICES, file), 'utf8');
      for (const m of src.matchAll(/withTenantContext\(authIdentityContext\(\), async \(idtx\)/g)) {
        offenders.push(`${file}:${src.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the platform-global product-category read outside the tenant GUC', () => {
    // product_categories rows are tenant_id NULL. Reading them under the
    // caller's tenant GUC hid every row and rejected valid categories with
    // 400 "Category does not exist".
    const src = fs.readFileSync(path.join(SERVICES, 'product.service.ts'), 'utf8');
    expect(src).toMatch(/withFreshTenantContext\(catalogPlatformContext\(\)/);
  });
});

/**
 * Auth session writes must be tenant-stamped.
 *
 * `authUserWriteContext` sets the GUC, but `withTenantId()` is what actually
 * puts `tenant_id` on the row — and the RLS WITH CHECK compares the COLUMN to
 * the GUC. Four writes in auth.service set the context but never stamped the
 * payload, so on a correctly seeded database login itself failed with
 * `new row violates row-level security policy for table "refresh_tokens"`,
 * then `"login_activity"`.
 */
describe('auth session writes are tenant-stamped', () => {
  const src = fs.readFileSync(path.join(SERVICES, 'auth.service.ts'), 'utf8');

  it('stamps every create in auth.service with withTenantId', () => {
    const unstamped: string[] = [];
    for (const m of src.matchAll(/prisma\.(\w+)\.create\(\{\s*\n\s*data:\s*(\w*)/g)) {
      if (m[2] !== 'withTenantId') {
        unstamped.push(`${m[1]} at line ${src.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(unstamped).toEqual([]);
  });

  it('covers the specific tables that broke login', () => {
    for (const model of ['refreshToken', 'passwordResetToken', 'loginActivity']) {
      const re = new RegExp(`prisma\\.${model}\\.create\\(\\{\\s*\\n\\s*data: withTenantId\\(`);
      expect(src, model).toMatch(re);
    }
  });
});

/**
 * The seed must produce a tenant, and attach users to it.
 *
 * 685 tables carry a `tenant_isolation` policy whose WITH CHECK is
 * `tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '')`.
 * With no tenant row and NULL user tenants, that check evaluates to NULL —
 * not TRUE — so authenticated writes were rejected across the whole schema.
 */
describe('seed establishes tenancy', () => {
  const seed = fs.readFileSync(path.resolve('prisma/seed.ts'), 'utf8');

  it('creates a default tenant', () => {
    expect(seed).toMatch(/prisma\.tenant\.upsert\(/);
  });

  it('attaches seeded users to that tenant', () => {
    expect(seed).toMatch(/tenant_id:\s*defaultTenant\.id/);
    // Both the super admin and the demo-user loop.
    expect((seed.match(/tenant_id:\s*defaultTenant\.id/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
