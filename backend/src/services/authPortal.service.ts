import { createError } from '../middleware/errorHandler.js';

/**
 * Strict role-based login portals.
 *
 * WMPC has distinct sign-in portals per role (`/vendor/login`,
 * `/admin/login`, …). Authentication used to be portal-blind: any valid
 * password produced a full session on any portal and the frontend then
 * silently redirected the user to *their own* dashboard — so the Vendor
 * Login page was, in effect, also a working Customer/Admin login.
 *
 * This module is the single source of truth for the portal ↔ role matrix.
 * It is enforced server-side in `auth.service.login` (and
 * `loginWithTwoFactor`) AFTER the password has been verified and the
 * account status checked, and BEFORE any token or 2FA challenge is issued:
 * a wrong-portal login never produces a session, a challenge, or a role
 * change. Callers must never trust a role supplied by the client — the
 * portal only names the doorway; the role compared against it is always
 * re-read from the user row in the database.
 */
export const AUTH_PORTALS = ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'DELIVERY'] as const;
export type AuthPortal = (typeof AUTH_PORTALS)[number];
export type PortalRoleName = AuthPortal;

const STAFF_PORTALS: AuthPortal[] = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN'];

export const PORTAL_LABELS: Record<AuthPortal, string> = {
  CUSTOMER: 'Customer',
  VENDOR: 'Vendor',
  ADMIN: 'Admin',
  SUPER_ADMIN: 'Super Admin',
  CONTROL_ADMIN: 'Control Admin',
  LOGISTICS_COUNTRY_ADMIN: 'Logistics Country Admin',
  DELIVERY: 'Delivery',
};

/** Canonical frontend sign-in path for each portal. */
export const PORTAL_LOGIN_PATHS: Record<AuthPortal, string> = {
  CUSTOMER: '/login',
  VENDOR: '/vendor/login',
  ADMIN: '/admin/login',
  SUPER_ADMIN: '/super-admin/login',
  CONTROL_ADMIN: '/control-admin/login',
  LOGISTICS_COUNTRY_ADMIN: '/admin/global-logistics/login',
  DELIVERY: '/delivery/login',
};

/** Role → the only portal that role may sign in through. */
export const ROLE_PORTAL: Record<string, AuthPortal> = {
  CUSTOMER: 'CUSTOMER',
  VENDOR: 'VENDOR',
  ADMIN: 'ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
  CONTROL_ADMIN: 'CONTROL_ADMIN',
  LOGISTICS_COUNTRY_ADMIN: 'LOGISTICS_COUNTRY_ADMIN',
  DELIVERY: 'DELIVERY',
};

export function isAuthPortal(value: unknown): value is AuthPortal {
  return typeof value === 'string' && (AUTH_PORTALS as readonly string[]).includes(value);
}

/** Strict matrix: exactly one role per portal, no cross-portal sessions. */
export function isRoleAllowedOnPortal(roleName: string, portal: AuthPortal): boolean {
  return ROLE_PORTAL[roleName] === portal;
}

export interface PortalMismatch {
  statusCode: 403;
  code: 'PORTAL_ROLE_MISMATCH';
  message: string;
  correctPortal: AuthPortal | null;
  loginPath: string | null;
}

export function portalMismatch(roleName: string, portal: AuthPortal): PortalMismatch {
  const correctPortal = ROLE_PORTAL[roleName] ?? null;
  const correctLoginPath = correctPortal ? PORTAL_LOGIN_PATHS[correctPortal] : null;
  const actualLabel = PORTAL_LABELS[correctPortal ?? 'CUSTOMER'] ?? roleName;
  let message: string;
  if (STAFF_PORTALS.includes(portal) && correctPortal && !STAFF_PORTALS.includes(correctPortal)) {
    // A shopper/vendor knocking on a staff door gets no hint about staff structure.
    message = `This account is not authorized to access the ${PORTAL_LABELS[portal]} Portal.`;
  } else if (portal === 'VENDOR' && roleName === 'CUSTOMER') {
    message = 'This account is not registered as a vendor. Please use Customer Login to access your customer account.';
  } else if (correctPortal) {
    message = roleName === 'VENDOR' && portal === 'CUSTOMER'
      ? 'This account is registered as a vendor. Please use Vendor Login to access your vendor dashboard.'
      : `This account is ${/^[aeiou]/i.test(actualLabel) ? 'an' : 'a'} ${actualLabel} account. Please use ${actualLabel} Login to access your ${correctPortal === 'CUSTOMER' ? 'customer account' : `${actualLabel.toLowerCase()} dashboard`}.`;
  } else {
    message = 'This account is not authorized to access this portal.';
  }
  return { statusCode: 403, code: 'PORTAL_ROLE_MISMATCH', message, correctPortal, loginPath: correctLoginPath };
}

/**
 * Throw PORTAL_ROLE_MISMATCH when the database role is not the portal's role.
 * Called only after credentials + account status have been verified, so the
 * message may safely name the caller's OWN correct portal; unauthenticated
 * probing still sees only the generic INVALID_CREDENTIALS response.
 */
export function assertPortalAccess(roleName: string, portal?: AuthPortal | null): void {
  if (!portal) return; // Shared/API sign-in entry point: the DB role alone governs access (RBAC still applies per route).
  if (isRoleAllowedOnPortal(roleName, portal)) return;
  const mismatch = portalMismatch(roleName, portal);
  throw createError(mismatch.statusCode, mismatch.code, mismatch.message, {
    correctPortal: mismatch.correctPortal,
    loginPath: mismatch.loginPath,
  });
}
