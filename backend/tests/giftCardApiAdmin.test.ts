import { describe, expect, it } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  listDeveloperApps,
  setDeveloperApproval,
  configureApiKey,
  revokeKeyAsAdmin,
  apiUsageStats,
  listApiAudit,
} from '../src/services/giftCardApiAdmin.service.js';
import { createScopedApiKey, issueCard, redeemCardForApi } from '../src/services/giftCardPublicApi.service.js';

/**
 * Super Admin — Gift Card Public API program management.
 * Owned id range: 8693xx.
 */

const ADMIN = 869301;
const DEV = 869302;

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}
async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

describeDb('gift card API — super admin controls', () => {
  let keyId = 0;
  let rawKey = '';

  beforeAllDb(async () => {
    const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
    const roleId = (name: string) => roles.find((r) => r.name === name)?.id ?? roles[0]?.id;
    await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
      VALUES (${ADMIN}, 1, 'gcadmin-${ADMIN}@example.test', 'x', 'Api', 'Admin', ${roleId('SUPER_ADMIN')}, 'ACTIVE', true, NOW())
      ON CONFLICT (id) DO NOTHING`);
    await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
      VALUES (${DEV}, 1, 'gcadmin-dev-${DEV}@example.test', 'x', 'Api', 'Dev', ${roleId('CUSTOMER')}, 'ACTIVE', true, NOW())
      ON CONFLICT (id) DO NOTHING`);

    const created = await createScopedApiKey(DEV, { name: `admin-test-${uniq()}`, scopes: ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem'], environment: 'SANDBOX' });
    keyId = created.apiKey.id;
    rawKey = created.rawKey;
  });

  afterAllDb(async () => {
    await raw(`DELETE FROM api_idempotency_keys WHERE api_key_id = ${keyId}`).catch(() => undefined);
    await raw(`DELETE FROM gift_cards WHERE issuer_user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM api_keys WHERE user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM developer_accounts WHERE user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM users WHERE id IN (${ADMIN}, ${DEV})`).catch(() => undefined);
  });

  itDb('approves and revokes developer applications independently of sandbox', async () => {
    const approved = await setDeveloperApproval(ADMIN, DEV, true, 'integration review passed');
    expect(approved.approved_for_production).toBe(true);

    const apps = await listDeveloperApps({});
    const app = apps.find((a) => a.user_id === DEV);
    expect(app?.approved_for_production).toBe(true);
    // Keys are always masked in admin views.
    expect(JSON.stringify(app)).not.toMatch(/key_hash/);
    expect(app!.api_keys[0].key_prefix).toMatch(/^wmck_/);

    const revoked = await setDeveloperApproval(ADMIN, DEV, false, 'compliance hold');
    expect(revoked.approved_for_production).toBe(false);
  });

  itDb('configures scopes, quotas and rate limits per credential', async () => {
    const updated = await configureApiKey(ADMIN, keyId, {
      scopes: ['gift_cards:read'],
      rate_limit_per_min: 30,
      quota_per_day: 5000,
    });
    expect(updated.scopes).toEqual(['gift_cards:read']);
    expect(updated.rate_limit_per_min).toBe(30);
    expect(updated.quota_per_day).toBe(5000);

    await expect(configureApiKey(ADMIN, keyId, { scopes: ['gift_cards:steal'] })).rejects.toThrow(/scope/i);
    await expect(configureApiKey(ADMIN, keyId, { rate_limit_per_min: 0 })).rejects.toThrow(/rate/i);
  });

  itDb('revokes compromised credentials instantly (kill switch)', async () => {
    const result = await revokeKeyAsAdmin(ADMIN, keyId);
    expect(result.is_active).toBe(false);
    const apps = await listDeveloperApps({});
    const app = apps.find((a) => a.user_id === DEV);
    expect(app!.api_keys.find((k) => k.id === keyId)!.is_active).toBe(false);
  });

  itDb('reports usage statistics from real records only', async () => {
    // Generate real activity first.
    const card = await issueCard({ userId: DEV, apiKeyId: keyId, environment: 'SANDBOX', amount: 2000, currency: 'NGN' });
    await redeemCardForApi({ cardId: card.id, amount: 500, environment: 'SANDBOX', apiKeyId: keyId, actorUserId: DEV });

    const stats = await apiUsageStats();
    expect(stats.keys.total).toBeGreaterThan(0);
    expect(stats.cards_issued.by_environment.SANDBOX).toBeGreaterThanOrEqual(1);
    expect(stats.redemptions_7d.length).toBeGreaterThan(0);
    expect(stats.recent_security_events.length).toBeGreaterThan(0);
  });

  itDb('exposes the security + financial audit trail', async () => {
    const rows = await listApiAudit(50);
    expect(rows.length).toBeGreaterThan(0);
    const actions = new Set(rows.map((r) => r.action_type));
    expect(actions.has('api_key_created')).toBe(true);
    expect(actions.has('gift_card_api_issued')).toBe(true);
    expect(actions.has('developer_app_approved')).toBe(true);
    expect(actions.has('api_key_revoked_by_admin')).toBe(true);
  });
});
