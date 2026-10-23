import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * RBAC permission coverage.
 *
 * `requirePermission(resource, action)` matches an exact `(resource, action)`
 * row on the caller's role and grants only SUPER_ADMIN a bypass. So a
 * permission that no role is seeded with is not "locked down" — it is a hard
 * 403 for every real user, on a route that exists and works.
 *
 * Eleven such permissions were live. Verified on real PostgreSQL 17.10 with
 * the actual seed applied: a VENDOR could not create an event, publish one,
 * sell tickets, check attendees in, list their own events, reply to a review
 * on their own product, or open an affiliate program; and NO role could see
 * the platform-feature console that FEATURE_CONTROL_SYSTEM.md documents for
 * ADMIN. All six probes returned "(NOBODY)" before the fix.
 *
 * This test keeps the two sides in step by parsing them, so adding a
 * `requirePermission(...)` without a matching grant fails CI instead of
 * shipping a 403.
 */

const ROUTES = path.resolve('src/routes');
const SEED = path.resolve('prisma/seed.ts');

/**
 * Permissions intentionally reserved for SUPER_ADMIN (who bypasses the check
 * entirely). Anything here is a deliberate product decision, not an oversight
 * — every entry needs a reason.
 */
const SUPER_ADMIN_ONLY: Record<string, string> = {
  'platform_features:override':
    'restore / scheduler run / registry sync. productionOverrideRequired also ' +
    'demands this permission for ANY production mutation, so withholding it ' +
    'keeps production feature changes SUPER_ADMIN-only (FEATURE_CONTROL_SYSTEM.md §6).',
};

function requiredPermissions(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const file of fs.readdirSync(ROUTES).filter((f) => f.endsWith('.ts'))) {
    const src = fs.readFileSync(path.join(ROUTES, file), 'utf8');
    for (const m of src.matchAll(/requirePermission\(\s*'([a-z_]+)'\s*,\s*'([a-z_]+)'/g)) {
      const key = `${m[1]}:${m[2]}`;
      if (!out.has(key)) out.set(key, new Set());
      out.get(key)!.add(file);
    }
  }
  return out;
}

function seededPermissions(): Map<string, string[]> {
  const seed = fs.readFileSync(SEED, 'utf8');
  const byRole = new Map<string, string[]>();
  for (const block of seed.matchAll(/const (\w+)Permissions[^=]*=\s*\[(.*?)\n {2}\];/gs)) {
    const role = block[1];
    for (const p of block[2].matchAll(/resource:\s*'([a-z_]+)'\s*,\s*action:\s*'([a-z_]+)'/g)) {
      const key = `${p[1]}:${p[2]}`;
      byRole.set(key, [...(byRole.get(key) ?? []), role]);
    }
  }
  return byRole;
}

describe('every permission a route requires is granted to some role', () => {
  const required = requiredPermissions();
  const seeded = seededPermissions();

  it('parses both sides (guards the guard)', () => {
    expect(required.size).toBeGreaterThan(10);
    expect(seeded.size).toBeGreaterThan(30);
  });

  it('leaves no route permission ungranted to every non-SUPER_ADMIN role', () => {
    const orphans = [...required.entries()]
      .filter(([perm]) => !seeded.has(perm) && !(perm in SUPER_ADMIN_ONLY))
      .map(([perm, files]) => `${perm}  (required by ${[...files].sort().join(', ')})`);
    expect(orphans).toEqual([]);
  });

  it('documents a reason for each SUPER_ADMIN-only reservation', () => {
    for (const [perm, reason] of Object.entries(SUPER_ADMIN_ONLY)) {
      expect(reason.length).toBeGreaterThan(30);
      // A reserved permission must actually be required by a route, otherwise
      // the exception list is drifting from reality.
      expect(required.has(perm), `${perm} is reserved but no route requires it`).toBe(true);
      // ...and must genuinely not be seeded, or the reservation is a fiction.
      expect(seeded.has(perm), `${perm} is reserved but IS seeded`).toBe(false);
    }
  });

  it('gives VENDOR the self-scoped permissions its own routes demand', () => {
    // These were the concrete regressions: vendor-owned workflows that the
    // controller/service already scope by caller, but RBAC refused outright.
    for (const perm of [
      'events:create',
      'events:update',
      'events:read',
      'reviews:update',
      'affiliate:manage',
    ]) {
      expect(seeded.get(perm) ?? [], perm).toContain('vendor');
    }
  });

  it('gives ADMIN the platform-feature console permissions, but not override', () => {
    for (const perm of ['platform_features:view', 'platform_features:audit']) {
      expect(seeded.get(perm) ?? [], perm).toContain('admin');
    }
    expect(seeded.has('platform_features:override')).toBe(false);
  });
});

/**
 * Seed bootstrap integrity.
 *
 * `npm run db:seed` is step 2 of the README Quick Start, and it was broken in
 * three independent ways on a fresh database (each one found only by actually
 * running it against real PostgreSQL 17.10):
 *
 *   1. `new PrismaClient()` with no driver adapter — Prisma 6's
 *      engineType="client" cannot open a socket without one, so the seed died
 *      instantly with "Missing configured driver adapter".
 *   2. `await import('bcryptjs')` then `bcrypt.hash(...)` — bcryptjs is
 *      CommonJS, so the callables sit on `.default` and this threw
 *      "bcrypt.hash is not a function".
 *   3. `phoneCode:` against a schema field named `phone_code`, hidden from
 *      the typechecker by a `data: c as never` cast.
 */
describe('seed script bootstraps correctly', () => {
  const seed = fs.readFileSync(SEED, 'utf8');

  it('constructs PrismaClient with the driver adapter', () => {
    expect(seed).toContain('prismaClientOptions()');
    // Anchor on an EMPTY argument list — `\\s*` alone also matches the
    // fixed `new PrismaClient(prismaClientOptions())`.
    expect(seed).not.toMatch(/new PrismaClient\(\s*\)\s*;/);
  });

  it('creates no accounts, so it carries no password hashing at all', () => {
    // It used to unwrap the CommonJS bcryptjs default export to hash a default
    // Super Admin password. Demo/default accounts were removed on 2026-10-23;
    // the first Super Admin is created through the one-time bootstrap flow.
    expect(seed).not.toMatch(/bcrypt|password_hash/);
  });

  it('uses schema field names, with no `as never` hiding them', () => {
    expect(seed).not.toContain('phoneCode');
    // The cast is what let the wrong field name past the typechecker.
    expect(seed).not.toContain('data: c as never');
  });
});
