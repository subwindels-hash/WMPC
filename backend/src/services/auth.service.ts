import { PrismaClient, Prisma } from '@prisma/client';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  AccessTokenPayload,
} from '../utils/token.js';
import { hashPassword, verifyPassword } from '../utils/hash.js';
import { createError } from '../middleware/errorHandler.js';
import { maskEmail, redactError } from '../utils/redact.js';
import { sendEmail } from '../utils/email.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { renderNamedTemplate } from './emailTemplate.service.js';
import { assertPortalAccess, type AuthPortal } from './authPortal.service.js';
import { env } from '../config/env.js';
import { authIdentityContext, authUserWriteContext } from './authContext.js';
import {
  allocateIdentityForNewUser,
  assertUsernameAvailable,
  ensureUserIdentity,
  validateUsername,
} from './identitySecurity/customerIdentity.service.js';
import { announcePinRotation, issueSecurityPin } from './identitySecurity/securityPin.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 12 (2026-08-12) — Auth identity read posture (phase-6-adjacent).
//
// Identity resolution is PLATFORM-LEVEL: a tenant-attributed user must be
// able to sign in / refresh / reset without (or regardless of) the
// X-Tenant-ID header — the header is an authorization hint, not a
// credential. Under a tenant GUC (or NULL GUC) the tenant_isolation policy
// hides cross-tenant rows, so the ambient-context wrappers (module 8,
// phase 4) broke header-less login for tenant users and let cross-tenant
// duplicate emails through registration. These helpers construct the
// context EXPLICITLY (the ambient request context always wins inside
// getServiceContext, so overrides cannot be used for public routes).
//
// authIdentityContext: SUPER_ADMIN GUC, tenant NULL. Used ONLY for reads
// keyed by the caller's own identity (email, token userId, token hash) —
// never for browsing arbitrary tenant data, and never for writes.
//
// authUserWriteContext: per-row tenant scope from the resolved user row
// (phase-5a doctrine: "per-row writes under { tenantId: <row.tenant_id> }").
// Session writes (refresh tokens, password-reset tokens, last_login) are
// attributed to the USER's own tenant so WITH CHECK passes post-FORCE
// (NULL-tenant writes are denied under a NULL GUC — verified in the
// two-tenant negative suite). Platform users (tenant_id NULL) get the
// SUPER_ADMIN bypass for their own session writes.
// ------------------------------------------------------------------
export { authIdentityContext, authUserWriteContext } from './authContext.js';

// ---- Registration ----

interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  countryCode?: string;
  roleName: 'CUSTOMER' | 'VENDOR' | 'DELIVERY';
  /** Optional at registration; a unique username is assigned when omitted. */
  username?: string;
  // Vendor-specific (required if roleName = VENDOR)
  vendorType?: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  businessName?: string;
  whatAreYouSelling?: string;
}

/**
 * Public sign-ups arrive without a tenant header. The row policy only accepts
 * writes that carry a tenant, so the account is created in the store's active
 * tenant (the lowest id, which is the marketplace tenant).
 */
export async function resolveRegistrationTenantId(): Promise<number> {
  const tenant = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.tenant.findFirst({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' }, select: { id: true } }),
  );
  if (!tenant) {
    throw createError(503, 'NO_ACTIVE_TENANT', 'No active marketplace tenant is available for sign-up');
  }
  return tenant.id;
}

export async function register(input: RegisterInput) {
  if (!env.EMAIL_FROM) {
    throw createError(503, 'EMAIL_VERIFICATION_UNAVAILABLE', 'Account registration is temporarily unavailable because verification email delivery is not configured');
  }
  // Module 12 — the email-uniqueness check is a PLATFORM-level identity
  // lookup: it must span tenants (under a tenant GUC it only sees
  // same-tenant rows, allowing cross-tenant duplicate emails — verified
  // live). Runs under the explicit identity context.
  const existing = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { email: input.email } }),
  );
  if (existing) {
    throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const registrationTenantId = await resolveRegistrationTenantId();
  const created = await withTenantContext({ ...getServiceContext('auth.service'), tenantId: registrationTenantId }, async (dbtx) => {
  const prisma = dbtx;

  const { email, password, firstName, lastName, phone, roleName } = input;

  // Get role
  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    throw createError(400, 'INVALID_ROLE', `Role ${roleName} does not exist`);
  }

  // Hash password
  const passwordHash = await hashPassword(password);

  // Session 40 — every eligible account receives a unique 6-digit Customer ID
  // and a username in the SAME transaction that creates it. The allocation
  // takes a row lock on the identity sequence, so two concurrent registrations
  // can never be handed the same number.
  const requestedUsername = input.username ? validateUsername(input.username) : null;
  const identity = await allocateIdentityForNewUser(prisma, { email, firstName, lastName });
  const username = requestedUsername ?? identity.username;
  if (requestedUsername) await assertUsernameAvailable(prisma, requestedUsername);

  // Create user + vendor profile in a transaction
  const user = await prisma.user.create({
    data: withTenantId({
      email,
      customer_id: identity.customerId,
      username,
      password_hash: passwordHash,
      first_name: firstName,
      last_name: lastName,
      phone: phone || null,
      country_code: input.countryCode ? input.countryCode.toUpperCase() : null,
      role_id: role.id,
      account_status: 'PENDING_VERIFICATION',
      vendor_profile: roleName === 'VENDOR'
        ? {
            create: withTenantId({
              vendor_type: input.vendorType || 'GENERAL',
              business_name: input.businessName || `${firstName}'s Store`,
              what_are_you_selling: input.whatAreYouSelling || '',
            }),
          }
        : undefined,
    }),
    include: {
      role: true,
      vendor_profile: true,
    },
  });

  // A newly registered vendor store is immediately part of what the website AI
  // can describe ("who sells X", "tell me about this store"). Without this hook
  // the store existed but was invisible until the reconciliation sweep.
  if (roleName === 'VENDOR' && user.vendor_profile?.id) {
    scheduleWebsiteContentSync({
      entityType: 'VENDOR_STORE',
      entityId: user.vendor_profile.id,
      action: 'UPSERT',
      tenantId: (user.vendor_profile as { tenant_id?: number | null }).tenant_id ?? null,
    });
  }

  // Every password registration starts unverified and is denied authenticated
  // access by auth.middleware until the single-use email token is redeemed.
  await prisma.user.update({
    where: { id: user.id },
    data: {
      account_status: 'ACTIVE', email_verified: false,
    },
  });
  await prisma.$executeRaw`UPDATE users SET email_verified_at=NULL, account_deletion_scheduled_at=${new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)} WHERE id=${user.id}`;

  // Issue after the account exists. Delivery failures are logged and the
  // authenticated resend endpoint remains available once the user signs in.
  await issueEmailVerification(user.id).catch((err) => {
    console.warn(`📧 Verification could not be issued for ${maskEmail(user.email)} (${redactError(err)})`);
  });

  // Session 40 — issue the first 24-hour Security PIN with the account. The
  // PIN is sealed + keyed-hashed; only the expiry leaves this function.
  const pin = await issueSecurityPin({
    userId: user.id,
    reason: 'INITIAL',
    tenantId: registrationTenantId,
    tx: prisma,
  });

  return {
    userId: user.id,
    email: user.email,
    roleName: role.name,
    customerId: identity.customerId,
    username,
    securityPinExpiresAt: pin.expiresAt.toISOString(),
  };
  });

  // Rotation/issuance notice on a secure channel — the PIN itself is never in
  // the notification, only the expiry.
  await announcePinRotation({
    userId: created.userId,
    tenantId: registrationTenantId,
    reason: 'INITIAL',
    expiresAt: new Date(created.securityPinExpiresAt),
  });
  return created;
}

// ---- Login ----

interface LoginInput {
  email: string;
  password: string;
  deviceInfo?: string;
  ipAddress?: string;
  /**
   * Set when the bot-protection provider is enabled but misconfigured and the
   * request was let through to the credential check (see
   * botProtection.service.ts). Only platform staff may then receive a session:
   * without the challenge, the anonymous risk the challenge exists to stop is
   * still present, but a broken provider must not lock the people who can fix
   * it out of the platform.
   */
  staffOnly?: boolean;
  /**
   * The distinct login portal the credentials were submitted through, when
   * one was used. Enforced against the DATABASE role before any session or
   * 2FA challenge is issued (see authPortal.service). Absent for shared/API
   * sign-in, where the DB role alone governs route authorization.
   */
  portal?: AuthPortal;
}

/** Roles that may sign in while bot protection is misconfigured. */
const BOT_PROTECTION_BYPASS_ROLES = ['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'];

/**
 * Discriminators on `password_reset_tokens.purpose`.
 *
 * Both single-use auth flows share one table (and one model) so the schema does
 * not grow per flow. Every read of the table MUST filter on `purpose` — a
 * reset token must never be redeemable as a verification token or vice versa.
 */
const TOKEN_PURPOSE = {
  PASSWORD_RESET: 'PASSWORD_RESET',
  EMAIL_VERIFICATION: 'EMAIL_VERIFICATION',
} as const;

/**
 * How many live tokens a token-resolution query may hash-compare.
 *
 * `resetPassword` is unauthenticated and `bcrypt.compare` costs ~100ms, so an
 * unbounded `findMany` let an anonymous caller make the server do one bcrypt
 * comparison per live token in the whole platform — a cheap CPU/memory DoS.
 * Resolution is now scoped to one purpose and capped; the cap is well above the
 * "one live token per account" invariant the writers maintain.
 */
const MAX_TOKEN_CANDIDATES = 32;

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    roleName: string;
    avatarUrl: string | null;
    accountStatus: string;
    /** Account country (ISO-2) chosen at sign-up — drives the visitor's flag. */
    countryCode: string | null;
    /** Session 40 — platform identifiers, present on every session. */
    customerId?: string | null;
    username?: string | null;
  };
}

export async function login(input: LoginInput): Promise<LoginResult> {
  const { email, password, deviceInfo, ipAddress } = input;

  // Module 12 — identity resolution is PLATFORM-level: a tenant-attributed
  // user must be able to sign in without (or regardless of) the X-Tenant-ID
  // header. Under the ambient (NULL-GUC) context the tenant_isolation
  // policy hides tenant rows — header-less login was broken for tenant
  // users (verified live). The identity context only ever reads the row
  // keyed by the caller's own email.
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { email },
      include: { role: true, vendor_profile: { select: { id: true } } },
    }),
  );

  if (!user) {
    // Log failed attempt (without revealing user doesn't exist)
    await logLoginActivity(null, 'failed_login', ipAddress, deviceInfo, false);
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  // Verify password
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    await logLoginActivity(user.id, 'failed_login', ipAddress, deviceInfo, false, user.tenant_id);
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  // Check account status
  if (user.account_status !== 'ACTIVE') {
    throw createError(403, 'ACCOUNT_INACTIVE', `Account is ${user.account_status.toLowerCase()}`);
  }

  // Strict portal separation: the portal the user signed in through must
  // match the role on the database row. Checked after credentials + account
  // status (so probing still only ever sees INVALID_CREDENTIALS) and before
  // the 2FA challenge or any token issuance — a wrong-portal login yields
  // no session and never mutates the account's role.
  try {
    assertPortalAccess(user.role.name, input.portal);
  } catch (error) {
    await logLoginActivity(user.id, 'portal_role_mismatch', ipAddress, deviceInfo, false, user.tenant_id);
    throw error;
  }
  // Vendor portal additionally requires the actual vendor account record
  // onboarding creates; a bare VENDOR role without a profile is not a
  // functioning vendor account.
  if (input.portal === 'VENDOR' && !user.vendor_profile) {
    await logLoginActivity(user.id, 'portal_role_mismatch', ipAddress, deviceInfo, false, user.tenant_id);
    throw createError(403, 'VENDOR_PROFILE_REQUIRED', 'This account does not have a vendor store profile. Please complete vendor registration or use Customer Login if this is a customer account.');
  }

  // Bot protection is switched on for sign-in but its configuration is broken.
  // The password was correct, so this is not a credential probe; refuse to
  // issue a session (or a 2FA challenge) to a non-staff account, while keeping
  // the break-glass path open for the roles that can repair the configuration.
  // Checked BEFORE the 2FA branch so /auth/2fa/verify cannot be used to finish
  // a login that was refused here.
  if (input.staffOnly && !BOT_PROTECTION_BYPASS_ROLES.includes(user.role.name)) {
    await logLoginActivity(user.id, 'bot_protection_unavailable', ipAddress, deviceInfo, false, user.tenant_id);
    throw createError(
      503,
      'BOT_PROTECTION_MISCONFIGURED',
      'Human verification is temporarily unavailable. Please try again later or contact support.',
    );
  }

  // Step 24 — 2FA challenge: password is verified, but a TOTP code is
  // required before tokens are issued. The client then calls
  // POST /auth/2fa/verify with the code.
  if (user.two_factor_enabled) {
    await logLoginActivity(user.id, 'two_factor_challenge', ipAddress, deviceInfo, true, user.tenant_id);
    return {
      twoFactorRequired: true,
      twoFactorUserId: user.id,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        roleName: user.role.name,
        avatarUrl: user.avatar_url,
        accountStatus: user.account_status,
        countryCode: user.country_code,
      },
    } as unknown as LoginResult;
  }

  // Module 12 — session writes run under the USER's OWN tenant
  // (record-derived attribution; WITH CHECK passes post-FORCE).
  return issueSessionForUser(user, { deviceInfo, ipAddress });
}

// ---- Session issuance (shared by password and social sign-in) ----

export interface SessionUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  /**
   * ISO-3166 alpha-2 registration country (`users.country_code`, added by
   * 20261018140000_user_country). Every session response reports it as
   * `countryCode` so the client can apply regional pricing and location
   * defaults; the interface was missing it, which made the login path fail
   * `tsc --noEmit` while running fine at runtime.
   */
  country_code: string | null;
  account_status: string;
  tenant_id: number | null;
  auth_token_version: number;
  role_id: number;
  role: { name: string };
}

/**
 * Create the refresh-token session and access token for a resolved user.
 *
 * Extracted (2026-10-23) so OAuth sign-in uses exactly the same token
 * issuance, 7-day refresh row, last-login stamp and activity record as
 * email/password sign-in — a social login is not a weaker second session
 * implementation.
 *
 * `loginAction` only changes the activity label recorded for the audit trail.
 */
/**
 * Refresh tokens are signed, high-entropy JWTs. They are stored and looked up by
 * the SHA-256 digest of the exact token string, which is unique per session.
 * Do not scan with bcrypt: bcrypt reads only the first 72 bytes, and a refresh
 * JWT's first 72 bytes do not reliably include its random tokenId.
 */
function refreshTokenDigest(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

// ---- Refresh-token families (proposal 2026-11-05, implemented 2026-12-20) ----
//
// A family is one login's rotation chain (§2): created at session issuance,
// copied to every successor. `family_id` is an opaque UUID — it identifies a
// login, never a credential, and is never placed in a JWT or returned to
// clients. The digest remains the only credential-derived value stored.
//
// Flag: REFRESH_FAMILY_REVOCATION (§9.6) — default off. While off the refresh
// flow behaves exactly as before; enabling it turns on reuse detection, the
// grace window and family revocation. Read per call so staging and the DB
// suites can toggle it without a rebuild.
export function refreshFamilyRevocationEnabled(): boolean {
  return process.env.REFRESH_FAMILY_REVOCATION === 'true';
}

/** Proposal §6: grace window distinguishing a legitimate race/retry from reuse. */
export const REFRESH_REUSE_GRACE_MS = 10_000;

async function storeRefreshToken(
  prisma: { refreshToken: PrismaClient['refreshToken'] },
  data: { userId: number; token: string; expiresAt: Date; deviceInfo?: string; ipAddress?: string; familyId?: string | null },
): Promise<void> {
  await prisma.refreshToken.create({
    data: withTenantId({
      user_id: data.userId,
      token_hash: refreshTokenDigest(data.token),
      expires_at: data.expiresAt,
      device_info: data.deviceInfo,
      ip_address: data.ipAddress,
      family_id: data.familyId ?? null,
    }),
  });
}

export async function issueSessionForUser(
  user: SessionUser,
  options: { deviceInfo?: string; ipAddress?: string; loginAction?: string } = {},
): Promise<LoginResult> {
  const { deviceInfo, ipAddress, loginAction = 'login' } = options;
  return withTenantContext(authUserWriteContext(user.tenant_id), async (dbtx) => {
    const prisma = dbtx;

    const tokenPayload: AccessTokenPayload = {
      userId: user.id,
      email: user.email,
      roleId: user.role_id,
      roleName: user.role.name,
      tokenVersion: user.auth_token_version ?? 0,
    };

    const accessToken = signAccessToken(tokenPayload);
    const tokenId = crypto.randomUUID();
    const refreshToken = signRefreshToken({ userId: user.id, tokenId });

    // Store the SHA-256 digest of the exact refresh token (one row per session).
    // Every login opens its own refresh-token family (proposal §2).
    const refreshExpiry = new Date();
    refreshExpiry.setDate(refreshExpiry.getDate() + 7); // 7 days
    await storeRefreshToken(prisma, { userId: user.id, token: refreshToken, expiresAt: refreshExpiry, deviceInfo, ipAddress, familyId: crypto.randomUUID() });

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });

    // Log successful login
    await logLoginActivity(user.id, loginAction, ipAddress, deviceInfo, true, user.tenant_id);

    // Session 40 — every session can answer "what is my Customer ID?", and a
    // legacy account is given one on first sign-in (backfill-on-read).
    const identity = await ensureUserIdentity(user.id, {
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
    }, prisma);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        roleName: user.role.name,
        avatarUrl: user.avatar_url,
        accountStatus: user.account_status,
        countryCode: user.country_code ?? null,
        customerId: identity.customerId,
        username: identity.username,
      },
    };
  });
}

// ---- Step 24 — Complete login with 2FA code ----

export async function loginWithTwoFactor(input: {
  userId: number;
  token: string;
  deviceInfo?: string;
  ipAddress?: string;
  /** The portal the original password step used; re-checked here so the
   * 2FA endpoint cannot be used to finish a wrong-portal login. */
  portal?: AuthPortal;
}): Promise<LoginResult> {
  const { userId, token, deviceInfo, ipAddress } = input;

  // Module 12 — identity read (platform scope, like login).
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { id: userId },
      include: { role: true, vendor_profile: { select: { id: true } } },
    }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  if (user.account_status !== 'ACTIVE') {
    throw createError(403, 'ACCOUNT_INACTIVE', `Account is ${user.account_status.toLowerCase()}`);
  }
  if (!user.two_factor_enabled || !user.two_factor_secret) {
    throw createError(400, 'TWO_FACTOR_NOT_ENABLED', 'Two-factor authentication is not enabled');
  }
  try {
    assertPortalAccess(user.role.name, input.portal);
  } catch (error) {
    await logLoginActivity(user.id, 'portal_role_mismatch', input.ipAddress, input.deviceInfo, false, user.tenant_id);
    throw error;
  }
  if (input.portal === 'VENDOR' && !user.vendor_profile) {
    await logLoginActivity(user.id, 'portal_role_mismatch', input.ipAddress, input.deviceInfo, false, user.tenant_id);
    throw createError(403, 'VENDOR_PROFILE_REQUIRED', 'This account does not have a vendor store profile. Please complete vendor registration or use Customer Login if this is a customer account.');
  }

  // TOTP verify with ±2 step window
  const { verifyTotp } = await import('./twoFactor.service.js');
  if (!verifyTotp(user.two_factor_secret, token)) {
    await logLoginActivity(user.id, 'failed_two_factor', ipAddress, deviceInfo, false, user.tenant_id);
    throw createError(401, 'INVALID_2FA_CODE', 'Invalid or expired authentication code');
  }

  // Module 12 — session writes under the USER's OWN tenant.
  // `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(authUserWriteContext(user.tenant_id), async (dbtx) => {
  const prisma = dbtx;

  // Generate tokens
  const tokenPayload: AccessTokenPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role.name,
    tokenVersion: user.auth_token_version ?? 0,
  };

  const accessToken = signAccessToken(tokenPayload);
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ userId: user.id, tokenId });

  const refreshExpiry = new Date();
  refreshExpiry.setDate(refreshExpiry.getDate() + 7);
  // Every login opens its own refresh-token family (proposal §2).
  await storeRefreshToken(prisma, { userId: user.id, token: refreshToken, expiresAt: refreshExpiry, deviceInfo, ipAddress, familyId: crypto.randomUUID() });

  await prisma.user.update({
    where: { id: user.id },
    data: { last_login_at: new Date() },
  });

  await logLoginActivity(user.id, 'login', ipAddress, deviceInfo, true, user.tenant_id);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      roleName: user.role.name,
      avatarUrl: user.avatar_url,
      accountStatus: user.account_status,
      countryCode: user.country_code,
    },
  };
  });}

// ---- Logout ----

export async function logout(userId: number, refreshToken?: string): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  if (refreshToken) {
    // Revoke exactly the presented token: equality on its digest, scoped to the
    // caller's user. A token that is not ours (or not a token at all) matches nothing.
    await prisma.refreshToken.updateMany({
      where: { user_id: userId, token_hash: refreshTokenDigest(refreshToken), is_revoked: false },
      data: { is_revoked: true },
    });
  } else {
    // Revoke all refresh tokens for this user (full logout)
    await prisma.refreshToken.updateMany({
      where: { user_id: userId },
      data: { is_revoked: true },
    });
  }
  });}

// ---- Refresh Token Rotation ----

export async function refreshTokens(oldRefreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  // Verify the JWT itself
  const payload = verifyRefreshToken(oldRefreshToken);
  const presentedDigest = refreshTokenDigest(oldRefreshToken);
  const now = new Date();

  // Module 12 — token + user resolution is platform identity: the stored
  // token and its user must resolve regardless of any request tenant
  // header (refresh is called by the API client with the user's own
  // header, but a header-less client must work too).
  let matchedTokenId: number | null = null;
  let matchedFamilyId: string | null = null;
  let tokenTenantId: number | null = null;
  // A row that is revoked AND has rotated_at set is a reuse candidate
  // (proposal §4). Logout/password-reset revocations leave rotated_at NULL
  // and are never treated as reuse.
  type ReuseCandidate = {
    rowId: number;
    familyId: string | null;
    rotatedAt: Date;
    tenantId: number | null;
    ipAddress: string | null;
    deviceInfo: string | null;
  };
  let reuse: ReuseCandidate | null = null;
  const user = await withTenantContext(authIdentityContext(), async (dbtx) => {
    // Exact-token identity: the digest of the presented string must equal a row
    // of this JWT's user. Expired or foreign tokens match nothing.
    const stored = await dbtx.refreshToken.findFirst({
      where: {
        token_hash: presentedDigest,
        user_id: payload.userId,
        expires_at: { gt: now },
      },
      select: {
        id: true,
        tenant_id: true,
        is_revoked: true,
        family_id: true,
        rotated_at: true,
        ip_address: true,
        device_info: true,
      },
    });
    if (stored && !stored.is_revoked) {
      matchedTokenId = stored.id;
      tokenTenantId = stored.tenant_id ?? null;
      matchedFamilyId = stored.family_id ?? null;
    } else if (stored && stored.rotated_at) {
      reuse = {
        rowId: stored.id,
        familyId: stored.family_id ?? null,
        rotatedAt: stored.rotated_at,
        tenantId: stored.tenant_id ?? null,
        ipAddress: stored.ip_address ?? null,
        deviceInfo: stored.device_info ?? null,
      };
    }

    if (!matchedTokenId && !reuse) {
      throw createError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or already used');
    }
    if (!matchedTokenId) return null; // reuse path: side effects run below, then it refuses

    return dbtx.user.findUnique({
      where: { id: payload.userId },
      include: { role: true },
    });
  });

  // TypeScript's control-flow analysis cannot see the closure's assignment to
  // `reuse`, so it narrows the variable to `null` here; read it back through a
  // value-typed local to recover the real shape.
  const reuseRow = reuse as ReuseCandidate | null;
  if (reuseRow) {
    const sinceRotationMs = now.getTime() - reuseRow.rotatedAt.getTime();
    // Flag off (proposal §9.6): legacy behaviour — refuse, no side effects.
    if (!refreshFamilyRevocationEnabled()) {
      throw createError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or already used');
    }
    // Grace window (§4/§5): a race loser or retry is refused but the family is
    // untouched. The window never issues a token.
    if (sinceRotationMs <= REFRESH_REUSE_GRACE_MS) {
      throw createError(401, 'REFRESH_RACE', 'Refresh token was just rotated; retry with the newest token');
    }
    // Outside the grace window this is reuse: revoke and write exactly one
    // audit event (§7/§8). The audit row carries identifiers and reason only —
    // never the presented token, its digest, or any credential material.
    const auditMetadata: Record<string, unknown> = {
      reason: 'REUSE_DETECTED',
      rotatedAt: reuseRow.rotatedAt.toISOString(),
      msSinceRotation: sinceRotationMs,
    };
    if (reuseRow.familyId) auditMetadata.familyId = reuseRow.familyId;
    if (reuseRow.ipAddress) auditMetadata.ipAddress = reuseRow.ipAddress;
    if (reuseRow.deviceInfo) auditMetadata.deviceInfo = reuseRow.deviceInfo;
    await withTenantContext(authUserWriteContext(reuseRow.tenantId), async (dbtx) => {
      if (reuseRow.familyId) {
        // Family revocation (§8): every row of the family, in one decision.
        await dbtx.refreshToken.updateMany({
          where: { family_id: reuseRow.familyId, is_revoked: false },
          data: { is_revoked: true, revoked_reason: 'REUSE_DETECTED' },
        });
        await dbtx.refreshToken.updateMany({
          where: { id: reuseRow.rowId, revoked_reason: null },
          data: { revoked_reason: 'REUSE_DETECTED' },
        });
        await dbtx.auditLog.create({
          data: withTenantId({
            user_id: payload.userId, role: 'SYSTEM', action_type: 'REFRESH_FAMILY_REVOKED',
            entity_type: 'user', entity_id: payload.userId, metadata: auditMetadata as Prisma.InputJsonValue,
          }),
        });
      } else {
        // Legacy NULL-family row (§7): revoke that row only — there is no
        // family to revoke — and write the single audit event.
        await dbtx.refreshToken.updateMany({
          where: { id: reuseRow.rowId },
          data: { revoked_reason: 'REUSE_DETECTED' },
        });
        await dbtx.auditLog.create({
          data: withTenantId({
            user_id: payload.userId, role: 'SYSTEM', action_type: 'REFRESH_REUSE_DETECTED',
            entity_type: 'user', entity_id: payload.userId,
            metadata: { ...auditMetadata, legacyRow: true } as Prisma.InputJsonValue,
          }),
        });
      }
    });
    throw createError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or already used');
  }

  if (!user || user.account_status !== 'ACTIVE') {
    throw createError(401, 'ACCOUNT_INACTIVE', 'Account is not active');
  }

  // Module 12 — rotation writes under the token's OWN tenant (the row's
  // recorded tenant wins; falls back to the user's tenant).
  // `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(authUserWriteContext(tokenTenantId ?? user.tenant_id), async (dbtx) => {
  const prisma = dbtx;

  // Rotate: compare-and-set so a token can be redeemed exactly once, even when
  // two requests present it concurrently. rotated_at powers reuse detection.
  const rotated = await prisma.refreshToken.updateMany({
    where: { id: matchedTokenId!, is_revoked: false },
    data: { is_revoked: true, rotated_at: new Date() },
  });
  if (rotated.count !== 1) {
    // Lost the compare-and-set: a concurrent request rotated this token a
    // moment ago. Under the family policy that is a race, not reuse (§5).
    if (refreshFamilyRevocationEnabled()) {
      throw createError(401, 'REFRESH_RACE', 'Refresh token was just rotated; retry with the newest token');
    }
    throw createError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or already used');
  }

  // Issue new tokens
  const newAccessPayload: AccessTokenPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role.name,
    tokenVersion: user.auth_token_version ?? 0,
  };

  const accessToken = signAccessToken(newAccessPayload);
  const newTokenId = crypto.randomUUID();
  const newRefreshToken = signRefreshToken({ userId: user.id, tokenId: newTokenId });

  // Store the digest of the new refresh token (its own session row) — the
  // successor continues the same family (§3), including a legacy NULL family.
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 7);
  await storeRefreshToken(prisma, { userId: user.id, token: newRefreshToken, expiresAt: expiry, familyId: matchedFamilyId });

  return { accessToken, refreshToken: newRefreshToken };
  });}

// ---- Password Reset ----

export async function requestPasswordReset(email: string): Promise<string> {
  // Module 12 — identity lookup is platform-level (must resolve tenant
  // users regardless of header; same rationale as login).
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { email } }),
  );
  if (!user) {
    // Don't reveal whether user exists — return success either way
    return 'If an account with that email exists, a reset link has been sent';
  }

  // Module 12 — token writes under the USER's OWN tenant (password_reset_tokens
  // carries tenant_id; WITH CHECK passes post-FORCE).
  // `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(authUserWriteContext(user.tenant_id), async (dbtx) => {
  const prisma = dbtx;

  // Generate token
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = await bcrypt.hash(rawToken, 10);
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1); // 1 hour

  await prisma.passwordResetToken.create({
    data: withTenantId({
      user_id: user.id,
      purpose: TOKEN_PURPOSE.PASSWORD_RESET,
      token_hash: tokenHash,
      expires_at: expiry,
    }),
  });

  // Session 1 Deep Batch 2 — only one live reset token per account:
  // requesting a new link revokes all previously-issued unused tokens.
  //
  // Scoped to PASSWORD_RESET: an outstanding email-verification token must
  // survive a password reset, otherwise a user who reset their password while
  // mid-verification is left with a dead link and an unverified address.
  await prisma.passwordResetToken.updateMany({
    where: {
      user_id: user.id,
      purpose: TOKEN_PURPOSE.PASSWORD_RESET,
      is_used: false,
      token_hash: { not: tokenHash },
    },
    data: { is_used: true },
  });

  // Session 1 Deep Batch 2 — complete Step 1.4's "emailed token" half using
  // the existing Session 3/6 email capability (sendEmail + seeded
  // password_reset template). Email failure never breaks the flow: the token
  // stays valid and falls back to the dev console.
  const resetLink = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  try {
    const rendered = await renderNamedTemplate('password_reset', {
      first_name: user.first_name,
      reset_link: resetLink,
    });
    await sendEmail({
      to: user.email,
      subject: rendered.subject,
      text: rendered.body,
    });
    // Masked: a password-reset log line names an account that exists, and
    // stdout is copied into log storage nobody classified as personal data.
    console.log(`📧 Password reset email sent to ${maskEmail(user.email)}`);
  } catch (err) {
    // The reset link carries a live credential. It was printed in
    // development, which is also where screen shares and shipped-off dev
    // log aggregators live; the token is recoverable from the database by
    // anyone entitled to it, so the log does not need to carry it.
    console.warn(`📧 Password reset email failed for ${maskEmail(user.email)} (${redactError(err)}) — token remains valid`);
  }

  return 'If an account with that email exists, a reset link has been sent';
  });}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<void> {
  // Module 12 — token resolution is platform identity (the reset link is
  // sent by email; the caller carries no tenant header).
  const matchedToken = await withTenantContext(authIdentityContext(), async (dbtx) => {
    // Find unused, non-expired tokens for THIS flow only.
    //
    // Two hardening changes over the original:
    //   • `purpose` — a verification token must never be redeemable as a
    //     password reset. Without this filter both flows share the table and
    //     either token opens either door.
    //   • `take` — this endpoint is unauthenticated and bcrypt.compare is
    //     ~100ms, so an unbounded scan made the server hash-compare every live
    //     token platform-wide. One live token per account is the writer
    //     invariant, so a small cap cannot reject a legitimate request.
    const tokens = await dbtx.passwordResetToken.findMany({
      where: {
        purpose: TOKEN_PURPOSE.PASSWORD_RESET,
        is_used: false,
        expires_at: { gt: new Date() },
      },
      orderBy: { created_at: 'desc' },
      take: MAX_TOKEN_CANDIDATES,
      select: { id: true, user_id: true, tenant_id: true, token_hash: true },
    });

    let found: { id: number; user_id: number; tenant_id: number | null } | null = null;
    for (const t of tokens) {
      const match = await bcrypt.compare(token, t.token_hash);
      if (match) {
        found = { id: t.id, user_id: t.user_id, tenant_id: t.tenant_id ?? null };
        break;
      }
    }

    if (!found) {
      throw createError(400, 'INVALID_RESET_TOKEN', 'Reset token is invalid or expired');
    }
    return found;
  });

  // Module 12 — reset writes under the TOKEN's own tenant (record-derived).
  // `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(authUserWriteContext(matchedToken.tenant_id), async (dbtx) => {
  const prisma = dbtx;

  // Mark token as used
  await prisma.passwordResetToken.update({
    where: { id: matchedToken.id },
    data: { is_used: true },
  });

  // Update password and bump the token version so every outstanding
  // access token (stateless, up to JWT_ACCESS_EXPIRY) dies immediately.
  const newHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: matchedToken.user_id },
    data: { password_hash: newHash, auth_token_version: { increment: 1 } },
  });

  // Revoke all refresh tokens (force re-login)
  await prisma.refreshToken.updateMany({
    where: { user_id: matchedToken.user_id },
    data: { is_revoked: true },
  });
  });}

// ---- Email Verification ----
//
// Verification uses the existing single-use password_reset_tokens table with
// a distinct purpose discriminator. Registration fails closed if email delivery
// is not configured; auth.middleware independently checks current DB state.

/** Issue a single-use address-ownership token for a password sign-up. */
export async function issueEmailVerification(userId: number): Promise<boolean> {
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, first_name: true, tenant_id: true, email_verified: true } }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
  if (user.email_verified) return false; // already proven — nothing to send

  return withTenantContext(authUserWriteContext(user.tenant_id), async (dbtx) => {
    const prisma = dbtx;
    const rawToken = crypto.randomBytes(32).toString('hex');
    // 256-bit random tokens already have high entropy; a SHA-256 digest is
    // non-reversible and indexable, unlike a bcrypt hash that required a
    // bounded global scan as verification traffic grew.
    const tokenHash = `sha256:${crypto.createHash('sha256').update(rawToken).digest('hex')}`;
    const expiry = new Date();
    expiry.setHours(expiry.getHours() + 24); // 24 hours — longer than a reset

    await prisma.passwordResetToken.create({
      data: withTenantId({
        user_id: user.id,
        purpose: TOKEN_PURPOSE.EMAIL_VERIFICATION,
        token_hash: tokenHash,
        expires_at: expiry,
      }),
    });

    // One live verification token per account: issuing a new one retires the
    // previous, so a re-send cannot leave two links that both work. Scoped to
    // EMAIL_VERIFICATION — an outstanding reset token is untouched.
    await prisma.passwordResetToken.updateMany({
      where: {
        user_id: user.id,
        purpose: TOKEN_PURPOSE.EMAIL_VERIFICATION,
        is_used: false,
        token_hash: { not: tokenHash },
      },
      data: { is_used: true },
    });

    const verifyLink = `${env.FRONTEND_URL}/verify-email?token=${rawToken}`;
    let delivered = false;
    try {
      const rendered = await renderNamedTemplate('email_verification', {
        first_name: user.first_name,
        verify_link: verifyLink,
      });
      const sent = await sendEmail({ to: user.email, subject: rendered.subject, text: rendered.body });
      delivered = sent;
      if (!sent) {
        // Transport returned false (provider unset or rejected). The token is
        // valid and can be re-sent; never log the link itself (live credential).
        console.warn(`📧 Verification email NOT delivered for ${maskEmail(user.email)} — token remains valid`);
      } else {
        console.log(`📧 Verification email sent to ${maskEmail(user.email)}`);
      }
    } catch (err) {
      // Same posture as the reset flow: email failure never breaks the write.
      console.warn(`📧 Verification email failed for ${maskEmail(user.email)} (${redactError(err)}) — token remains valid`);
    }
    return delivered;
  });
}

/** Change the pending verification address only after the user proves the current password. */
export async function changeVerificationEmail(userId: number, newEmail: string, password: string) {
  const user = await withTenantContext(authIdentityContext(), (dbtx) => dbtx.user.findUnique({
    where: { id: userId }, select: { id: true, tenant_id: true, email: true, password_hash: true, email_verified: true },
  }));
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
  if (user.email_verified) throw createError(409, 'EMAIL_ALREADY_VERIFIED', 'Verified email addresses cannot be changed through this flow');
  if (!(await verifyPassword(password, user.password_hash))) throw createError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  const email = newEmail.trim().toLowerCase();
  const existing = await withTenantContext(authIdentityContext(), (dbtx) => dbtx.user.findUnique({ where: { email }, select: { id: true } }));
  if (existing && existing.id !== user.id) throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  await withTenantContext(authUserWriteContext(user.tenant_id), async (dbtx) => {
    await dbtx.user.update({ where: { id: user.id }, data: { email, email_verified: false } });
    await dbtx.$executeRaw`UPDATE users SET email_verified_at=NULL WHERE id=${user.id}`;
    await dbtx.passwordResetToken.updateMany({ where: { user_id: user.id, purpose: TOKEN_PURPOSE.EMAIL_VERIFICATION, is_used: false }, data: { is_used: true } });
    await dbtx.auditLog.create({ data: withTenantId({ user_id: user.id, role: 'USER', action_type: 'EMAIL_CHANGE_PENDING_VERIFICATION', entity_type: 'user', entity_id: user.id, metadata: { email: maskEmail(email) } }) });
  });
  const sent = await issueEmailVerification(user.id);
  return { sent };
}

/**
 * Redeem an address-ownership token.
 *
 * Idempotent and purpose-scoped: only EMAIL_VERIFICATION tokens are accepted,
 * so a password-reset token cannot be replayed here to mark an address proven.
 */
export async function verifyEmail(token: string): Promise<{ email: string }> {
  if (!token || typeof token !== 'string' || token.length < 32) {
    throw createError(400, 'INVALID_VERIFICATION_TOKEN', 'Verification token is invalid or expired');
  }

  const matched = await withTenantContext(authIdentityContext(), async (dbtx) => {
    const common = {
      purpose: TOKEN_PURPOSE.EMAIL_VERIFICATION,
      is_used: false,
      expires_at: { gt: new Date() },
    };
    const digest = `sha256:${crypto.createHash('sha256').update(token).digest('hex')}`;
    const indexed = await dbtx.passwordResetToken.findFirst({
      where: { ...common, token_hash: digest },
      select: { id: true, user_id: true, tenant_id: true },
    });
    if (indexed) return { ...indexed, tenant_id: indexed.tenant_id ?? null };

    // Graceful short-lived compatibility for bcrypt verification links issued
    // before the indexed digest migration. New tokens never enter this scan.
    const legacy = await dbtx.passwordResetToken.findMany({
      where: { ...common, token_hash: { startsWith: '$2' } },
      orderBy: { created_at: 'desc' },
      take: MAX_TOKEN_CANDIDATES,
      select: { id: true, user_id: true, tenant_id: true, token_hash: true },
    });
    for (const candidate of legacy) {
      if (await bcrypt.compare(token, candidate.token_hash)) {
        return { id: candidate.id, user_id: candidate.user_id, tenant_id: candidate.tenant_id ?? null };
      }
    }
    // One message for "no such token", "expired" and "already used" — the
    // caller is anonymous and must not learn which.
    throw createError(400, 'INVALID_VERIFICATION_TOKEN', 'Verification token is invalid or expired');
  });

  return withTenantContext(authUserWriteContext(matched.tenant_id), async (dbtx) => {
    const prisma = dbtx;
    // Conditional update: two concurrent redeems of the same link must not both
    // report success. `is_used: false` in the WHERE clause makes exactly one win.
    const claimed = await prisma.passwordResetToken.updateMany({
      where: { id: matched.id, is_used: false },
      data: { is_used: true },
    });
    if (claimed.count === 0) {
      throw createError(400, 'INVALID_VERIFICATION_TOKEN', 'Verification token is invalid or expired');
    }

    const user = await prisma.user.update({
      where: { id: matched.user_id },
      data: { email_verified: true, account_status: 'ACTIVE', auth_token_version: { increment: 1 } },
      select: { email: true },
    });
    await prisma.$executeRaw`UPDATE users SET email_verified_at=${new Date()}, account_deletion_scheduled_at=NULL WHERE id=${matched.user_id}`;
    await prisma.auditLog.create({ data: withTenantId({
      user_id: matched.user_id, role: 'USER', action_type: 'EMAIL_ADDRESS_VERIFIED',
      entity_type: 'user', entity_id: matched.user_id, metadata: { verifiedAt: new Date().toISOString() },
    }) });
    return { email: user.email };
  });
}

/** Daily, idempotent privacy-preserving expiry of accounts never verified. Financial
 * and compliance rows retain their original FK identity; the user row is
 * deactivated and its direct identifiers are anonymized rather than cascade-deleted.
 */
export async function cleanupExpiredUnverifiedAccounts(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
  const expired = await withTenantContext(authIdentityContext(), (dbtx) =>
    dbtx.$queryRaw<Array<{ id: number; tenant_id: number | null; email: string }>>`
      SELECT id, tenant_id, email FROM users
      WHERE email_verified = FALSE AND is_demo = FALSE
        AND email_verification_legal_hold = FALSE
        AND account_deletion_scheduled_at <= ${now} AND created_at <= ${cutoff}
      ORDER BY id LIMIT 500`);
  let cleaned = 0;
  for (const user of expired) {
    const didClean = await withTenantContext(authUserWriteContext(user.tenant_id), async (tx) => {
        const changed = await tx.$queryRaw<Array<{ id: number }>>`
          UPDATE users SET account_status='DEACTIVATED',
            email=${`deleted-unverified-${user.id}@invalid.local`}, first_name='Deleted', last_name='Unverified',
            phone=NULL, password_hash=${await bcrypt.hash(crypto.randomBytes(48).toString('hex'), 10)},
            auth_token_version=auth_token_version+1, account_deletion_scheduled_at=NULL
          WHERE id=${user.id} AND tenant_id IS NOT DISTINCT FROM ${user.tenant_id}
            AND email_verified=FALSE AND is_demo=FALSE AND email_verification_legal_hold=FALSE
            AND account_deletion_scheduled_at <= ${now} AND created_at <= ${cutoff}
          RETURNING id`;
        if (!changed.length) return false;
        await tx.$executeRaw`UPDATE password_reset_tokens SET is_used=TRUE WHERE user_id=${user.id} AND is_used=FALSE`;
        await tx.auditLog.create({ data: withTenantId({
          user_id: null, role: 'SYSTEM', action_type: 'UNVERIFIED_ACCOUNT_SOFT_DELETED',
          entity_type: 'user', entity_id: user.id,
          metadata: { reason: 'email_unverified_after_five_days', originalEmail: maskEmail(user.email), deletedAt: now.toISOString() },
        }) });
        return true;
      });
    if (didClean) cleaned++;
  }
  return cleaned;
}

// ---- Helpers ----

async function logLoginActivity(
  userId: number | null,
  action: string,
  ipAddress?: string,
  deviceInfo?: string,
  success = true,
  tenantId: number | null = null,
) {
  if (!userId) return;
  // Module 8/phase 4 (FORCE-RLS adoption): run inside the resolved USER's
  // tenant scope. A failed sign-in has no ambient request context, and the old
  // `getServiceContext()` fallback left `app.tenant_id` unset — the RLS policy
  // rejected the insert and every wrong password answered 500 instead of 401.
  try {
    await withTenantContext(authUserWriteContext(tenantId), async (dbtx) => {
      const prisma = dbtx;
      await prisma.loginActivity.create({
        data: withTenantId({
          user_id: userId,
          action,
          ip_address: ipAddress,
          device_info: deviceInfo,
          success,
        }),
      });
    });
  } catch (error) {
    // Auditing a failed attempt must never turn "invalid credentials" into a
    // 500, nor block a successful sign-in if the audit table is unavailable.
    console.warn('[auth] login_activity write failed', {
      userId,
      action,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
