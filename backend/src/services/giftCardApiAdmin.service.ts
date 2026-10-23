// ============================================================
// Super Admin — Gift Card Public API management.
//
// Governance controls for external developer integrations:
//   * approve / revoke developer applications (production gate)
//   * enable / disable API credentials instantly
//   * configure scopes, per-key rate limits, daily quotas
//   * API health / usage / error statistics (from real records only)
//   * revoke compromised credentials (audit-logged)
//   * review security + financial audit trails
//   * sandbox and production access managed independently
//
// Secrets are NEVER returned here — only prefixes and metadata.
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { revokeScopedApiKey } from './giftCardPublicApi.service.js';

const ALLOWED_SCOPES = new Set(['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read']);

function maskedKey(k: {
  id: number; user_id: number; name: string; key_prefix: string; scopes: string[];
  environment: string; is_active: boolean; rate_limit_per_min: number | null; quota_per_day: number | null;
  rotated_at: Date | null; last_used_at: Date | null; created_at: Date;
}) {
  return {
    id: k.id,
    user_id: k.user_id,
    name: k.name,
    key_prefix: k.key_prefix,
    scopes: k.scopes,
    environment: k.environment,
    is_active: k.is_active,
    rate_limit_per_min: k.rate_limit_per_min,
    quota_per_day: k.quota_per_day,
    rotated_at: k.rotated_at?.toISOString() ?? null,
    last_used_at: k.last_used_at?.toISOString() ?? null,
    created_at: k.created_at.toISOString(),
  };
}

/** Developer applications with their credentials (masked) and webhooks. */
export async function listDeveloperApps(filter: { environment?: 'SANDBOX' | 'PRODUCTION'; approved?: boolean } = {}) {
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const accounts = await db.developerAccount.findMany({ orderBy: { created_at: 'desc' }, take: 200 });
    const userIds = accounts.map((a) => a.user_id);
    const keys = await db.apiKey.findMany({
      where: {
        ...(userIds.length ? { user_id: { in: userIds } } : {}),
        ...(filter.environment ? { environment: filter.environment } : {}),
      },
      orderBy: { created_at: 'desc' },
    });
    const hooks = await db.webhookEndpoint.findMany({ where: { user_id: { in: userIds } } });

    return accounts
      .filter((a) => filter.approved === undefined || a.verified === filter.approved)
      .map((a) => ({
        user_id: a.user_id,
        organization_name: a.organization_name,
        approved_for_production: a.verified,
        created_at: a.created_at.toISOString(),
        api_keys: keys.filter((k) => k.user_id === a.user_id).map(maskedKey),
        webhooks: hooks.filter((h) => h.user_id === a.user_id).map((h) => ({ id: h.id, url: h.url, events: h.events, is_active: h.is_active })),
      }));
  });
}

/** Approve or revoke a developer application's production access. */
export async function setDeveloperApproval(adminId: number, userId: number, approved: boolean, reason?: string) {
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const account = await db.developerAccount.upsert({
      where: { user_id: userId },
      create: withTenantId({ user_id: userId, verified: approved }),
      update: { verified: approved },
    });
    await db.auditLog.create({
      data: withTenantId({
        user_id: adminId,
        role: 'SUPER_ADMIN',
        action_type: approved ? 'developer_app_approved' : 'developer_app_revoked',
        entity_type: 'developer_account',
        entity_id: account.id,
        metadata: { target_user_id: userId, approved, reason: reason ?? null } as Prisma.InputJsonValue,
      }),
    });
    return { user_id: userId, approved_for_production: account.verified };
  });
}

/**
 * Configure an API credential: enable/disable, scopes, rate limit, quota.
 * Passing is_active=false is the instant kill switch for compromised keys.
 */
export async function configureApiKey(adminId: number, keyId: number, input: {
  is_active?: boolean;
  scopes?: string[];
  rate_limit_per_min?: number | null;
  quota_per_day?: number | null;
}) {
  if (input.scopes) {
    const bad = input.scopes.filter((s) => !ALLOWED_SCOPES.has(s));
    if (bad.length) throw createError(400, 'INVALID_SCOPE', `Unknown scope(s): ${bad.join(', ')}`);
  }
  if (input.rate_limit_per_min != null && (!Number.isInteger(input.rate_limit_per_min) || input.rate_limit_per_min < 1 || input.rate_limit_per_min > 10_000)) {
    throw createError(400, 'INVALID_RATE_LIMIT', 'rate_limit_per_min must be 1–10000');
  }
  if (input.quota_per_day != null && (!Number.isInteger(input.quota_per_day) || input.quota_per_day < 1)) {
    throw createError(400, 'INVALID_QUOTA', 'quota_per_day must be a positive integer');
  }
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const key = await db.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw createError(404, 'NOT_FOUND', 'API key not found');
    const updated = await db.apiKey.update({
      where: { id: keyId },
      data: {
        ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
        ...(input.scopes ? { scopes: input.scopes } : {}),
        ...(input.rate_limit_per_min !== undefined ? { rate_limit_per_min: input.rate_limit_per_min } : {}),
        ...(input.quota_per_day !== undefined ? { quota_per_day: input.quota_per_day } : {}),
      },
    });
    await db.auditLog.create({
      data: withTenantId({
        user_id: adminId,
        role: 'SUPER_ADMIN',
        action_type: 'api_key_configured_by_admin',
        entity_type: 'api_key',
        entity_id: keyId,
        metadata: { key_prefix: key.key_prefix, changes: input as Prisma.InputJsonValue },
      }),
    });
    return maskedKey(updated as never);
  });
}

/** Revoke a compromised credential instantly (audit-logged). */
export async function revokeKeyAsAdmin(adminId: number, keyId: number) {
  return revokeScopedApiKey(adminId, keyId, { admin: true });
}

/** API health + usage statistics computed from real records (no mock data). */
export async function apiUsageStats() {
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [keysByEnv, keysActive, cardsByEnv, recentRedemptions, webhookHealth, recentSecurity, idempotencyOpen] = await Promise.all([
      db.apiKey.groupBy({ by: ['environment'], _count: { _all: true } }),
      db.apiKey.count({ where: { is_active: true } }),
      db.giftCard.groupBy({ by: ['environment'], _count: { _all: true } }),
      db.giftCardRedemption.groupBy({
        by: ['status'],
        where: { created_at: { gte: weekAgo } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      db.webhookDelivery.groupBy({ by: ['status'], _count: { _all: true } }),
      db.auditLog.findMany({
        where: { created_at: { gte: weekAgo }, OR: [{ action_type: { startsWith: 'api_key_' } }, { action_type: { startsWith: 'gift_card_api_' } }, { action_type: { startsWith: 'developer_app_' } }] },
        orderBy: { created_at: 'desc' },
        take: 50,
        select: { id: true, user_id: true, action_type: true, entity_type: true, entity_id: true, created_at: true },
      }),
      db.apiIdempotencyKey.count({ where: { created_at: { gte: dayAgo } } }),
    ]);

    return {
      keys: {
        total: keysByEnv.reduce((sum, row) => sum + row._count._all, 0),
        active: keysActive,
        by_environment: Object.fromEntries(keysByEnv.map((row) => [row.environment, row._count._all])),
      },
      cards_issued: {
        by_environment: Object.fromEntries(cardsByEnv.map((row) => [row.environment, row._count._all])),
      },
      redemptions_7d: recentRedemptions.map((row) => ({ status: row.status, count: row._count._all, total_amount: Number(row._sum.amount ?? 0) })),
      webhook_deliveries: Object.fromEntries(webhookHealth.map((row) => [row.status, row._count._all])),
      idempotency_keys_24h: idempotencyOpen,
      recent_security_events: recentSecurity.map((e) => ({ ...e, created_at: e.created_at.toISOString() })),
    };
  });
}

/** Security + financial audit trail for API activity. */
export async function listApiAudit(limit = 100) {
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const rows = await db.auditLog.findMany({
      where: {
        OR: [
          { action_type: { startsWith: 'api_key_' } },
          { action_type: { startsWith: 'gift_card_api_' } },
          { action_type: { startsWith: 'developer_app_' } },
          { role: 'DEVELOPER_API' },
        ],
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
    return rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() }));
  });
}
