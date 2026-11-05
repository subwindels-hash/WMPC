import { describe, expect, it } from 'vitest';
import { assertPortalAccess, isRoleAllowedOnPortal, portalMismatch, AUTH_PORTALS, PORTAL_LOGIN_PATHS } from '../src/services/authPortal.service.js';
import { loginSchema } from '../src/controllers/auth.controller.js';

/**
 * Strict role-based login portals — the pure matrix and message contract.
 * The live service-level matrix (real passwords, real sessions, revoked
 * tokens, role changes) is in authPortalDb.test.ts.
 */
const ROLES = ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'DELIVERY'] as const;

describe('role × portal matrix (allow only the diagonal)', () => {
  for (const role of ROLES) {
    for (const portal of AUTH_PORTALS) {
      const expected = role === portal;
      it(`${role} on ${portal} portal → ${expected ? 'ALLOW' : 'DENY'}`, () => {
        expect(isRoleAllowedOnPortal(role, portal)).toBe(expected);
        if (expected) expect(() => assertPortalAccess(role, portal)).not.toThrow();
        else expect(() => assertPortalAccess(role, portal)).toThrowError(expect.objectContaining({ code: 'PORTAL_ROLE_MISMATCH', statusCode: 403 }));
      });
    }
  }

  it('a shared/API sign-in without a portal is governed by the DB role alone', () => {
    for (const role of ROLES) expect(() => assertPortalAccess(role, undefined)).not.toThrow();
    for (const role of ROLES) expect(() => assertPortalAccess(role, null)).not.toThrow();
  });
});

describe('wrong-portal messages (§7 — safe, directional, own-role only)', () => {
  it('customer on the vendor portal is told to use Customer Login', () => {
    const mismatch = portalMismatch('CUSTOMER', 'VENDOR');
    expect(mismatch.message).toBe('This account is not registered as a vendor. Please use Customer Login to access your customer account.');
    expect(mismatch.loginPath).toBe(PORTAL_LOGIN_PATHS.CUSTOMER);
  });
  it('vendor on the customer portal is told to use Vendor Login', () => {
    const mismatch = portalMismatch('VENDOR', 'CUSTOMER');
    expect(mismatch.message).toBe('This account is registered as a vendor. Please use Vendor Login to access your vendor dashboard.');
    expect(mismatch.loginPath).toBe('/vendor/login');
  });
  it('customers and vendors on staff portals get a non-revealing authorization message', () => {
    for (const role of ['CUSTOMER', 'VENDOR']) {
      expect(portalMismatch(role, 'ADMIN').message).toBe('This account is not authorized to access the Admin Portal.');
      expect(portalMismatch(role, 'SUPER_ADMIN').message).toBe('This account is not authorized to access the Super Admin Portal.');
    }
  });
  it('staff on the wrong staff portal are directed to their own portal, never elevated', () => {
    const mismatch = portalMismatch('ADMIN', 'SUPER_ADMIN');
    expect(mismatch.correctPortal).toBe('ADMIN');
    expect(mismatch.loginPath).toBe('/admin/login');
    expect(mismatch.message).toContain('Admin Login');
    expect(portalMismatch('SUPER_ADMIN', 'ADMIN').loginPath).toBe('/super-admin/login');
  });
  it('mismatch never changes or claims a different role', () => {
    for (const role of ROLES) for (const portal of AUTH_PORTALS) {
      if (role !== portal) expect(portalMismatch(role, portal).correctPortal).toBe(role);
    }
  });
});

describe('login request contract', () => {
  it('accepts a validated portal and rejects invented portals', () => {
    expect(loginSchema.parse({ email: 'a@example.com', password: 'x', portal: 'VENDOR' }).portal).toBe('VENDOR');
    expect(loginSchema.safeParse({ email: 'a@example.com', password: 'x', portal: 'ROOT' }).success).toBe(false);
    // A client-supplied role claim is not part of the contract at all.
    expect(loginSchema.safeParse({ email: 'a@example.com', password: 'x', roleName: 'SUPER_ADMIN' }).success).toBe(true);
    expect((loginSchema.parse({ email: 'a@example.com', password: 'x', roleName: 'SUPER_ADMIN' }) as Record<string, unknown>).portal).toBeUndefined();
  });
});
