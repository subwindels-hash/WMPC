/**
 * WMPC WhatsApp Commerce Channel — identity mapping.
 *
 * Maps the WhatsApp identity (wa_id) to a WMPC customer account using the
 * EXISTING `IdentityFederation` table. A first-time WhatsApp user gets a
 * *provisional* WMPC customer account (never implicitly trusted). Sensitive
 * operations (checkout/payment/order) require a verified link — verified links
 * are established through the existing WMPC authentication/verification
 * mechanism (email/phone OTP on a real account), never by knowing a number.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { WHATSAPP_IDENTITY_PROVIDER } from './whatsApp.constants.js';
import { normalizeWaId } from './whatsApp.utils.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 47 (2026-08-12) — WhatsApp identity read posture.
// wa_id federation lookup is PLATFORM identity resolution (the
// number is the credential). Nested from resolveOrCreateIdentity
// reuses the outer tenant tx.
// ------------------------------------------------------------------
export function whatsAppIdentityPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'whatsapp.identity',
    requestId: undefined,
  };
}

/** Provisional user's synthetic email marker. */
const PROVISIONAL_EMAIL_MARKER = '@whatsapp.wmpc';

export interface WhatsAppIdentity {
  waId: string;
  userId: number;
  provisional: boolean;
  verified: boolean;
}

/** Resolve the WMPC user linked to a WhatsApp number (null if never seen). */
export async function resolveUserForWaId(waId: string): Promise<number | null> {
  // Module 47 — wa_id federation lookup (number is the credential).
  return withTenantContext(whatsAppIdentityPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const fed = await prisma.identityFederation.findUnique({
    where: { provider_external_id: { provider: WHATSAPP_IDENTITY_PROVIDER, external_id: normalizeWaId(waId) } },
  });
  return fed?.user_id ?? null;
  });
}

function isProvisional(email: string): boolean {
  return email.includes(PROVISIONAL_EMAIL_MARKER);
}

/**
 * Get or create the WMPC identity for a WhatsApp number. The first contact
 * creates a provisional customer account; it is later promoted/linked to a
 * real account through existing verification.
 */
export async function resolveOrCreateIdentity(waIdRaw: string): Promise<WhatsAppIdentity> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.identity.service'), async (dbtx) => {
  const prisma = dbtx;

  const waId = normalizeWaId(waIdRaw);
  const existingUserId = await resolveUserForWaId(waId);
  if (existingUserId) {
    const user = await prisma.user.findUnique({ where: { id: existingUserId }, select: { email: true, phone: true } });
    const provisional = user ? isProvisional(user.email) : true;
    return { waId, userId: existingUserId, provisional, verified: !provisional };
  }

  // Create a provisional customer account via the same shape the auth service
  // uses (role CUSTOMER), with a synthetic email and unusable password hash.
  const role = await prisma.role.findUnique({ where: { name: 'CUSTOMER' } });
  if (!role) throw createError(500, 'ROLE_MISSING', 'CUSTOMER role is not seeded');
  const email = `wa_${waId}${PROVISIONAL_EMAIL_MARKER}`.toLowerCase();
  const user = await prisma.user.create({
    data: withTenantId({
      email,
      password_hash: '!provisional-whatsapp-no-login',
      first_name: 'WhatsApp',
      last_name: `User ${waId.slice(-4)}`,
      phone: waId,
      role_id: role.id,
      account_status: 'ACTIVE',
    }),
  });
  await prisma.identityFederation.create({
    data: withTenantId({ provider: WHATSAPP_IDENTITY_PROVIDER, user_id: user.id, external_id: waId }),
  });
  return { waId, userId: user.id, provisional: true, verified: false };
  });}

/** Link a verified WMPC account (by existing user id) to a WhatsApp number. */
export async function linkIdentity(waIdRaw: string, userId: number): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.identity.service'), async (dbtx) => {
  const prisma = dbtx;

  const waId = normalizeWaId(waIdRaw);
  const existing = await prisma.identityFederation.findUnique({
    where: { provider_external_id: { provider: WHATSAPP_IDENTITY_PROVIDER, external_id: waId } },
  });
  if (existing && existing.user_id !== userId) {
    // Re-point a provisional link to the verified account.
    await prisma.identityFederation.update({ where: { id: existing.id }, data: { user_id: userId } });
    // Remove the now-orphaned provisional account's fed row only; keep audit.
    return;
  }
  if (!existing) {
    await prisma.identityFederation.create({
    data: withTenantId({ provider: WHATSAPP_IDENTITY_PROVIDER, user_id: userId, external_id: waId }),
    });
  }
  });}

/**
 * Whether an identity is verified enough for sensitive ops (checkout/payment/
 * order). Provisional WhatsApp-only accounts are NOT trusted for those without
 * going through existing verification.
 */
export async function isVerifiedIdentity(waIdRaw: string): Promise<boolean> {
  // Module 47 — identity verify spans federation + users (platform).
  return withTenantContext(whatsAppIdentityPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const userId = await resolveUserForWaId(waIdRaw);
  if (!userId) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user ? !isProvisional(user.email) : false;
  });
}

/** Assert a verified identity for sensitive operations, else a clear error. */
export async function requireVerifiedIdentity(waIdRaw: string): Promise<number> {
  const userId = await resolveUserForWaId(waIdRaw);
  if (!userId) throw createError(401, 'WHATSAPP_VERIFICATION_REQUIRED', 'Link & verify your WMPC account before checkout/payment.');
  const verified = await isVerifiedIdentity(waIdRaw);
  if (!verified) {
    throw createError(401, 'WHATSAPP_VERIFICATION_REQUIRED', 'Verify your WMPC account (OTP) to continue with checkout/payment.');
  }
  return userId;
}
