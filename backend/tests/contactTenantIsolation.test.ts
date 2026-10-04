import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// ============================================================
// §42 — the admin contact queue must not leak across tenants.
//
// GET /contact/admin and PUT /contact/admin/:id/status allow ADMIN as well
// as SUPER_ADMIN. The queue originally ran in a platform-wide context
// (tenantId: null, platformRole SUPER_ADMIN), which bypasses RLS, so a
// tenant ADMIN could read — and re-status — every other tenant's contact
// messages, including the reporter's name, email, phone and order number.
//
// These are source-level guards: the behaviour depends on a live database
// with RLS, which this suite does not have, so the test pins the structural
// properties that make the leak impossible rather than asserting on rows.
// ============================================================

const SERVICE = fs.readFileSync(
  path.join(__dirname, '../src/services/contact.service.ts'),
  'utf8'
);
const CONTROLLER = fs.readFileSync(
  path.join(__dirname, '../src/controllers/contact.controller.ts'),
  'utf8'
);

function body(source: string, name: string): string {
  const start = source.indexOf(`export async function ${name}`);
  expect(start, `${name} not found`).toBeGreaterThan(-1);
  const next = source.indexOf('\nexport ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

describe('contact admin queue — tenant isolation', () => {
  it('listContactMessages requires an actor', () => {
    const fn = body(SERVICE, 'listContactMessages');
    expect(fn).toContain('actor');
    expect(fn).toContain('UNAUTHORIZED');
  });

  it('listContactMessages constrains the query by tenant unless platform-wide', () => {
    const fn = body(SERVICE, 'listContactMessages');
    expect(fn).toContain('contactTenantScope');
    expect(fn).toContain('scope.platformWide ? {} : { tenant_id: scope.tenantId }');
  });

  it('only a platform SUPER_ADMIN is granted platform-wide scope', () => {
    expect(SERVICE).toContain("if (actor.roleName === 'SUPER_ADMIN') return { platformWide: true, tenantId: null };");
  });

  it('updateContactStatus refuses a message belonging to another tenant', () => {
    const fn = body(SERVICE, 'updateContactStatus');
    expect(fn).toContain('contactTenantScope');
    expect(fn).toContain('existing.tenant_id !== scope.tenantId');
  });

  it('a cross-tenant update is a 404, not a 403, so ids cannot be probed', () => {
    const fn = body(SERVICE, 'updateContactStatus');
    const guard = fn.slice(fn.indexOf('existing.tenant_id !== scope.tenantId'));
    expect(guard).toContain('CONTACT_NOT_FOUND');
    expect(guard).not.toContain('FORBIDDEN');
  });

  it('both controllers pass the authenticated actor through', () => {
    for (const handler of ['adminList', 'adminUpdateStatus']) {
      const fn = body(CONTROLLER, handler);
      expect(fn, handler).toContain('req.user.userId');
      expect(fn, handler).toContain('req.user.roleName');
    }
  });

  it('a customer still only ever sees their own messages', () => {
    const fn = body(SERVICE, 'listOwnContactMessages');
    expect(fn).toContain('user_id: userId');
  });
});
