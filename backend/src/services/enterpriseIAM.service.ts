import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();
// Session 16 — Step 146: Enterprise IAM — SSO/OIDC configuration.
export function hashSecret(secret: string): string { return crypto.createHash('sha256').update(secret).digest('hex'); }
export async function upsertSsoConfig(input: { provider: string; displayName: string; clientId: string; clientSecret: string; scopes?: string[]; redirectUrl: string; isEnabled?: boolean }) {
  const secretHash = hashSecret(input.clientSecret);
  return prisma.ssoConfig.upsert({
    where: { provider: input.provider },
    update: { display_name: input.displayName, client_id: input.clientId, client_secret_hash: secretHash, scopes: input.scopes ?? ['openid', 'profile', 'email'], redirect_url: input.redirectUrl, is_enabled: input.isEnabled ?? false },
    create: { provider: input.provider, display_name: input.displayName, client_id: input.clientId, client_secret_hash: secretHash, scopes: input.scopes ?? ['openid', 'profile', 'email'], redirect_url: input.redirectUrl, is_enabled: input.isEnabled ?? false },
  });
}
export async function listSsoConfigs() { return prisma.ssoConfig.findMany({ select: { id: true, provider: true, display_name: true, client_id: true, scopes: true, redirect_url: true, is_enabled: true }, orderBy: { provider: 'asc' } }); }
export async function toggleSso(provider: string, enabled: boolean) { const cfg = await prisma.ssoConfig.findUnique({ where: { provider } }); if (!cfg) throw createError(404, 'NOT_FOUND', 'SSO config not found'); return prisma.ssoConfig.update({ where: { provider }, data: { is_enabled: enabled } }); }
