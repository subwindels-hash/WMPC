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
import { revokeScopedApiKey, DEVELOPER_SCOPES } from './giftCardPublicApi.service.js';

const ALLOWED_SCOPES = new Set<string>(DEVELOPER_SCOPES);
const SUPPORTED_CURRENCIES = new Set(['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR']);

function governanceView(a: {
  verified: boolean; api_access_enabled: boolean; sandbox_access_enabled: boolean; production_issuance_enabled: boolean;
  max_issue_amount: Prisma.Decimal | null; daily_issue_limit: Prisma.Decimal | null; allowed_currencies: string[];
  production_access_requested_at: Date | null;
}) {
  return {
    approved_for_production: a.verified,
    production_access_requested_at: a.production_access_requested_at?.toISOString() ?? null,
    api_access_enabled: a.api_access_enabled,
    sandbox_access_enabled: a.sandbox_access_enabled,
    production_issuance_enabled: a.production_issuance_enabled,
    max_issue_amount: a.max_issue_amount == null ? null : Number(a.max_issue_amount),
    daily_issue_limit: a.daily_issue_limit == null ? null : Number(a.daily_issue_limit),
    allowed_currencies: a.allowed_currencies,
  };
}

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
        ...governanceView(a),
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
 * Account-level governance: kill switches (all API access / sandbox only),
 * production issuance (wallet-funded; OFF by default), issuance limits and
 * allowed currencies. Sandbox and production are managed independently.
 */
export async function configureDeveloperAccount(adminId: number, adminRole: string, userId: number, input: {
  api_access_enabled?: boolean;
  sandbox_access_enabled?: boolean;
  production_issuance_enabled?: boolean;
  max_issue_amount?: number | null;
  daily_issue_limit?: number | null;
  allowed_currencies?: string[];
  reason?: string;
}) {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw createError(400, 'INVALID_USER_ID', 'userId must be a positive integer');
  for (const field of ['max_issue_amount', 'daily_issue_limit'] as const) {
    const value = input[field];
    if (value != null && (!Number.isFinite(value) || value <= 0 || value > 10_000_000)) {
      throw createError(400, 'INVALID_LIMIT', `${field} must be between 0 and 10,000,000`);
    }
  }
  if (input.allowed_currencies) {
    const list = [...new Set(input.allowed_currencies.map((c) => c.toUpperCase()))];
    const bad = list.filter((c) => !SUPPORTED_CURRENCIES.has(c));
    if (!list.length || bad.length) throw createError(400, 'INVALID_CURRENCY', `allowed_currencies must be a non-empty subset of ${[...SUPPORTED_CURRENCIES].join(', ')}`);
    input.allowed_currencies = list;
  }
  return withTenantContext(getServiceContext('giftCardApiAdmin'), async (db) => {
    const existing = await db.developerAccount.findUnique({ where: { user_id: userId } });
    if (!existing) throw createError(404, 'NOT_FOUND', 'Developer account not found');
    const data: Prisma.DeveloperAccountUpdateInput = {
      ...(input.api_access_enabled !== undefined ? { api_access_enabled: input.api_access_enabled } : {}),
      ...(input.sandbox_access_enabled !== undefined ? { sandbox_access_enabled: input.sandbox_access_enabled } : {}),
      ...(input.production_issuance_enabled !== undefined ? { production_issuance_enabled: input.production_issuance_enabled } : {}),
      ...(input.max_issue_amount !== undefined ? { max_issue_amount: input.max_issue_amount } : {}),
      ...(input.daily_issue_limit !== undefined ? { daily_issue_limit: input.daily_issue_limit } : {}),
      ...(input.allowed_currencies ? { allowed_currencies: input.allowed_currencies } : {}),
    };
    const updated = await db.developerAccount.update({ where: { user_id: userId }, data });
    const { reason, ...changes } = input;
    await db.auditLog.create({
      data: withTenantId({
        user_id: adminId,
        role: adminRole,
        action_type: 'developer_app_configured',
        entity_type: 'developer_account',
        entity_id: updated.id,
        metadata: { target_user_id: userId, changes, reason: reason ?? null, before: governanceView(existing) } as Prisma.InputJsonValue,
      }),
    });
    return { user_id: userId, ...governanceView(updated) };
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
    const securityCounts = await db.auditLog.groupBy({
      by: ['action_type'],
      where: {
        created_at: { gte: weekAgo },
        action_type: { in: ['api_key_auth_failed', 'api_key_scope_denied', 'api_key_production_denied', 'api_key_access_disabled', 'gift_card_api_code_lookup_failed', 'gift_card_api_redeem_denied', 'api_key_revoked', 'api_key_revoked_by_admin'] },
      },
      _count: { _all: true },
    });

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
      security_event_counts_7d: Object.fromEntries(securityCounts.map((row) => [row.action_type, row._count._all])),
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
