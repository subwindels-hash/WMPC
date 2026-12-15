import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { resolveAdminReadContext, resolveUserReadContext } from './admin.service.js';
import { sealWebhookSecret } from './secretsKeyManagement.service.js';
const prisma = new PrismaClient(prismaClientOptions());

// Session 15 — Step 141: Headless Commerce & Developer Platform.
// API keys (hashed, scoped) + webhook endpoints (HMAC-signed).

/** Generate an API key (wmck_ prefix + random). Pure (unit-tested shape). */
export function generateApiKey(): string { return `wmck_${crypto.randomBytes(24).toString('hex')}`; }
export function hashApiKey(key: string): string { return crypto.createHash('sha256').update(key).digest('hex'); }
export function apiKeyPrefix(key: string): string { return key.slice(0, 12); }

export async function createApiKey(userId: number, input: { name: string; scopes?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const rawKey = generateApiKey();
  return {
    apiKey: await prisma.apiKey.create({ data: withTenantId({ user_id: userId, name: input.name, key_hash: hashApiKey(rawKey), key_prefix: apiKeyPrefix(rawKey), scopes: input.scopes ?? [] }) }),
    rawKey, // returned ONCE to the caller
  };
  });}
export async function listApiKeys(userId: number) { return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => dbtx.apiKey.findMany({ where: { user_id: userId }, select: { id: true, name: true, key_prefix: true, scopes: true, environment: true, is_active: true, rate_limit_per_min: true, quota_per_day: true, rotated_at: true, last_used_at: true, created_at: true }, orderBy: { created_at: 'desc' } })); }
export async function revokeApiKey(userId: number, keyId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
  if (!key || key.user_id !== userId) throw createError(404, 'NOT_FOUND', 'API key not found');
  return prisma.apiKey.update({ where: { id: keyId }, data: { is_active: false } });
  });}
/** Verify an API key against the hash store. */
export async function verifyApiKey(rawKey: string) {
  // Credential lookup runs on an explicit service context: an API key is the
  // identity proof for an otherwise anonymous request, so the hash lookup must
  // see the row before any tenant is known (same principle as session-token
  // lookup). After this returns, the middleware re-enters the request under the
  // key's own tenant (see requireDeveloperApi).
  return withTenantContext({
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: 'SUPER_ADMIN',
    serviceIdentity: 'developerApi.auth',
    requestId: undefined,
  }, async (dbtx) => {
  const prisma = dbtx;

  const hash = hashApiKey(rawKey);
  const key = await prisma.apiKey.findUnique({ where: { key_hash: hash } });
  if (!key || !key.is_active) return null;
  await prisma.apiKey.update({ where: { id: key.id }, data: { last_used_at: new Date() } }).catch(() => undefined);
  return key;
  });}

// Webhooks
const MAX_WEBHOOK_ENDPOINTS = 10;

/** Public (secret-free) projection of a webhook endpoint. */
function webhookView(h: { id: number; url: string; events: string[]; is_active: boolean; created_at: Date }) {
  return { id: h.id, url: h.url, events: h.events, is_active: h.is_active, created_at: h.created_at };
}

async function auditWebhook(userId: number, action: string, endpointId: number, metadata: Record<string, unknown>) {
  const { auditApiAction } = await import('./giftCardPublicApi.service.js');
  await auditApiAction(userId, action, 'webhook_endpoint', endpointId, metadata);
}

/**
 * Register a webhook endpoint. The URL must be a public HTTPS destination
 * (SSRF guard) and events must be supported gift_card.* types ('*' = all).
 * The signing secret is returned ONCE and never listed again.
 */
export async function createWebhook(userId: number, input: { url: string; events?: string[] }) {
  const { assertWebhookUrl, normalizeWebhookEvents } = await import('./giftCardWebhook.service.js');
  const url = assertWebhookUrl(input.url);
  const events = normalizeWebhookEvents(input.events);
  const created = await withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
    const active = await dbtx.webhookEndpoint.count({ where: { user_id: userId, is_active: true } });
    if (active >= MAX_WEBHOOK_ENDPOINTS) throw createError(409, 'WEBHOOK_LIMIT_REACHED', `At most ${MAX_WEBHOOK_ENDPOINTS} active webhook endpoints per developer`);
    const secret = `whsec_${crypto.randomBytes(32).toString('hex')}`;
    const webhook = await dbtx.webhookEndpoint.create({ data: withTenantId({ user_id: userId, url, events, secret: sealWebhookSecret(secret) }) });
    return { webhook: webhookView(webhook), secret };
  });
  await auditWebhook(userId, 'webhook_endpoint_created', created.webhook.id, { url, events });
  return created;
}
export async function listWebhooks(userId: number) {
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) =>
    dbtx.webhookEndpoint.findMany({ where: { user_id: userId }, select: { id: true, url: true, events: true, is_active: true, created_at: true }, orderBy: { created_at: 'desc' } }));
}
/** Disable an endpoint immediately (pending deliveries are dead-lettered). */
export async function deleteWebhook(userId: number, endpointId: number) {
  const result = await withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
    const hook = await dbtx.webhookEndpoint.findUnique({ where: { id: endpointId } });
    if (!hook || hook.user_id !== userId) throw createError(404, 'NOT_FOUND', 'Webhook endpoint not found');
    const updated = await dbtx.webhookEndpoint.update({ where: { id: endpointId }, data: { is_active: false } });
    await dbtx.webhookDelivery.updateMany({ where: { endpoint_id: endpointId, status: { in: ['PENDING', 'FAILED'] } }, data: { status: 'DEAD', last_error: 'Endpoint disabled by developer', next_retry_at: null } });
    return webhookView(updated);
  });
  await auditWebhook(userId, 'webhook_endpoint_disabled', endpointId, {});
  return result;
}
/** Rotate the signing secret — the new secret is returned ONCE. */
export async function rotateWebhookSecret(userId: number, endpointId: number) {
  const result = await withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
    const hook = await dbtx.webhookEndpoint.findUnique({ where: { id: endpointId } });
    if (!hook || hook.user_id !== userId) throw createError(404, 'NOT_FOUND', 'Webhook endpoint not found');
    if (!hook.is_active) throw createError(409, 'WEBHOOK_DISABLED', 'A disabled endpoint cannot be rotated');
    const secret = `whsec_${crypto.randomBytes(32).toString('hex')}`;
    const updated = await dbtx.webhookEndpoint.update({ where: { id: endpointId }, data: { secret: sealWebhookSecret(secret) } });
    return { webhook: webhookView(updated), secret };
  });
  await auditWebhook(userId, 'webhook_secret_rotated', endpointId, {});
  return result;
}
/** Sign a webhook payload with HMAC-SHA256. Pure (unit-tested). */
export function signWebhook(payload: string, secret: string): string { return crypto.createHmac('sha256', secret).update(payload).digest('hex'); }

// ---- Enhanced: OAuth Apps, SDKs, Plugins, Extension Marketplace (Session 15 Batch 1) ----

export async function createOAuthApp(userId: number, input: { name: string; redirectUris: string[]; scopes?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const clientId = `wmpc_${crypto.randomBytes(16).toString('hex')}`;
  const clientSecret = crypto.randomBytes(32).toString('hex');
  const secretHash = hashApiKey(clientSecret);
  const app = await prisma.oAuthApp.create({ data: withTenantId({ user_id: userId, name: input.name, client_id: clientId, client_secret_hash: secretHash, redirect_uris: input.redirectUris, scopes: input.scopes ?? [] }) });
  return { app, clientSecret };
  });}

export async function listOAuthApps(userId: number) {
  return withTenantContext(await resolveUserReadContext(userId), (tx) =>
    tx.oAuthApp.findMany({ where: { user_id: userId }, select: { id: true, name: true, client_id: true, redirect_uris: true, scopes: true, is_active: true, created_at: true }, orderBy: { created_at: 'desc' } }),
  );
}

export async function listSdks() {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.developerSdk.findMany({ where: { is_active: true }, orderBy: { language: 'asc' } }),
  );
}

export async function createSdk(input: { language: string; version: string; downloadUrl?: string; docsUrl?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.developerSdk.create({ data: withTenantId({ language: input.language, version: input.version, download_url: input.downloadUrl, docs_url: input.docsUrl }) });
  });}

export async function listPlugins(type?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.plugin.findMany({ where: { is_active: true, ...(type ? { type } : {}) }, orderBy: { name: 'asc' } }),
  );
}

export async function createPlugin(input: { name: string; slug: string; type: string; config?: Record<string, unknown>; version?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('developerPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.plugin.create({ data: withTenantId({ name: input.name, slug: input.slug, type: input.type, config: (input.config ?? {}) as any, version: input.version ?? '1.0.0' }) });
  });}

export async function listExtensionMarketplace(type?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.extensionMarketplaceItem.findMany({ where: { is_active: true, ...(type ? { type } : {}) }, orderBy: { install_count: 'desc' }, take: 50 }),
  );
}

export function sdkLanguageValid(lang: string): boolean {
  return ['js', 'ts', 'php', 'python', 'java', '.net', 'cli'].includes(lang);
}
