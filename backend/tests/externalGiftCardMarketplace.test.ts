import { afterEach, describe, it, expect, vi } from 'vitest';
import crypto from 'node:crypto';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import { computeCustomerPrice } from '../src/services/externalGiftCardMarketplace.service.js';
import { ConfigurableRestGiftCardProviderAdapter, resolveProviderAdapter, setEgcSecret, getEgcSecret } from '../src/services/externalGiftCardMarketplace.adapter.js';
import { NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS } from '../src/services/externalGiftCardProviders.js';
import {
  upsertProvider,
  configureProviderCredentials,
  syncCatalog,
  listCatalogProducts,
  listBrands,
  catalogFacets,
  quotePrice,
  upsertPricingRule,
  createExternalGiftCardOrder,
  listMyExternalGiftCards,
  processProviderWebhook,
  adminListOrders,
  egcMonitoringSummary,
  isEgcProviderLaunchApproved,
} from '../src/services/externalGiftCardMarketplace.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// External Gift Card Marketplace (SEPARATE system) — Session 36 addendum.
// Proves, against real PostgreSQL under full FORCE RLS:
//   pricing engine, provider abstraction (sandbox adapter), automated catalog
//   sync (never hand-maintained), mall browse, order lifecycle with encrypted
//   code delivery, webhook idempotency + HMAC, tenant isolation, admin console.
// The internal WMPC Gift Card tables are untouched by this suite.
// ID range 867xxx (unclaimed).
// ---------------------------------------------------------------------------

const CUSTOMER_T1 = 867001;
const CUSTOMER_T2 = 867002;
const ADMIN = 867003;

const T1_CTX = { tenantId: 1, userId: CUSTOMER_T1, platformRole: 'CUSTOMER' as const, tenantRole: 'CUSTOMER' as const, serviceIdentity: 'vitest.egc', requestId: 'egc-t1' };
const T2_CTX = { tenantId: 2, userId: CUSTOMER_T2, platformRole: 'CUSTOMER' as const, tenantRole: 'CUSTOMER' as const, serviceIdentity: 'vitest.egc', requestId: 'egc-t2' };
const ADMIN_CTX = { tenantId: null, userId: ADMIN, platformRole: 'SUPER_ADMIN' as const, tenantRole: null, serviceIdentity: 'vitest.egc-admin', requestId: 'egc-admin' };

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9003, 'ADMIN', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER_T1}, 1, 'egc-t1@example.com', 'x', 'Egc', 'One', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER_T2}, 2, 'egc-t2@example.com', 'x', 'Egc', 'Two', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${ADMIN}, 1, 'egc-admin@example.com', 'x', 'Egc', 'Admin', (SELECT id FROM roles WHERE name = 'ADMIN' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`DELETE FROM secret_entries WHERE key LIKE 'egc_provider_%'`);
    await advanceFixtureSequence('users', ADMIN);
    await advanceFixtureSequence('roles', 9003);
  });
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const providers = `(SELECT id FROM external_gift_card_providers WHERE code = 'sandbox')`;
    await q(`DELETE FROM external_gift_card_webhook_events WHERE provider_id IN ${providers}`);
    await q(`DELETE FROM external_gift_card_catalog_syncs WHERE provider_id IN ${providers}`);
    await q(`DELETE FROM external_gift_card_deliveries WHERE order_id IN (SELECT id FROM external_gift_card_marketplace_orders WHERE provider_id IN ${providers})`);
    await q(`DELETE FROM external_gift_card_transactions WHERE order_id IN (SELECT id FROM external_gift_card_marketplace_orders WHERE provider_id IN ${providers})`);
    await q(`DELETE FROM external_gift_card_marketplace_orders WHERE provider_id IN ${providers}`);
    await q(`DELETE FROM external_gift_card_denominations WHERE product_id IN (SELECT id FROM external_gift_card_products WHERE provider_id IN ${providers})`);
    await q(`DELETE FROM external_gift_card_products WHERE provider_id IN ${providers}`);
    await q(`DELETE FROM external_gift_card_brands WHERE provider_id IN ${providers}`);
    await q(`DELETE FROM external_gift_card_pricing_rules WHERE provider_id IN ${providers} OR (provider_id IS NULL AND brand_id IS NULL AND country IS NULL AND currency IS NULL)`);
    await q(`DELETE FROM external_gift_card_providers WHERE code = 'sandbox'`);
    await q(`DELETE FROM secret_entries WHERE key LIKE 'egc_provider_%'`);
    await q(`DELETE FROM users WHERE id IN (${CUSTOMER_T1}, ${CUSTOMER_T2}, ${ADMIN})`);
  });
}

async function seedProviderAndCatalog() {
  // Admin configures the sandbox provider (tenant-ambient create → tenant 1).
  await runWithTenantContext(ADMIN_CTX, () => upsertProvider({ code: 'sandbox', name: 'Sandbox Provider', mode: 'SANDBOX', baseUrl: 'https://sandbox.example' }));
  const svc = await import('../src/services/externalGiftCardMarketplace.service.js');
  let providers = await svc.listProviders();
  const provider = providers.find((p) => p.code === 'sandbox')!;
  await runWithTenantContext(ADMIN_CTX, () => configureProviderCredentials(provider.id, { clientId: 'sb-client', clientSecret: 'sb-secret' }));
  providers = await svc.listProviders();
  const fresh = providers.find((p) => p.code === 'sandbox')!;
  const result = await runWithTenantContext(ADMIN_CTX, () => syncCatalog(provider.id, ADMIN));
  return { provider: fresh, result };
}

// ---------------------------------------------------------------------------
// Pure unit coverage
// ---------------------------------------------------------------------------

describe('external gift card marketplace: commercial launch gate (pure)', () => {
  const validApproval = {
    nigerianMerchantAccepted: true,
    apiAccessApproved: true,
    marketplaceResaleApproved: true,
    legalReviewApproved: true,
    paymentProcessingApproved: true,
    permittedActivities: ['BUY', 'BULK'],
    approvedCountries: ['US', 'GB'],
    settlementCurrencies: ['USD', 'GBP'],
    providerConfirmationReference: 'provider-email-2026-12-01',
    legalReviewReference: 'counsel-review-42',
    paymentApprovalReference: 'processor-case-18',
    providerConfirmationDate: '2026-12-01T12:00:00.000Z',
    reviewExpiresAt: '2027-12-01T12:00:00.000Z',
  };
  const approvedProvider = { mode: 'PRODUCTION', is_active: true, config: { commercialApproval: validApproval } };

  it('keeps production unapproved until each independent merchant, API, resale, legal and payment approval is recorded', () => {
    expect(isEgcProviderLaunchApproved({ mode: 'PRODUCTION', config: {} }, 'BUY')).toBe(false);
    expect(isEgcProviderLaunchApproved(approvedProvider, 'BUY')).toBe(true);
    expect(isEgcProviderLaunchApproved({ ...approvedProvider, config: { commercialApproval: { ...validApproval, paymentProcessingApproved: false } } }, 'BUY')).toBe(false);
  });

  it('restricts launch by approved activity, destination country and review expiry', () => {
    expect(isEgcProviderLaunchApproved(approvedProvider, 'SELL')).toBe(false);
    expect(isEgcProviderLaunchApproved(approvedProvider, 'BUY', 'CA')).toBe(false);
    expect(isEgcProviderLaunchApproved(approvedProvider, 'BUY', 'GB')).toBe(true);
    expect(isEgcProviderLaunchApproved(approvedProvider, 'BUY', undefined, new Date('2028-01-01T00:00:00Z'))).toBe(false);
    expect(isEgcProviderLaunchApproved({ ...approvedProvider, config: { commercialApproval: { ...validApproval, reviewExpiresAt: 'not-a-date' } } }, 'BUY')).toBe(false);
  });

  it('leaves sandbox test flows available without commercial approvals', () => {
    expect(isEgcProviderLaunchApproved({ mode: 'SANDBOX', config: {} }, 'BUY', 'NG')).toBe(true);
  });
});

describe('external gift card marketplace: pricing engine (pure)', () => {
  it('applies a PERCENT markup on provider cost', () => {
    const r = computeCustomerPrice({ providerCost: 100, rules: [], defaultMarkup: { markup_type: 'PERCENT', markup_value: 6.25 } });
    expect(r.markupAmount).toBe(6.25);
    expect(r.customerPrice).toBe(106.25);
  });
  it('applies a FIXED markup', () => {
    const r = computeCustomerPrice({ providerCost: 45, rules: [{ markup_type: 'FIXED', markup_value: 3 }], defaultMarkup: { markup_type: 'PERCENT', markup_value: 0 } });
    expect(r.markupAmount).toBe(3);
    expect(r.customerPrice).toBe(48); // spec example: $45 cost + $3 markup = $48
  });
  it('adds a platform fee and applies a promotional discount', () => {
    const r = computeCustomerPrice({ providerCost: 100, rules: [{ markup_type: 'PERCENT', markup_value: 10, platform_fee: 2, discount_pct: 5 }] });
    expect(r.platformFee).toBe(2);
    expect(r.markupAmount).toBe(10);
    expect(r.discountAmount).toBe(5.6); // 112 * 5% = 5.6
    expect(r.customerPrice).toBe(106.4); // 112 − 5.6
  });
  it('lowest-priority rule wins (rules arrive pre-sorted by the matcher)', () => {
    const r = computeCustomerPrice({ providerCost: 100, rules: [{ id: 2, markup_type: 'FIXED', markup_value: 5, priority: 10 }, { id: 1, markup_type: 'FIXED', markup_value: 50, priority: 100 }] });
    expect(r.appliedRuleId).toBe(2);
    expect(r.markupAmount).toBe(5);
  });
  it('falls back to default when no rule matches', () => {
    const r = computeCustomerPrice({ providerCost: 200, rules: [], defaultMarkup: { markup_type: 'PERCENT', markup_value: 6.25, platform_fee: 1 } });
    expect(r.customerPrice).toBe(213.5); // 200 + 12.5 + 1
  });
});

describe('external gift card marketplace: provider adapters (pure)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sandbox adapter exposes a deterministic catalog', async () => {
    const adapter = await resolveProviderAdapter('sandbox');
    const catalog = await adapter.fetchCatalog();
    expect(catalog.brands.length).toBeGreaterThan(5);
    expect(catalog.products.length).toBeGreaterThan(5);
    expect(catalog.products.every((p) => p.externalId && p.brandExternalId && p.currency)).toBe(true);
  });
  it('sandbox createOrder returns a deterministic code derived from the idempotency key', async () => {
    const adapter = await resolveProviderAdapter('sandbox');
    const r1 = await adapter.createOrder({ providerProductId: 'x', denomination: 25, currency: 'USD', idempotencyKey: 'egc-key-abc123' });
    const r2 = await adapter.createOrder({ providerProductId: 'x', denomination: 25, currency: 'USD', idempotencyKey: 'egc-key-abc123' });
    expect(r1.status).toBe('FULFILLED');
    expect(r1.code).toMatch(/^SB-USD-/);
    expect(r2.code).toBe(r1.code); // deterministic — same key, same code
  });
  it('configurable REST adapter maps provider catalogs, auth headers, and endpoint paths', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ payload: [{ brand_key: 'steam', display: 'Steam' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ payload: [{ sku: 'steam-us', brand_key: 'steam', display: 'Steam US', currency_code: 'USD', country_code: 'US', low: 5, high: 100 }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new ConfigurableRestGiftCardProviderAdapter('sample', 'https://api.example.test', null, null, 'secret-key', null, {
      adapter: 'REST_GIFT_CARD_V1', transport: {
        authMode: 'API_KEY_HEADER', apiKeyHeader: 'X-Partner-Key',
        paths: { brands: '/v2/brands', products: '/v2/cards' },
        responseFields: {
          brandsPath: 'payload', productsPath: 'payload',
          brand: { externalId: 'brand_key', name: 'display' },
          product: { externalId: 'sku', brandExternalId: 'brand_key', name: 'display', currency: 'currency_code', country: 'country_code', minDenomination: 'low', maxDenomination: 'high' },
        },
      },
    });
    await expect(adapter.fetchCatalog()).resolves.toMatchObject({ brands: [{ externalId: 'steam', name: 'Steam' }], products: [{ externalId: 'steam-us', brandExternalId: 'steam', minDenomination: 5, maxDenomination: 100 }] });
    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual(['https://api.example.test/v2/brands', 'https://api.example.test/v2/cards']);
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).toMatchObject({ 'X-Partner-Key': 'secret-key' });
  });

  it('uses OAuth client credentials, request aliases, idempotency, and mapped order-status paths', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'short-lived', expires_in: 3600 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { transaction: 'tx-9', state: 'PROCESSING' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { transaction: 'tx-9', state: 'FULFILLED', voucher: 'code-1', delivery: 'delivery-9' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new ConfigurableRestGiftCardProviderAdapter('sample', 'https://api.example.test', 'client-id', 'client-secret', null, null, {
      adapter: 'REST_GIFT_CARD_V1', transport: {
        authMode: 'OAUTH2_CLIENT_CREDENTIALS', oauthTokenUrl: 'https://auth.example.test/token', oauthAudience: 'giftcards',
        paths: { orders: '/v2/orders', orderStatus: '/v2/orders/:providerOrderId' },
        requestFields: { providerProductId: 'sku', denomination: 'face_value', idempotencyKey: 'request_id' },
        responseFields: { order: { providerOrderId: 'result.transaction', status: 'result.state', code: 'result.voucher', providerDeliveryId: 'result.delivery' } },
      },
    });
    const created = await adapter.createOrder({ providerProductId: 'sku-3', denomination: 25, currency: 'USD', idempotencyKey: 'order-key-3' });
    expect(created).toMatchObject({ providerOrderId: 'tx-9', status: 'PROCESSING' });
    const fetched = await adapter.getOrder('tx-9');
    expect(fetched).toMatchObject({ providerOrderId: 'tx-9', status: 'FULFILLED', code: 'code-1', providerDeliveryId: 'delivery-9' });
    expect(Object.fromEntries(new URLSearchParams(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)))).toMatchObject({ grant_type: 'client_credentials', audience: 'giftcards' });
    expect(JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body))).toMatchObject({ sku: 'sku-3', face_value: 25, request_id: 'order-key-3' });
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).toMatchObject({ 'Idempotency-Key': 'order-key-3', Authorization: 'Bearer short-lived' });
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('https://api.example.test/v2/orders/tx-9');
  });

  it('verifies provider-specific raw-body HMAC webhooks and maps normalized order delivery fields', async () => {
    const rawBody = JSON.stringify({ event_key: 'evt-1', event_name: 'FULFILLMENT', body: { order: 'provider-order-1', card_code: 'secret-code', delivery_ref: 'delivery-1' } });
    const signature = crypto.createHmac('sha256', 'webhook-secret').update(rawBody).digest('base64');
    const adapter = new ConfigurableRestGiftCardProviderAdapter('sample', 'https://api.example.test', null, null, 'api-key', 'webhook-secret', {
      adapter: 'REST_GIFT_CARD_V1', transport: {
        webhook: { signatureHeader: 'x-sample-signature', signedMessage: 'RAW_BODY', signatureEncoding: 'BASE64' },
        responseFields: { webhook: { eventId: 'event_key', eventType: 'event_name', dataPath: 'body', providerOrderId: 'order', code: 'card_code', providerDeliveryId: 'delivery_ref' } },
      },
    });
    await expect(adapter.verifyWebhook?.(rawBody, { 'x-sample-signature': signature })).resolves.toMatchObject({
      eventId: 'evt-1', eventType: 'FULFILLMENT', providerOrderId: 'provider-order-1',
      payload: { code: 'secret-code', providerDeliveryId: 'delivery-1' },
    });
    await expect(adapter.verifyWebhook?.(rawBody, { 'x-sample-signature': '0'.repeat(44) })).rejects.toMatchObject({ code: 'WEBHOOK_SIGNATURE_INVALID' });
  });

  it('rejects unsafe/private REST API base URLs', async () => {
    const adapter = new ConfigurableRestGiftCardProviderAdapter('sample', 'http://127.0.0.1:8080', null, null, 'key', null, { adapter: 'REST_GIFT_CARD_V1' });
    await expect(adapter.testConnection()).resolves.toMatchObject({ ok: false });
  });

  it('registers named adapter modules for all six requested suppliers without inventing API defaults', async () => {
    const codes = ['tillo', 'giftbit', 'blackhawk', 'incomm', 'tremendous', 'eisyglobal'];
    expect(Object.keys(NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS)).toEqual(expect.arrayContaining(codes));
    for (const code of codes) {
      const adapter = NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS[code]?.('https://api.example.test', { clientId: null, clientSecret: null, apiKey: 'test-key', webhookSecret: null }, { adapter: 'REST_GIFT_CARD_V1' });
      expect(adapter?.code).toBe(code);
      await expect(resolveProviderAdapter(code)).rejects.toMatchObject({ code: 'PROVIDER_ADAPTER_CONFIG_REQUIRED' });
      await expect(resolveProviderAdapter(code, { adapter: 'REST_GIFT_CARD_V1' })).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' });
    }
  });

  it('unknown provider adapters fail closed', async () => {
    await expect(resolveProviderAdapter('nope')).rejects.toMatchObject({ code: 'UNKNOWN_PROVIDER' });
  });
});

// ---------------------------------------------------------------------------
// DB-gated: full lifecycle under FORCE RLS
// ---------------------------------------------------------------------------

describeDb('external gift card marketplace: provider → sync → order → webhook (DB)', () => {
beforeAllDb(async () => {
  // Secret round-trip + webhook HMAC need a stable master key in tests.
  process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'egc-test-access-secret-0123456789abcdef';
  await seedFixtures();
});

afterAllDb(async () => {
  await cleanup();
});

itDb('admin configures the sandbox provider; credentials are stored AES-encrypted', async () => {
  const { provider } = await seedProviderAndCatalog();
  expect(provider.code).toBe('sandbox');
  expect(provider.status).toBe('CONFIGURED');
  const plain = await getEgcSecret('sandbox', 'client_secret');
  expect(plain).toBe('sb-secret');
  const row = await prisma.secretEntry.findUnique({ where: { key: 'egc_provider_sandbox_client_secret' } });
  expect(row?.encrypted_value).toBeTruthy();
  expect(row?.encrypted_value).not.toContain('sb-secret'); // never plaintext at rest
});

itDb('catalog sync is automated, idempotent, and writes tenant-stamped rows', async () => {
  const { provider, result } = await seedProviderAndCatalog();
  expect(result.status).toBe('SUCCESS');
  expect(result.counts.brands).toBeGreaterThan(5);
  expect(result.counts.products).toBeGreaterThan(5);
  expect(result.counts.denominations).toBeGreaterThan(0);
  // Idempotent re-sync: same counts, no duplicate rows.
  const again = await runWithTenantContext(ADMIN_CTX, () => syncCatalog(provider.id, ADMIN));
  expect(again.status).toBe('SUCCESS');
  expect(again.counts.products).toBe(result.counts.products);
  const [brands, products] = await Promise.all([
    prisma.externalGiftCardBrand.count({ where: { provider_id: provider.id } }),
    prisma.externalGiftCardProduct.count({ where: { provider_id: provider.id } }),
  ]);
  expect(brands).toBe(result.counts.brands);
  expect(products).toBe(result.counts.products);
});

itDb('mall browse: catalog, brands, facets and price quotes reflect the synced catalog', async () => {
  await seedProviderAndCatalog();
  const products = await listCatalogProducts({ limit: 50 });
  expect(products.items.length).toBeGreaterThan(5);
  const amazon = products.items.find((p) => p.brand.name === 'Amazon' && p.currency === 'USD');
  expect(amazon).toBeTruthy();
  const brands = await listBrands({});
  expect(brands.length).toBeGreaterThan(5);
  const facets = await catalogFacets();
  expect(facets.currencies).toContain('USD');
  expect(facets.currencies).toContain('NGN');
  const quote = await quotePrice(amazon!.id, 25);
  expect(quote.amount).toBe(25);
  expect(quote.customerPrice).toBe(26.56); // 25 + 6.25% markup, rounded per-leg
});

itDb('pricing rules override the default markup and drive the quote', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Amazon US' });
  const product = products.items[0];
  await runWithTenantContext(ADMIN_CTX, () => upsertPricingRule({ providerId: provider.id, markupType: 'FIXED', markupValue: 3, priority: 10 }));
  const quote = await quotePrice(product.id, 25);
  expect(quote.markupAmount).toBe(3);
  expect(quote.customerPrice).toBe(28);
  expect(quote.appliedRuleId).not.toBeNull();
});

itDb('customer order lifecycle: create → sandbox fulfillment → encrypted code delivery → my-gift-cards', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Netflix' });
  const product = products.items[0];
  const order = await runWithTenantContext(T1_CTX, () =>
    createExternalGiftCardOrder({
      customerId: CUSTOMER_T1,
      productId: product.id,
      denomination: 25,
      idempotencyKey: `egc-order-${uniq()}`,
      deliveryMethod: 'EMAIL',
      recipient: 'buyer@example.com',
    }),
  );
  expect(order.status).toBe('FULFILLED');
  expect(order.provider_order_id).toMatch(/^sb-order-/);
  expect(Number(order.amount)).toBeGreaterThan(25); // markup applied
  const delivery = await prisma.externalGiftCardDelivery.findUnique({ where: { order_id: order.id } });
  expect(delivery).not.toBeNull();
  expect(delivery!.code_encrypted).toBeTruthy();
  expect(delivery!.code_encrypted).not.toContain('SB-'); // never plaintext at rest
  const txRow = await prisma.externalGiftCardTransaction.findFirst({ where: { order_id: order.id, type: 'PURCHASE' } });
  expect(txRow).not.toBeNull();
  const mine = await runWithTenantContext(T1_CTX, () => listMyExternalGiftCards(CUSTOMER_T1));
  expect(mine.some((o) => o.order_ref === order.order_ref)).toBe(true);
});

itDb('order creation is idempotent: same key replays the original order', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Spotify' });
  const product = products.items[0];
  const key = `egc-replay-${uniq()}`;
  const first = await runWithTenantContext(T1_CTX, () => createExternalGiftCardOrder({ customerId: CUSTOMER_T1, productId: product.id, denomination: 10, idempotencyKey: key }));
  const second = await runWithTenantContext(T1_CTX, () => createExternalGiftCardOrder({ customerId: CUSTOMER_T1, productId: product.id, denomination: 10, idempotencyKey: key }));
  expect(second.id).toBe(first.id);
  const count = await prisma.externalGiftCardMarketplaceOrder.count({ where: { idempotency_key: key } });
  expect(count).toBe(1);
});

itDb('webhooks: fulfillment delivers the code; duplicate event ids are idempotent', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Steam Wallet US' });
  const product = products.items[0];
  const order = await runWithTenantContext(T1_CTX, () => createExternalGiftCardOrder({ customerId: CUSTOMER_T1, productId: product.id, denomination: 20, idempotencyKey: `egc-web-${uniq()}` }));
  // force PENDING→PROCESSING via ORDER_CONFIRMED
  const confirm = await runWithTenantContext(ADMIN_CTX, () =>
    processProviderWebhook(provider.id, JSON.stringify({ eventId: `evt-${uniq()}`, eventType: 'ORDER_CONFIRMED', wmpcOrderRef: order.order_ref }), {}),
  );
  expect(confirm.status).toBe('PROCESSED');
  // FULFILLMENT delivers the code
  const fulfill = await runWithTenantContext(ADMIN_CTX, () =>
    processProviderWebhook(provider.id, JSON.stringify({ eventId: `evt-${uniq()}`, eventType: 'FULFILLMENT', wmpcOrderRef: order.order_ref, code: 'WMPC-DELIVERED-1234' }), {}),
  );
  expect(fulfill.status).toBe('PROCESSED');
  const dbOrder = await prisma.externalGiftCardMarketplaceOrder.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.status).toBe('FULFILLED');
  expect(dbOrder.delivery_status).toBe('DELIVERED');
  // Duplicate event → DUPLICATE, no second delivery mutation
  const dup = await runWithTenantContext(ADMIN_CTX, () =>
    processProviderWebhook(provider.id, JSON.stringify({ eventId: fulfill.eventId, eventType: 'FULFILLMENT', wmpcOrderRef: order.order_ref, code: 'WMPC-DELIVERED-1234' }), {}),
  );
  expect(dup.status).toBe('DUPLICATE');
  const deliveries = await prisma.externalGiftCardDelivery.count({ where: { order_id: order.id } });
  expect(deliveries).toBe(1);
});

itDb('webhooks: FAILURE and REFUND events transition the order state', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Uber' });
  const product = products.items[0];
  const order = await runWithTenantContext(T1_CTX, () => createExternalGiftCardOrder({ customerId: CUSTOMER_T1, productId: product.id, denomination: 25, idempotencyKey: `egc-wf-${uniq()}` }));
  // FAILURE on a fresh order ref that we force to PENDING first
  await prisma.externalGiftCardMarketplaceOrder.update({ where: { id: order.id }, data: { status: 'PROCESSING' } });
  const fail = await runWithTenantContext(ADMIN_CTX, () =>
    processProviderWebhook(provider.id, JSON.stringify({ eventId: `evt-${uniq()}`, eventType: 'FAILURE', wmpcOrderRef: order.order_ref, reason: 'insufficient balance' }), {}),
  );
  expect(fail.status).toBe('PROCESSED');
  expect((await prisma.externalGiftCardMarketplaceOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('FAILED');
  const refund = await runWithTenantContext(ADMIN_CTX, () =>
    processProviderWebhook(provider.id, JSON.stringify({ eventId: `evt-${uniq()}`, eventType: 'REFUND', wmpcOrderRef: order.order_ref }), {}),
  );
  expect(refund.status).toBe('PROCESSED');
  const refunded = await prisma.externalGiftCardMarketplaceOrder.findUniqueOrThrow({ where: { id: order.id } });
  expect(refunded.status).toBe('REFUNDED');
  expect(refunded.refund_status).toBe('PROCESSED');
  expect(await prisma.externalGiftCardTransaction.count({ where: { order_id: order.id, type: 'REFUND' } })).toBe(1);
});

itDb('webhooks: configured secret requires a valid HMAC signature (401 otherwise)', async () => {
  const { provider } = await seedProviderAndCatalog();
  await runWithTenantContext(ADMIN_CTX, () => configureProviderCredentials(provider.id, { webhookSecret: 'wh-secret' }));
  const body = JSON.stringify({ eventId: `evt-${uniq()}`, eventType: 'ORDER_CONFIRMED', wmpcOrderRef: 'NOPE' });
  await expect(runWithTenantContext(ADMIN_CTX, () => processProviderWebhook(provider.id, body, {}))).rejects.toMatchObject({ code: 'WEBHOOK_SIGNATURE_INVALID', statusCode: 401 });
  const sig = crypto.createHmac('sha256', 'wh-secret').update(body).digest('hex');
  const ok = await runWithTenantContext(ADMIN_CTX, () => processProviderWebhook(provider.id, body, { 'x-egc-signature': sig }));
  expect(ok.status).toBe('IGNORED'); // no matching order — still authenticated + idempotent-safe
  // cleanup the secret so later tests run unauthenticated
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(`DELETE FROM secret_entries WHERE key = 'egc_provider_sandbox_webhook_secret'`);
  });
});

itDb('tenant isolation: tenant-2 customers never see tenant-1 gift cards', async () => {
  const { provider } = await seedProviderAndCatalog();
  const products = await listCatalogProducts({ search: 'Google Play US' });
  const product = products.items[0];
  await runWithTenantContext(T1_CTX, () => createExternalGiftCardOrder({ customerId: CUSTOMER_T1, productId: product.id, denomination: 10, idempotencyKey: `egc-iso-${uniq()}` }));
  const mineT1 = await runWithTenantContext(T1_CTX, () => listMyExternalGiftCards(CUSTOMER_T1));
  const mineT2 = await runWithTenantContext(T2_CTX, () => listMyExternalGiftCards(CUSTOMER_T2));
  expect(mineT1.length).toBeGreaterThan(0);
  expect(mineT2.length).toBe(0);
  // Admin console sees the rows; monitoring summary is coherent.
  const adminOrders = await runWithTenantContext(ADMIN_CTX, () => adminListOrders({}));
  expect(adminOrders.items.length).toBeGreaterThan(0);
  const summary = await runWithTenantContext(ADMIN_CTX, () => egcMonitoringSummary());
  expect(summary.providers).toBeGreaterThan(0);
  expect(summary.products).toBeGreaterThan(0);
  expect(summary.orders).toBeGreaterThan(0);
});
});
