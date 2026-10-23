// Live verification seed — creates a sandbox developer + API key and prints creds.
import jwt from 'jsonwebtoken';
import { runWithTenantContext, withTenantContext } from '../src/config/database.js';
import { createScopedApiKey, requestProductionAccess } from '../src/services/giftCardPublicApi.service.js';

const TEST_TENANT_CONTEXT = {
  tenantId: 1,
  userId: 1,
  platformRole: 'CUSTOMER',
  tenantRole: 'CUSTOMER',
  serviceIdentity: 'live.seed',
  requestId: 'live-seed',
};
const TEST_SUPER_CONTEXT = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: 'SUPER_ADMIN', serviceIdentity: 'live.seed', requestId: 'live-seed' };

const uid = `live-dev-${Date.now()}`;

async function raw(sql) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.$executeRawUnsafe(sql));
}
async function rawRows(sql) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.$queryRawUnsafe(sql));
}

const roles = await rawRows('SELECT id, name FROM roles');
const roleId = roles.find((r) => r.name === 'CUSTOMER')?.id ?? roles[0]?.id;
await raw(`INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
  VALUES (1, '${uid}@example.test', 'x', 'Live', 'Dev', ${roleId}, 'ACTIVE', true, NOW())`);
const users = await rawRows(`SELECT id FROM users WHERE email = '${uid}@example.test'`);
const userId = Number(users[0].id);

const result = await runWithTenantContext(TEST_TENANT_CONTEXT, async () => {
  const created = await createScopedApiKey(userId, {
    name: 'live-e2e',
    scopes: ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read'],
    environment: 'SANDBOX',
  });
  await requestProductionAccess(userId, { organizationName: 'Live Test Integrations' });
  return created;
});

const token = jwt.sign({ sub: String(userId) }, process.env.JWT_ACCESS_SECRET, {
  algorithm: 'HS256', issuer: 'wmpc', audience: 'wmpc-api', expiresIn: '30m',
});
console.log(JSON.stringify({ userId, rawKey: result.rawKey, keyId: result.apiKey.id, token }));
process.exit(0);
