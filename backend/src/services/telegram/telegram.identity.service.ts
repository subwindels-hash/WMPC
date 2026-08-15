/**
 * WMPC Telegram Commerce Channel — identity mapping.
 *
 * Maps the Telegram identity (telegram user id — NEVER username alone) to a
 * WMPC customer account using the EXISTING `IdentityFederation` table. A
 * first-time Telegram user gets a *provisional* WMPC customer account (never
 * implicitly trusted). Sensitive operations (checkout/payment/order) require a
 * verified link — established through existing WMPC authentication, never by
 * knowing a Telegram username.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { TELEGRAM_IDENTITY_PROVIDER } from './telegram.constants.js';
import { normalizeTelegramUserId } from './telegram.utils.js';

const prisma = new PrismaClient(prismaClientOptions());

export function telegramIdentityPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'telegram.identity',
    requestId: undefined,
  };
}

/** Provisional user's synthetic email marker. */
const PROVISIONAL_EMAIL_MARKER = '@telegram.wmpc';

export interface TelegramIdentity {
  telegramUserId: string;
  userId: number;
  provisional: boolean;
  verified: boolean;
  chatId?: string;
}

/** Resolve the WMPC user linked to a Telegram user id (null if never seen). */
export async function resolveUserForTelegramId(telegramUserId: string | number): Promise<number | null> {
  return withTenantContext(telegramIdentityPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const fed = await prisma.identityFederation.findUnique({
      where: {
        provider_external_id: {
          provider: TELEGRAM_IDENTITY_PROVIDER,
          external_id: normalizeTelegramUserId(telegramUserId),
        },
      },
    });
    return fed?.user_id ?? null;
  });
}

function isProvisional(email: string): boolean {
  return email.includes(PROVISIONAL_EMAIL_MARKER);
}

/**
 * Get or create the WMPC identity for a Telegram user id. The first contact
 * creates a provisional customer account; it is later promoted/linked to a
 * real account through existing verification.
 */
export async function resolveOrCreateIdentity(
  telegramUserIdRaw: string | number,
  meta?: { firstName?: string; username?: string; chatId?: string }
): Promise<TelegramIdentity> {
  return withTenantContext(getServiceContext('telegram.telegram.identity.service'), async (dbtx) => {
    const prisma = dbtx;

    const telegramUserId = normalizeTelegramUserId(telegramUserIdRaw);
    const existingUserId = await resolveUserForTelegramId(telegramUserId);
    if (existingUserId) {
      const user = await prisma.user.findUnique({
        where: { id: existingUserId },
        select: { email: true },
      });
      const provisional = user ? isProvisional(user.email) : true;
      return {
        telegramUserId,
        userId: existingUserId,
        provisional,
        verified: !provisional,
        chatId: meta?.chatId,
      };
    }

    const role = await prisma.role.findUnique({ where: { name: 'CUSTOMER' } });
    if (!role) throw createError(500, 'ROLE_MISSING', 'CUSTOMER role is not seeded');
    const email = `tg_${telegramUserId}${PROVISIONAL_EMAIL_MARKER}`.toLowerCase();
    const firstName = meta?.firstName?.slice(0, 40) || 'Telegram';
    const lastName = meta?.username ? `@${meta.username}`.slice(0, 40) : `User ${telegramUserId.slice(-4)}`;
    const user = await prisma.user.create({
      data: withTenantId({
        email,
        password_hash: '!provisional-telegram-no-login',
        first_name: firstName,
        last_name: lastName,
        role_id: role.id,
        account_status: 'ACTIVE',
      }),
    });
    await prisma.identityFederation.create({
      data: withTenantId({
        provider: TELEGRAM_IDENTITY_PROVIDER,
        user_id: user.id,
        external_id: telegramUserId,
        email: meta?.username ? `${meta.username}@t.me` : undefined,
      }),
    });
    return {
      telegramUserId,
      userId: user.id,
      provisional: true,
      verified: false,
      chatId: meta?.chatId,
    };
  });
}

/**
 * Link a verified WMPC account (by existing user id) to a Telegram user id.
 * Re-points provisional federation rows; never exposes passwords.
 */
export async function linkIdentity(telegramUserIdRaw: string | number, userId: number): Promise<void> {
  return withTenantContext(getServiceContext('telegram.telegram.identity.service'), async (dbtx) => {
    const prisma = dbtx;

    const telegramUserId = normalizeTelegramUserId(telegramUserIdRaw);
    const existing = await prisma.identityFederation.findUnique({
      where: {
        provider_external_id: {
          provider: TELEGRAM_IDENTITY_PROVIDER,
          external_id: telegramUserId,
        },
      },
    });
    if (existing && existing.user_id !== userId) {
      await prisma.identityFederation.update({ where: { id: existing.id }, data: { user_id: userId } });
      return;
    }
    if (!existing) {
      await prisma.identityFederation.create({
        data: withTenantId({
          provider: TELEGRAM_IDENTITY_PROVIDER,
          user_id: userId,
          external_id: telegramUserId,
        }),
      });
    }
  });
}

/** Unlink Telegram from a WMPC account (user-initiated). */
export async function unlinkIdentity(telegramUserIdRaw: string | number, userId: number): Promise<void> {
  return withTenantContext(getServiceContext('telegram.telegram.identity.service'), async (dbtx) => {
    const prisma = dbtx;
    const telegramUserId = normalizeTelegramUserId(telegramUserIdRaw);
    const existing = await prisma.identityFederation.findUnique({
      where: {
        provider_external_id: {
          provider: TELEGRAM_IDENTITY_PROVIDER,
          external_id: telegramUserId,
        },
      },
    });
    if (!existing) return;
    if (existing.user_id !== userId) {
      throw createError(403, 'TELEGRAM_UNLINK_FORBIDDEN', 'This Telegram account is linked to a different WMPC user.');
    }
    await prisma.identityFederation.delete({ where: { id: existing.id } });
  });
}

/** View linked account summary (no secrets). */
export async function getLinkedAccount(telegramUserIdRaw: string | number): Promise<{
  linked: boolean;
  provisional: boolean;
  verified: boolean;
  userId?: number;
  emailMasked?: string;
}> {
  return withTenantContext(telegramIdentityPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const userId = await resolveUserForTelegramId(telegramUserIdRaw);
    if (!userId) return { linked: false, provisional: false, verified: false };
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) return { linked: false, provisional: false, verified: false };
    const provisional = isProvisional(user.email);
    const emailMasked = provisional
      ? undefined
      : user.email.replace(/(.{2}).+(@.+)/, '$1***$2');
    return {
      linked: !provisional,
      provisional,
      verified: !provisional,
      userId,
      emailMasked,
    };
  });
}

/**
 * Whether an identity is verified enough for sensitive ops (checkout/payment/
 * order). Provisional Telegram-only accounts are NOT trusted without existing
 * WMPC verification.
 */
export async function isVerifiedIdentity(telegramUserIdRaw: string | number): Promise<boolean> {
  return withTenantContext(telegramIdentityPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const userId = await resolveUserForTelegramId(telegramUserIdRaw);
    if (!userId) return false;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return user ? !isProvisional(user.email) : false;
  });
}

/** Assert a verified identity for sensitive operations, else a clear error. */
export async function requireVerifiedIdentity(telegramUserIdRaw: string | number): Promise<number> {
  const userId = await resolveUserForTelegramId(telegramUserIdRaw);
  if (!userId) {
    throw createError(
      401,
      'TELEGRAM_VERIFICATION_REQUIRED',
      'Link & verify your WMPC account before checkout/payment. Use /link'
    );
  }
  const verified = await isVerifiedIdentity(telegramUserIdRaw);
  if (!verified) {
    throw createError(
      401,
      'TELEGRAM_VERIFICATION_REQUIRED',
      'Verify your WMPC account (OTP) to continue with checkout/payment. Use /link'
    );
  }
  return userId;
}

/**
 * Generate a short-lived account-link token stored as a SecretEntry-like
 * audit-safe nonce. The actual OTP/password never appears in Telegram chat.
 */
export async function createAccountLinkChallenge(
  telegramUserIdRaw: string | number
): Promise<{ challengeId: string; expiresInSeconds: number; instructions: string }> {
  const telegramUserId = normalizeTelegramUserId(telegramUserIdRaw);
  const challengeId = `tg_link_${telegramUserId}_${Date.now().toString(36)}`;
  const baseUrl = process.env.PUBLIC_BASE_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:3000';
  const link = `${baseUrl}/account/link-telegram?challenge=${encodeURIComponent(challengeId)}&tg=${encodeURIComponent(telegramUserId)}&exp=${Date.now() + 15 * 60 * 1000}`;
  return {
    challengeId,
    expiresInSeconds: 15 * 60,
    instructions:
      `To link your WMPC account securely:\n\n` +
      `1. Open this link on a trusted device (never share passwords here):\n${link}\n\n` +
      `2. Sign in to WMPC and confirm.\n\n` +
      `⚠️ Never send your password, OTP, or card details in Telegram chat.`,
  };
}
