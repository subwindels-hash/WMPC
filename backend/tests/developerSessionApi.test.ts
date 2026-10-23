import { describe, expect, it } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  requestProductionAccess,
  getDeveloperMe,
  getDeveloperUsage,
  createScopedApiKey,
} from '../src/services/giftCardPublicApi.service.js';

/**
 * Developer session service — production access requests + usage view
 * (Developer Portal session endpoints). Owned id range: 8694xx.
 */

const DEV = 869401;

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}
async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

describeDb('developer session service (developer portal)', () => {
  beforeAllDb(async () => {
    const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
    const roleId = (name: string) => roles.find((r) => r.name === name)?.id ?? roles[0]?.id;
    await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
      VALUES (${DEV}, 1, 'devsession-${DEV}@example.test', 'x', 'Dev', 'Session', ${roleId('CUSTOMER')}, 'ACTIVE', true, NOW())
      ON CONFLICT (id) DO NOTHING`);
  });

  afterAllDb(async () => {
    await raw(`DELETE FROM api_idempotency_keys WHERE api_key_id IN (SELECT id FROM api_keys WHERE user_id = ${DEV})`).catch(() => undefined);
    await raw(`DELETE FROM api_keys WHERE user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM developer_accounts WHERE user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM audit_logs WHERE user_id = ${DEV}`).catch(() => undefined);
    await raw(`DELETE FROM users WHERE id = ${DEV}`).catch(() => undefined);
  });

  itDb('records a production access request and returns it on the developer profile', async () => {
    const requested = await requestProductionAccess(DEV, { organizationName: `Org ${uniq()}` });
    expect(requested.approved_for_production).toBe(false);
    expect(requested.production_access_requested_at).toBeTruthy();

    const me = await getDeveloperMe(DEV);
    expect(me.approved_for_production).toBe(false);
    expect(me.production_access_requested_at).toBeTruthy();

    const audits = await rawRows<{ id: number }>(
      `SELECT id FROM audit_logs WHERE user_id = ${DEV} AND action_type = 'production_access_requested'`,
    );
    expect(audits.length).toBeGreaterThan(0);
  });

  itDb('reports real usage and never leaks secrets', async () => {
    const created = await createScopedApiKey(DEV, { name: `usage-${uniq()}`, scopes: ['gift_cards:read'], environment: 'SANDBOX' });
    expect(created.rawKey).toMatch(/^wmck_[0-9a-f]{48}$/);
    expect(JSON.stringify(created)).not.toMatch(/key_hash/);

    const usage = await getDeveloperUsage(DEV);
    expect(usage.api_keys.length).toBeGreaterThan(0);
    expect(usage.api_keys[0].key_prefix).toMatch(/^wmck_[0-9a-f]{7,8}$/);
    expect(JSON.stringify(usage)).not.toMatch(/key_hash|wmck_[0-9a-f]{16,}/);
    expect(Array.isArray(usage.redemptions_7d)).toBe(true);
    expect(Array.isArray(usage.recent_activity)).toBe(true);
  });
});
