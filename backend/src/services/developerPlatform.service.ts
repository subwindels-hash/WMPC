import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 15 — Step 141: Headless Commerce & Developer Platform.
// API keys (hashed, scoped) + webhook endpoints (HMAC-signed).

/** Generate an API key (wmck_ prefix + random). Pure (unit-tested shape). */
export function generateApiKey(): string { return `wmck_${crypto.randomBytes(24).toString('hex')}`; }
export function hashApiKey(key: string): string { return crypto.createHash('sha256').update(key).digest('hex'); }
export function apiKeyPrefix(key: string): string { return key.slice(0, 12); }

export async function createApiKey(userId: number, input: { name: string; scopes?: string[] }) {
  const rawKey = generateApiKey();
  return {
    apiKey: await prisma.apiKey.create({ data: { user_id: userId, name: input.name, key_hash: hashApiKey(rawKey), key_prefix: apiKeyPrefix(rawKey), scopes: input.scopes ?? [] } }),
    rawKey, // returned ONCE to the caller
  };
}
export async function listApiKeys(userId: number) { return prisma.apiKey.findMany({ where: { user_id: userId }, select: { id: true, name: true, key_prefix: true, scopes: true, is_active: true, last_used_at: true, created_at: true }, orderBy: { created_at: 'desc' } }); }
export async function revokeApiKey(userId: number, keyId: number) {
  const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
  if (!key || key.user_id !== userId) throw createError(404, 'NOT_FOUND', 'API key not found');
  return prisma.apiKey.update({ where: { id: keyId }, data: { is_active: false } });
}
/** Verify an API key against the hash store. */
export async function verifyApiKey(rawKey: string) {
  const hash = hashApiKey(rawKey);
  const key = await prisma.apiKey.findUnique({ where: { key_hash: hash } });
  if (!key || !key.is_active) return null;
  await prisma.apiKey.update({ where: { id: key.id }, data: { last_used_at: new Date() } }).catch(() => undefined);
  return key;
}

// Webhooks
export async function createWebhook(userId: number, input: { url: string; events?: string[] }) {
  const secret = crypto.randomBytes(32).toString('hex');
  return { webhook: await prisma.webhookEndpoint.create({ data: { user_id: userId, url: input.url, events: input.events ?? [], secret } }), secret };
}
export async function listWebhooks(userId: number) { return prisma.webhookEndpoint.findMany({ where: { user_id: userId }, select: { id: true, url: true, events: true, is_active: true, created_at: true }, orderBy: { created_at: 'desc' } }); }
/** Sign a webhook payload with HMAC-SHA256. Pure (unit-tested). */
export function signWebhook(payload: string, secret: string): string { return crypto.createHmac('sha256', secret).update(payload).digest('hex'); }
