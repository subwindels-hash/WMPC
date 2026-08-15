import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { giftCardMerchantAuthMiddleware, type GiftCardMerchantPrincipal } from '../src/middleware/giftCardMerchantAuth.middleware.js';
import { signMerchantRequest } from '../src/services/giftCardMerchantApi.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Merchant API authentication: client credentials, environment gating,
// request signing and rate limiting — §16/§24 of the external merchant spec.
// ---------------------------------------------------------------------------

const MID = 710001;
const CLIENT_ID = `wmpc_mct_${uniq()}`;
const CLIENT_SECRET = `wmpc_sec_${uniq()}`;

function mockReq(headers: Record<string, string>, body?: unknown) {
  return {
    headers,
    body: body ?? {},
    method: 'POST',
    originalUrl: '/api/v1/gift-cards/payments/authorize',
    ip: '203.0.113.7',
  } as unknown as Parameters<typeof giftCardMerchantAuthMiddleware>[0];
}

function mockRes() {
  const state = { status: 0, payload: null as unknown };
  const res = {
    status(s: number) { state.status = s; return res; },
    json(p: unknown) { state.payload = p; return res; },
  };
  return { res: res as unknown as Parameters<typeof giftCardMerchantAuthMiddleware>[1], state };
}

async function runAuth(headers: Record<string, string>) {
  const { res, state } = mockRes();
  const req = mockReq(headers);
  let principal: GiftCardMerchantPrincipal | undefined;
  let error: unknown;
  await giftCardMerchantAuthMiddleware(req, res, (e?: unknown) => {
    if (e) error = e;
    else principal = (req as unknown as { giftCardMerchant?: GiftCardMerchantPrincipal }).giftCardMerchant;
  });
  return { state, principal, error };
}

describeDb('Gift Card Merchant API — authentication middleware', () => {
  beforeAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO gift_card_merchant_onboardings (id, tenant_id, merchant_id, business_name, status, kyc_status, client_id, client_secret, webhook_secret, rate_limit, updated_at)
               VALUES (${MID}, 1, ${MID}, 'Auth Test Merchant', 'PRODUCTION', 'APPROVED', '${CLIENT_ID}', '${CLIENT_SECRET}', 'whsec', 3, NOW())
               ON CONFLICT (id) DO UPDATE SET client_id = '${CLIENT_ID}', client_secret = '${CLIENT_SECRET}', status = 'PRODUCTION'`);
    });
  });
  afterAllDb(async () => {
    await prisma.giftCardMerchantOnboarding.deleteMany({ where: { id: MID } });
  });

  itDb('valid client credentials authenticate the merchant', async () => {
    const { state, principal } = await runAuth({
      'x-wmpc-client-id': CLIENT_ID,
      'x-wmpc-client-secret': CLIENT_SECRET,
      'x-wmpc-environment': 'production',
    });
    expect(state.status).toBe(0);
    expect(principal?.onboardingId).toBe(MID);
    expect(principal?.environment).toBe('PRODUCTION');
  });

  itDb('wrong secret is rejected generically (no merchant disclosure)', async () => {
    const { state } = await runAuth({ 'x-wmpc-client-id': CLIENT_ID, 'x-wmpc-client-secret': 'wrong' });
    expect(state.status).toBe(401);
    expect((state.payload as { error?: { code?: string } })?.error?.code).toBe('MERCHANT_AUTH_FAILED');
  });

  itDb('unknown client id gets the same generic rejection', async () => {
    const { state } = await runAuth({ 'x-wmpc-client-id': 'wmpc_mct_unknown', 'x-wmpc-client-secret': 'x' });
    expect(state.status).toBe(401);
  });

  itDb('a merchant not approved for production cannot use production environment', async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(
        `UPDATE gift_card_merchant_onboardings SET status = 'SANDBOX' WHERE id = ${MID}`);
    });
    try {
      const { state } = await runAuth({
        'x-wmpc-client-id': CLIENT_ID,
        'x-wmpc-client-secret': CLIENT_SECRET,
        'x-wmpc-environment': 'production',
      });
      expect(state.status).toBe(403);
      expect((state.payload as { error?: { code?: string } })?.error?.code).toBe('MERCHANT_NOT_ALLOWED');
    } finally {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        await (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(
          `UPDATE gift_card_merchant_onboardings SET status = 'PRODUCTION' WHERE id = ${MID}`);
      });
    }
  });

  itDb('sandbox environment is allowed for sandbox-approved merchants', async () => {
    const { state, principal } = await runAuth({
      'x-wmpc-client-id': CLIENT_ID,
      'x-wmpc-client-secret': CLIENT_SECRET,
      'x-wmpc-environment': 'sandbox',
    });
    expect(state.status).toBe(0);
    expect(principal?.environment).toBe('SANDBOX');
  });

  itDb('a tampered request signature is rejected', async () => {
    const timestamp = new Date().toISOString();
    const { state } = await runAuth({
      'x-wmpc-client-id': CLIENT_ID,
      'x-wmpc-client-secret': CLIENT_SECRET,
      'x-wmpc-environment': 'production',
      'x-wmpc-timestamp': timestamp,
      'x-wmpc-signature': 'deadbeef'.repeat(8),
    });
    expect(state.status).toBe(401);
    expect((state.payload as { error?: { code?: string } })?.error?.code).toBe('SIGNATURE_INVALID');
  });

  itDb('a correctly signed request passes', async () => {
    const timestamp = new Date().toISOString();
    const signature = signMerchantRequest(CLIENT_SECRET, timestamp, 'POST', '/api/v1/gift-cards/payments/authorize');
    const { state } = await runAuth({
      'x-wmpc-client-id': CLIENT_ID,
      'x-wmpc-client-secret': CLIENT_SECRET,
      'x-wmpc-environment': 'production',
      'x-wmpc-timestamp': timestamp,
      'x-wmpc-signature': signature,
    });
    expect(state.status).toBe(0);
  });

  itDb('stale timestamps are rejected (replay protection)', async () => {
    const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const signature = signMerchantRequest(CLIENT_SECRET, stale, 'POST', '/api/v1/gift-cards/payments/authorize');
    const { state } = await runAuth({
      'x-wmpc-client-id': CLIENT_ID,
      'x-wmpc-client-secret': CLIENT_SECRET,
      'x-wmpc-environment': 'production',
      'x-wmpc-timestamp': stale,
      'x-wmpc-signature': signature,
    });
    expect(state.status).toBe(401);
    expect((state.payload as { error?: { code?: string } })?.error?.code).toBe('SIGNATURE_EXPIRED');
  });

  itDb('per-merchant rate limit kicks in after the configured window', async () => {
    // rate_limit = 3/min for this fixture. Four rapid valid requests → the 4th is 429.
    let rateLimited = false;
    for (let i = 0; i < 4; i++) {
      const { state } = await runAuth({
        'x-wmpc-client-id': CLIENT_ID,
        'x-wmpc-client-secret': CLIENT_SECRET,
        'x-wmpc-environment': 'sandbox',
      });
      if (state.status === 429) { rateLimited = true; break; }
    }
    expect(rateLimited).toBe(true);
  });
});
