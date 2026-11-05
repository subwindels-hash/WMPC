import http from 'node:http';
import express from 'express';
import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, TEST_SUPER_CONTEXT } from './dbGate.js';
import { runWithTenantContext, withTenantContext } from '../src/config/database.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';
import { smsRoutes, smsDeveloperRoutes } from '../src/routes/sms.routes.js';
import { createScopedApiKey, revokeScopedApiKey } from '../src/services/giftCardPublicApi.service.js';

// Local HTTP and real PostgreSQL; no provider/network SMS.
const CUSTOMER = 875201, OTHER = 875202, ADMIN = 875203, SUPER = 875204, TENANT_OTHER = 875205, TENANT_ADMIN = 875206, NULL_ADMIN = 875207;
const ids = [CUSTOMER, OTHER, ADMIN, SUPER, TENANT_OTHER, TENANT_ADMIN, NULL_ADMIN];
let server: http.Server;
let base = '', customerToken = '', otherToken = '', adminToken = '', superToken = '', tenantOtherToken = '', tenantAdminToken = '', nullAdminToken = '';
let sandboxRead = '', sandboxWrite = '', prodRead = '', prodWrite = '', prodReadId = 0;
let ownsFixtures = false;
const context = { tenantId: 1, userId: CUSTOMER, platformRole: 'CUSTOMER', tenantRole: 'CUSTOMER', serviceIdentity: 'sms.http-test', requestId: undefined };
async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.smsMessage.deleteMany({ where: { user_id: { in: ids } } });
    await tx.smsCampaign.deleteMany({ where: { user_id: { in: ids } } });
    await tx.smsPriceRule.deleteMany({ where: { provider: { code: 'SMS_HTTP_FIXTURE' } } });
    await tx.smsProviderConfig.deleteMany({ where: { code: 'SMS_HTTP_FIXTURE' } });
    await tx.smsAccount.deleteMany({ where: { user_id: { in: ids } } });
    await tx.smsSenderId.deleteMany({ where: { user_id: { in: ids } } });
    await tx.apiKey.deleteMany({ where: { user_id: { in: ids } } });
    await tx.developerAccount.deleteMany({ where: { user_id: { in: ids } } });
    await tx.user.deleteMany({ where: { id: { in: ids } } });
  });
}
async function setup() {
  const existing = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.user.findMany({ where: { id: { in: ids } }, select: { email: true } }));
  if (existing.some((user) => !user.email.startsWith('sms-http-87520'))) throw new Error('SMS HTTP test fixture-ID collision');
  ownsFixtures = true; await cleanup();
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    for (const [id, role, tenant] of [[CUSTOMER, 'CUSTOMER', 1], [OTHER, 'CUSTOMER', 1], [ADMIN, 'ADMIN', 1], [SUPER, 'SUPER_ADMIN', 1], [TENANT_OTHER, 'CUSTOMER', 2], [TENANT_ADMIN, 'ADMIN', 2], [NULL_ADMIN, 'ADMIN', null]] as const) {
      await tx.$executeRaw`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, created_at, updated_at)
        VALUES (${id}, ${tenant}, ${`sms-http-${id}@example.test`}, 'x', 'HTTP', 'Test', (SELECT id FROM roles WHERE name = ${role} LIMIT 1), 'ACTIVE', true, now(), now())`;
    }
  });
  const token = (id: number, roleName: string) => signAccessToken({ tokenVersion: 0, userId: id, email: `sms-http-${id}@example.test`, roleId: 1, roleName });
  customerToken = token(CUSTOMER, 'CUSTOMER'); otherToken = token(OTHER, 'CUSTOMER'); adminToken = token(ADMIN, 'ADMIN'); superToken = token(SUPER, 'SUPER_ADMIN');
  tenantOtherToken = token(TENANT_OTHER, 'CUSTOMER'); tenantAdminToken = token(TENANT_ADMIN, 'ADMIN'); nullAdminToken = token(NULL_ADMIN, 'ADMIN');
  const keys = await runWithTenantContext(context, async () => ({
    a: await createScopedApiKey(CUSTOMER, { name: 'sandbox read', scopes: ['sms:read'], environment: 'SANDBOX' }),
    b: await createScopedApiKey(CUSTOMER, { name: 'sandbox write', scopes: ['sms:write'], environment: 'SANDBOX' }),
    c: await createScopedApiKey(CUSTOMER, { name: 'production read', scopes: ['sms:read'], environment: 'PRODUCTION' }),
    d: await createScopedApiKey(CUSTOMER, { name: 'production write', scopes: ['sms:write'], environment: 'PRODUCTION' }),
  }));
  sandboxRead = keys.a.rawKey; sandboxWrite = keys.b.rawKey; prodRead = keys.c.rawKey; prodWrite = keys.d.rawKey; prodReadId = keys.c.apiKey.id;
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.developerAccount.update({ where: { user_id: CUSTOMER }, data: { verified: true } }));
  const app = express(); app.use(express.json()); app.use('/api/v1/sms', smsRoutes); app.use('/api/v1/sms-api', smsDeveloperRoutes); app.use(globalErrorHandler);
  server = app.listen(0, '127.0.0.1'); await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}
async function call(path: string, token?: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, headers: response.headers, body: await response.json() as { success: boolean; data?: any; error?: { code: string } } };
}
describeDb('SMS HTTP authorization, scopes and sandbox isolation', () => {
  beforeAllDb(setup, 120000);
  afterAllDb(async () => { if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); if (ownsFixtures) await cleanup(); }, 60000);
  itDb('enforces authentication and keeps provider settings super-admin-only', async () => {
    expect((await call('/api/v1/sms/account')).status).toBe(401);
    expect((await call('/api/v1/sms/admin/provider', customerToken)).status).toBe(403);
    const forgedRoleToken = signAccessToken({ tokenVersion: 0, userId: CUSTOMER, email: 'ignored@example.test', roleId: 1, roleName: 'SUPER_ADMIN' });
    expect((await call('/api/v1/sms/admin/provider', forgedRoleToken)).status).toBe(403);
    expect((await call('/api/v1/sms/admin/accounts', nullAdminToken)).body.error?.code).toBe('SMS_ADMIN_TENANT_REQUIRED');
    expect((await call('/api/v1/sms/admin/provider', adminToken)).status).toBe(403);
    expect((await call('/api/v1/sms/admin/finance-estimate', customerToken)).status).toBe(403);
    expect((await call('/api/v1/sms/admin/finance-estimate', adminToken)).status).toBe(403);
    const estimate = await call('/api/v1/sms/admin/finance-estimate', superToken);
    expect(estimate.status).toBe(200); expect(estimate.body.data.actualGrossMarginKobo).toBeNull();
    expect((await call('/api/v1/sms/admin/accounts', adminToken)).status).toBe(200);
    const provider = await call('/api/v1/sms/admin/provider', superToken);
    expect(provider.status).toBe(200); expect(JSON.stringify(provider.body)).not.toMatch(/encrypted_value|secret_key_ref/i);
    expect(provider.body.data.apiKey).toBeUndefined();
  });
  itDb('requires staff approval and isolates users within the same tenant', async () => {
    expect((await call('/api/v1/sms/account', customerToken)).body.data.status).toBe('NOT_REQUESTED');
    expect((await call('/api/v1/sms/account', customerToken, 'POST')).body.data.status).toBe('PENDING');
    const accounts = await call('/api/v1/sms/admin/accounts', adminToken);
    const account = accounts.body.data.find((entry: { user_id: number }) => entry.user_id === CUSTOMER);
    expect(account).toBeTruthy();
    expect((await call(`/api/v1/sms/admin/accounts/${account.id}/review`, customerToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' })).status).toBe(403);
    expect((await call(`/api/v1/sms/admin/accounts/${account.id}/review`, adminToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' })).status).toBe(200);
    expect((await call('/api/v1/sms/account', customerToken)).body.data.status).toBe('APPROVED');
    expect((await call('/api/v1/sms/sender-ids', customerToken, 'POST', { name: 'TestBrand' })).status).toBe(201);
    expect((await call('/api/v1/sms/sender-ids', otherToken)).body.data).toEqual([]);
    await call('/api/v1/sms/account', superToken, 'POST');
    const ownAccount = (await call('/api/v1/sms/admin/accounts', superToken)).body.data.find((entry: { user_id: number }) => entry.user_id === SUPER);
    const selfReview = await call(`/api/v1/sms/admin/accounts/${ownAccount.id}/review`, superToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' });
    expect(selfReview.status).toBe(403); expect(selfReview.body.error?.code).toBe('SMS_SELF_APPROVAL_FORBIDDEN');
  });
  itDb('restricts SMS administration and reviews to an ordinary admin’s own tenant', async () => {
    await call('/api/v1/sms/account', tenantOtherToken, 'POST');
    const sender = await call('/api/v1/sms/sender-ids', tenantOtherToken, 'POST', { name: 'OtherBrand' });
    expect(sender.status).toBe(201);
    const allAccounts = (await call('/api/v1/sms/admin/accounts', superToken)).body.data;
    const otherAccount = allAccounts.find((entry: { user_id: number }) => entry.user_id === TENANT_OTHER);
    expect(otherAccount).toBeTruthy();
    const adminOneAccounts = (await call('/api/v1/sms/admin/accounts', adminToken)).body.data;
    const adminTwoAccounts = (await call('/api/v1/sms/admin/accounts', tenantAdminToken)).body.data;
    expect(adminOneAccounts.some((entry: { user_id: number }) => entry.user_id === TENANT_OTHER)).toBe(false);
    const spoofed = await call('/api/v1/sms/admin/accounts', adminToken, 'GET', undefined, { 'X-Tenant-ID': '2' });
    expect(spoofed.body.data.some((entry: { user_id: number }) => entry.user_id === TENANT_OTHER)).toBe(false);
    expect(adminTwoAccounts.some((entry: { user_id: number }) => entry.user_id === CUSTOMER)).toBe(false);
    expect(adminTwoAccounts.some((entry: { user_id: number }) => entry.user_id === TENANT_OTHER)).toBe(true);
    const adminOneSenders = (await call('/api/v1/sms/admin/sender-ids', adminToken)).body.data;
    expect(adminOneSenders.some((entry: { id: number }) => entry.id === sender.body.data.id)).toBe(false);
    expect((await call(`/api/v1/sms/admin/accounts/${otherAccount.id}/review`, adminToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' })).status).toBe(404);
    expect((await call(`/api/v1/sms/admin/sender-ids/${sender.body.data.id}/review`, adminToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' })).status).toBe(404);
    expect((await call(`/api/v1/sms/admin/accounts/${otherAccount.id}/review`, tenantAdminToken, 'POST', { status: 'APPROVED', evidence: 'verified business case' })).status).toBe(200);
  });

  itDb('scopes operations and uncertain-submission recovery to the caller', async () => {
    const fixture = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const provider = await tx.smsProviderConfig.create({ data: { code: 'SMS_HTTP_FIXTURE', api_url: 'https://fixture.invalid', is_enabled: false } });
      const price = await tx.smsPriceRule.create({ data: { provider_id: provider.id, message_type: 'TRANSACTIONAL', min_monthly_segments: 0,
        retail_kobo: 500, wholesale_kobo: 200, cost_reference: 'isolated test quote', created_by: SUPER } });
      const ids: number[] = [];
      for (const [owner, tenant, key] of [[CUSTOMER, 1, 'http-sms-key-tenant-1'], [TENANT_OTHER, 2, 'http-sms-key-tenant-2']] as const) {
        const sender = await tx.smsSenderId.findFirstOrThrow({ where: { user_id: owner } });
        const campaign = await tx.smsCampaign.create({ data: { tenant_id: tenant, user_id: owner, sender_id: sender.id, provider_id: provider.id,
          idempotency_key: key, request_hash: 'fixture', encrypted_body: 'not-real-content', message_type: 'TRANSACTIONAL', encoding: 'GSM-7',
          segments: 1, recipient_count: 1, billable_segments: 1, retail_kobo: 500, wholesale_kobo: 200, total_kobo: 500,
          price_rule_id: price.id, scheduled_at: new Date() } });
        await tx.smsMessage.create({ data: { tenant_id: tenant, user_id: owner, campaign_id: campaign.id, recipient: '+2348012345678',
          status: 'UNKNOWN', retail_kobo: 500, provider_reference: `SMSHTTP${owner}` } });
        ids.push(campaign.id);
      }
      return ids;
    });
    const issuesOne = (await call('/api/v1/sms/admin/issues', adminToken)).body.data;
    const issuesTwo = (await call('/api/v1/sms/admin/issues', tenantAdminToken)).body.data;
    expect(issuesOne.map((issue: { campaign_id: number }) => issue.campaign_id)).toEqual([fixture[0]]);
    expect(issuesTwo.map((issue: { campaign_id: number }) => issue.campaign_id)).toEqual([fixture[1]]);
    const opsOne = (await call('/api/v1/sms/admin/operations', adminToken)).body.data;
    const opsTwo = (await call('/api/v1/sms/admin/operations', tenantAdminToken)).body.data;
    const opsAll = (await call('/api/v1/sms/admin/operations', superToken)).body.data;
    expect(opsOne.statuses).toEqual([{ status: 'UNKNOWN', count: 1, reservedKobo: 500 }]);
    expect(opsTwo.statuses).toEqual([{ status: 'UNKNOWN', count: 1, reservedKobo: 500 }]);
    expect(opsAll.statuses).toEqual([{ status: 'UNKNOWN', count: 2, reservedKobo: 1000 }]);
    const headers = { 'Idempotency-Key': 'http-sms-key-tenant-1' };
    const recovered = await call('/api/v1/sms/campaigns/lookup', customerToken, 'GET', undefined, headers);
    expect(recovered.status).toBe(200); expect(recovered.headers.get('cache-control')).toBe('no-store');
    expect(recovered.body.data).toMatchObject({ found: true, id: fixture[0], totalKobo: 500 });
    expect((await call('/api/v1/sms/campaigns/lookup', tenantOtherToken, 'GET', undefined, headers)).body.data).toEqual({ found: false });
    expect((await call('/api/v1/sms-api/campaigns/lookup', prodRead, 'GET', undefined, headers)).body.data).toMatchObject({ found: true, id: fixture[0] });
    expect((await call('/api/v1/sms-api/campaigns/lookup', sandboxRead, 'GET', undefined, headers)).body.error?.code).toBe('SMS_SANDBOX_NO_DELIVERY');
    expect((await call('/api/v1/sms-api/campaigns/lookup', prodWrite, 'GET', undefined, headers)).body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect((await call('/api/v1/sms/campaigns/lookup', customerToken)).body.error?.code).toBe('SMS_IDEMPOTENCY_REQUIRED');
  });

  itDb('returns validation-only sandbox results and prevents access to production', async () => {
    const validation = await call('/api/v1/sms-api/sandbox/validate', sandboxRead, 'POST', { body: 'Hello', recipients: ['08012345678'] });
    expect(validation.status).toBe(200); expect(validation.body.data).toMatchObject({ submitted: false, deliveryStatus: 'NOT_SENT', totalSegments: 1 });
    expect((await call('/api/v1/sms-api/balance', sandboxRead)).body.error?.code).toBe('SMS_SANDBOX_NO_DELIVERY');
    expect((await call('/api/v1/sms-api/messages', sandboxWrite, 'POST', {})).body.error?.code).toBe('SMS_SANDBOX_NO_DELIVERY');
    expect((await call('/api/v1/sms-api/messages', sandboxRead, 'POST', {})).body.error?.code).toBe('INSUFFICIENT_SCOPE');
  });
  itDb('enforces production least-privilege scopes and instant key revocation', async () => {
    expect((await call('/api/v1/sms-api/quote', prodWrite, 'POST', {})).body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect((await call('/api/v1/sms-api/messages', prodRead, 'POST', {})).body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect((await call('/api/v1/sms-api/balance', prodRead)).status).toBe(200);
    await runWithTenantContext(context, () => revokeScopedApiKey(CUSTOMER, prodReadId));
    expect((await call('/api/v1/sms-api/balance', prodRead)).status).toBe(401);
  });
});
