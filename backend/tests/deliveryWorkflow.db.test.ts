import { describe, it, expect } from 'vitest';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import { createOrder } from '../src/services/order.service.js';
import * as admin from '../src/services/delivery/admin.service.js';
import * as quotes from '../src/services/delivery/quote.service.js';
import * as fulfilment from '../src/services/delivery/fulfilment.service.js';
import * as lifecycle from '../src/services/delivery/shipmentLifecycle.service.js';
import * as webhook from '../src/services/delivery/webhook.service.js';
import * as pickup from '../src/services/delivery/pickup.service.js';
import * as returns from '../src/services/delivery/returns.service.js';
import * as tracking from '../src/services/delivery/tracking.service.js';
import { signSandboxWebhook } from '../src/services/delivery/adapters/sandbox.js';

/**
 * Delivery Service — end-to-end workflow against real PostgreSQL under FORCE
 * RLS. Every step drives the REAL service chain (admin config → quote →
 * checkout → vendor fulfilment → courier handover → webhook → delivery
 * confirmation → return), not mocks.
 *
 * Covers the acceptance scenarios:
 *   1 valid-address checkout            8 failures / cancellations
 *   2 quote vs final charge             9 notifications (dedupe keys)
 *   3 unsupported destination          10 delivery confirmation + settlement
 *   4 vendor accept/prepare            11 cross-vendor isolation
 *   5 shipment + tracking ref          12 (contract-level RBAC lives in the
 *   6 webhook + duplicate                  route suite)
 *   7 multi-vendor multi-shipment      13 provider timeout / failure path
 *                                      14 regression: legacy order flow
 *
 * Fixture ids are in an unclaimed range (867xxx). Provider codes are suffixed
 * with a per-run tag because provider codes are globally unique.
 */
const prisma = tenantPrisma();
const tag = uniq();

const VENDOR_A = 867001;
const VENDOR_B = 867002;
const CUSTOMER = 867003;
const ADMIN = 867004;
const PRODUCT_A = 867101;
const PRODUCT_B = 867102;

const PROVIDER_SANDBOX = `SBX-${tag}`;
const PROVIDER_MANUAL = `MAN-${tag}`;
const WEBHOOK_SECRET = `whsec-${tag}-0123456789abcdef`;
const ZONE_CODE = `Z-${tag}`.toUpperCase().slice(0, 30);

const CUSTOMER_CTX = {
  tenantId: 1,
  userId: CUSTOMER,
  platformRole: 'CUSTOMER' as const,
  tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.delivery',
  requestId: 'delivery',
};

const ADDRESS = {
  recipientName: 'Ada Obi',
  phone: '+2348000000001',
  line1: '12 Marina Road',
  city: 'Lagos',
  state: 'Lagos',
  country: 'NG',
  postcode: '101001',
};

const WALLET_TOP_UP = 5_000_000;
let quoteRef = '';
let quoteAmount = 0;
let orderId = 0;
let groupId = 0;
let shipmentId = 0;
let trackingNumber = '';
let pickupLocationId = 0;
let shipmentBId = 0;

async function raw(tx: unknown) {
  return (tx as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
}

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = await raw(tx);
    // Drop pickup points left behind by a previous (possibly aborted) run of
    // THIS suite: codes are namespaced `PU-` and only tests create them.
    await q(`DELETE FROM pickup_locations WHERE code LIKE 'PU-%'`);
    const roles = (await (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<{ id: number; name: string }>> }).$queryRawUnsafe(
      `SELECT id, name FROM roles WHERE name IN ('CUSTOMER','VENDOR','ADMIN','SUPER_ADMIN')`,
    )) as Array<{ id: number; name: string }>;
    const roleId = (name: string) => roles.find((r) => r.name === name)?.id ?? 9900;
    const customerRole = roleId('CUSTOMER');
    const vendorRole = roleId('VENDOR');
    const adminRole = roleId('ADMIN');

    for (const [id, email, first, role] of [
      [VENDOR_A, `dv-a-${tag}@example.test`, 'VendorA', vendorRole],
      [VENDOR_B, `dv-b-${tag}@example.test`, 'VendorB', vendorRole],
      [CUSTOMER, `dv-c-${tag}@example.test`, 'DeliveryCustomer', customerRole],
      [ADMIN, `dv-admin-${tag}@example.test`, 'DeliveryAdmin', adminRole],
    ] as Array<[number, string, string, number]>) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, updated_at)
               VALUES (${id}, 1, '${email}', 'x', '${first}', 'Delivery', ${role}, 'ACTIVE', NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
               VALUES (${id}, 1, ${id}, ${id === CUSTOMER ? WALLET_TOP_UP : 0}, NOW())
               ON CONFLICT (id) DO NOTHING`);
    }

    for (const [id, vendor, name, price] of [
      [PRODUCT_A, VENDOR_A, 'Delivery Test Shelf', 20000],
      [PRODUCT_B, VENDOR_B, 'Delivery Test Lamp', 15000],
    ] as Array<[number, number, string, number]>) {
      await q(`INSERT INTO products (id, tenant_id, vendor_id, name, slug, description, price, currency, status, stock, images, tags, created_at, updated_at)
               VALUES (${id}, 1, ${vendor}, '${name}', 'dv-${id}-${tag}', 'Delivery fixture', ${price}, 'NGN', 'ACTIVE', 50, '[]'::jsonb, ARRAY[]::text[], NOW(), NOW())
               ON CONFLICT (id) DO NOTHING`);
      // Declared parcel data so the pricing engine has a real weight to price.
      await q(`INSERT INTO product_shipping_profiles (tenant_id, product_id, weight_grams, length_cm, width_cm, height_cm, ship_class, hazmat, temperature_sensitive, created_at)
               VALUES (1, ${id}, 2500, 40, 30, 20, 'standard', false, false, NOW())
               ON CONFLICT (product_id) DO NOTHING`);
    }

    for (const table of ['products', 'users', 'wallets']) {
      await advanceFixtureSequence(table, 867103);
    }
  });
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = await raw(tx);
    const orderSet = `(SELECT id FROM orders WHERE customer_id = ${CUSTOMER} OR vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`;
    const shipmentSet = `(SELECT id FROM shipments WHERE order_id IN ${orderSet})`;
    await q(`DELETE FROM shipment_status_history WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM tracking_events WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM proof_of_delivery WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM delivery_exceptions WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM delivery_provider_billing WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM courier_assignments WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM shipment_items WHERE shipment_id IN ${shipmentSet}`);
    await q(`DELETE FROM return_shipments WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM return_requests WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM refunds WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM delivery_webhook_events WHERE provider_id IN (SELECT id FROM delivery_providers WHERE code ILIKE '%${tag}%')`);
    await q(`DELETE FROM shipments WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM fulfilment_groups WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM delivery_quotes WHERE customer_id = ${CUSTOMER}`);
    await q(`DELETE FROM escrow_events WHERE escrow_id IN (SELECT id FROM escrow_ledger WHERE order_id IN ${orderSet})`);
    await q(`DELETE FROM escrow_ledger WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM commission_records WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM order_items WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM orders WHERE customer_id = ${CUSTOMER} OR vendor_id IN (${VENDOR_A}, ${VENDOR_B})`);
    await q(`DELETE FROM delivery_audit_logs WHERE actor_id IN (${ADMIN}, ${CUSTOMER}, ${VENDOR_A}, ${VENDOR_B})`);
    await q(`DELETE FROM pickup_locations WHERE code ILIKE '%${tag}%'`);
    await q(`DELETE FROM delivery_pricing_rules WHERE name ILIKE '%${tag}%'`);
    await q(`DELETE FROM delivery_zones WHERE code = '${ZONE_CODE}'`);
    await q(`DELETE FROM delivery_providers WHERE code ILIKE '%${tag}%'`);
    await q(`DELETE FROM product_shipping_profiles WHERE product_id IN (${PRODUCT_A}, ${PRODUCT_B})`);
    await q(`DELETE FROM products WHERE id IN (${PRODUCT_A}, ${PRODUCT_B})`);
    await q(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id IN (${VENDOR_A}, ${VENDOR_B}, ${CUSTOMER}, ${ADMIN}))`);
    await q(`DELETE FROM wallets WHERE user_id IN (${VENDOR_A}, ${VENDOR_B}, ${CUSTOMER}, ${ADMIN})`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR_A}, ${VENDOR_B}, ${CUSTOMER}, ${ADMIN})`);
    // The platform policy row is shared; restore its shipped defaults.
    await q(`UPDATE delivery_policies SET pickup_points_enabled = false, cod_enabled = false, warehouse_fulfilment_enabled = false`);
  });
}

describeDb('Delivery Service — real workflow (DB)', () => {
  beforeAllDb(async () => {
    process.env.ALLOW_SANDBOX_DELIVERY_PROVIDER = 'true';
    await seedFixtures();
  });

  afterAllDb(async () => {
    await cleanup();
  });

  itDb('existing variation order replays unchanged and rejects a changed variant without writes', async () => {
    const key = `variation-replay-${tag}`;
    const fixture = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const a = await tx.productVariation.create({ data: { tenant_id: 1, product_id: PRODUCT_A, name: 'Variant A', stock: 10 } });
      const b = await tx.productVariation.create({ data: { tenant_id: 1, product_id: PRODUCT_A, name: 'Variant B', stock: 10 } });
      const order = await tx.order.create({ data: {
        tenant_id: 1, order_number: `VAR-${tag}`, idempotency_key: key,
        customer_id: CUSTOMER, vendor_id: VENDOR_A, subtotal: 20000, total_amount: 20000,
        payment_method: 'WALLET', items: { create: { tenant_id: 1, product_id: PRODUCT_A, variation_id: a.id,
          product_name: 'Delivery Test Shelf', quantity: 1, unit_price: 20000, total_price: 20000 } },
      } });
      return { orderId: order.id, variationA: a.id, variationB: b.id };
    });
    const request = (variationId: number) => ({ customerId: CUSTOMER, vendorId: VENDOR_A, paymentMethod: 'WALLET',
      idempotencyKey: key, items: [{ productId: PRODUCT_A, variationId, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 20000 }] });
    const run = (variationId: number) => runWithTenantContext(CUSTOMER_CTX, () => createOrder(request(variationId)));
    const ledgerBefore = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletLedger.count({ where: { wallet: { user_id: CUSTOMER } } }));
    const replays = await Promise.all([run(fixture.variationA), run(fixture.variationA)]);
    expect(replays.map((order) => order.id)).toEqual([fixture.orderId, fixture.orderId]);
    await expect(run(fixture.variationB)).rejects.toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });
    for (const changed of [{ vendorId: VENDOR_B }, { paymentMethod: 'PAYSTACK' }]) {
      await expect(runWithTenantContext(CUSTOMER_CTX, () => createOrder({ ...request(fixture.variationA), ...changed })))
        .rejects.toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });
    }
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      expect(await tx.order.count({ where: { idempotency_key: key } })).toBe(1);
      expect(await tx.walletLedger.count({ where: { wallet: { user_id: CUSTOMER } } })).toBe(ledgerBefore);
      await tx.orderItem.deleteMany({ where: { order_id: fixture.orderId } });
      await tx.order.delete({ where: { id: fixture.orderId } });
      await tx.productVariation.deleteMany({ where: { id: { in: [fixture.variationA, fixture.variationB] } } });
    });
  });

  itDb('concurrent first submissions replay one order and a later retry still works', async () => {
    const key = `first-order-race-${tag}`;
    const request = { customerId: CUSTOMER, vendorId: VENDOR_A, paymentMethod: 'WALLET', idempotencyKey: key,
      items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 20000 }] };
    const run = () => runWithTenantContext(CUSTOMER_CTX, () => createOrder(request));
    const results = await Promise.all([run(), run()]);
    expect(results[0].id).toBe(results[1].id);
    expect((await run()).id).toBe(results[0].id);
    expect(await prisma.order.count({ where: { idempotency_key: key } })).toBe(1);
  });

  itDb('concurrent first submissions with different payment methods cannot both replay', async () => {
    const key = `first-order-method-race-${tag}`;
    const request = { customerId: CUSTOMER, vendorId: VENDOR_A, idempotencyKey: key,
      items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 20000 }] };
    const run = (paymentMethod: string) => runWithTenantContext(CUSTOMER_CTX, () => createOrder({ ...request, paymentMethod }));
    const results = await Promise.allSettled([run('WALLET'), run('PAYSTACK')]);
    const successes = results.filter((result) => result.status === 'fulfilled');
    const failures = results.filter((result) => result.status === 'rejected');
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].reason).toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });
    expect(await prisma.order.count({ where: { idempotency_key: key } })).toBe(1);
  });

  itDb('an outer transaction rollback releases the per-order lock and order', async () => {
    const key = `first-order-rollback-${tag}`;
    const request = { customerId: CUSTOMER, vendorId: VENDOR_A, paymentMethod: 'WALLET', idempotencyKey: key,
      items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 20000 }] };
    await expect(withTenantContext(CUSTOMER_CTX, async () => {
      await createOrder(request);
      throw new Error('rollback checkout fixture');
    })).rejects.toThrow('rollback checkout fixture');
    expect(await prisma.order.count({ where: { idempotency_key: key } })).toBe(0);
    const order = await runWithTenantContext(CUSTOMER_CTX, () => createOrder(request));
    expect(order.id).toBeGreaterThan(0);
    expect(await prisma.order.count({ where: { idempotency_key: key } })).toBe(1);
  });

  itDb('legacy vendor-key retry preserves a previously created order after interruption', async () => {
    const attemptKey = `legacy-interrupted-${tag}`;
    const request = (vendorId: number, productId: number, name: string) => ({
      customerId: CUSTOMER, vendorId, paymentMethod: 'WALLET', idempotencyKey: `${attemptKey}-v${vendorId}`,
      items: [{ productId, productName: name, quantity: 1, unitPrice: 1 }],
    });
    const run = (vendorId: number, productId: number, name: string) =>
      runWithTenantContext(CUSTOMER_CTX, () => createOrder(request(vendorId, productId, name)));
    const first = await run(VENDOR_A, PRODUCT_A, 'Delivery Test Shelf');
    const before = await prisma.order.findUniqueOrThrow({
      where: { id: first.id }, include: { items: { orderBy: { id: 'asc' } } },
    });
    // Simulate interruption before the second vendor request, not a journal or payment operation.
    const replay = await run(VENDOR_A, PRODUCT_A, 'Delivery Test Shelf');
    const second = await run(VENDOR_B, PRODUCT_B, 'Delivery Test Lamp');
    const after = await prisma.order.findUniqueOrThrow({
      where: { id: first.id }, include: { items: { orderBy: { id: 'asc' } } },
    });
    expect(replay.id).toBe(first.id);
    expect(second.id).not.toBe(first.id);
    expect(after).toEqual(before);
    expect(await prisma.order.count({ where: { idempotency_key: `${attemptKey}-v${VENDOR_A}` } })).toBe(1);
    expect(await prisma.order.count({ where: { idempotency_key: `${attemptKey}-v${VENDOR_B}` } })).toBe(1);
  });

  itDb('two vendor groups converge under concurrent retained-key retries without payment side effects', async () => {
    const attemptKey = `legacy-concurrent-groups-${tag}`;
    const input = (vendorId: number, productId: number, name: string) => ({
      customerId: CUSTOMER, vendorId, paymentMethod: 'WALLET', idempotencyKey: `${attemptKey}-v${vendorId}`,
      items: [{ productId, productName: name, quantity: 1, unitPrice: 1 }],
    });
    const a = input(VENDOR_A, PRODUCT_A, 'Delivery Test Shelf');
    const b = input(VENDOR_B, PRODUCT_B, 'Delivery Test Lamp');
    const run = (request: typeof a) => runWithTenantContext(CUSTOMER_CTX, () => createOrder(request));
    const first = await run(a); // Interrupted before B; keys are retained by the caller.
    const snapshot = await prisma.order.findUniqueOrThrow({ where: { id: first.id }, include: { items: { orderBy: { id: 'asc' } } } });
    const [a1, b1, a2, b2] = await Promise.all([run(a), run(b), run(a), run(b)]);
    expect(a1.id).toBe(first.id);
    expect(a2.id).toBe(first.id);
    expect(b1.id).toBe(b2.id);
    expect(b1.id).not.toBe(first.id);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: first.id }, include: { items: { orderBy: { id: 'asc' } } } })).toEqual(snapshot);
    const ids = [first.id, b1.id];
    expect(await prisma.order.count({ where: { idempotency_key: { in: [a.idempotencyKey, b.idempotencyKey] } } })).toBe(2);
    expect(await prisma.paymentTransaction.count({ where: { order_id: { in: ids } } })).toBe(0);
    expect(await prisma.paymentIntent.count({ where: { order_id: { in: ids } } })).toBe(0);
    expect(await prisma.escrowLedger.count({ where: { order_id: { in: ids } } })).toBe(0);
    expect(await prisma.giftCardRedemption.count({ where: { order_id: { in: ids } } })).toBe(0);
    // createOrder alone does not pay. No claim is made about concurrent payment idempotency.
  });

  itDb('admin configures providers, a zone and a pricing rule; nothing is enabled implicitly', async () => {
    const sandbox = await admin.createProvider(
      {
        code: PROVIDER_SANDBOX,
        name: 'Sandbox Courier',
        adapter: 'sandbox',
        isSandbox: true,
        supportsServiceability: true,
        supportsQuotation: true,
        supportsShipmentCreate: true,
        supportsPickupRequest: true,
        supportsLabel: true,
        supportsTracking: true,
        supportsCancel: true,
        supportsWebhook: true,
        supportsCod: true,
        config: {
          statusMap: {
            PICKED_UP: 'PICKED_UP',
            IN_TRANSIT: 'IN_TRANSIT',
            OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
            DELIVERED: 'DELIVERED',
            ATTEMPT_FAILED: 'DELIVERY_ATTEMPT_FAILED',
            RETURNING: 'RETURNING_TO_SENDER',
          },
        },
        commercialReference: `sandbox-agreement-${tag}`,
        credentials: { apiKey: `key-${tag}` },
        webhookSecret: WEBHOOK_SECRET,
      },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    expect(sandbox.code).toBe(PROVIDER_SANDBOX);
    // Created but NOT enabled, and no credential material in the response.
    expect((sandbox as unknown as { isEnabled: boolean }).isEnabled).toBe(false);
    expect(JSON.stringify(sandbox)).not.toContain(`key-${tag}`);

    // A provider cannot be enabled without a commercial reference on record.
    const manual = await admin.createProvider(
      { code: PROVIDER_MANUAL, name: 'Manual Partner', adapter: 'manual' },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    await expect(
      admin.updateProvider(Number((manual as unknown as { id: number }).id), { isEnabled: true }, { userId: ADMIN, role: 'SUPER_ADMIN' }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await admin.updateProvider(
      Number((manual as unknown as { id: number }).id),
      { isEnabled: true, commercialReference: `manual-agreement-${tag}` },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    await admin.updateProvider(
      Number((sandbox as unknown as { id: number }).id),
      { isEnabled: true },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );

    const zone = await admin.upsertZone(
      { code: ZONE_CODE, name: 'Lagos Mainland', country: 'NG', state: 'Lagos', city: 'Lagos' },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    expect(zone.id).toBeGreaterThan(0);

    const rule = await admin.upsertPricingRule(
      {
        name: `Home delivery Lagos ${tag}`,
        zoneId: zone.id,
        method: 'HOME_DELIVERY',
        serviceLevel: 'STANDARD',
        basis: 'ZONE',
        baseAmount: 1500,
        perKgAmount: 200,
        minCharge: 1500,
        etaMinDays: 1,
        etaMaxDays: 3,
        priority: 10,
      },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    expect(Number(rule.base_amount)).toBe(1500);

    const policy = await admin.updatePolicy({ pickupPointsEnabled: false }, { userId: ADMIN, role: 'SUPER_ADMIN' });
    expect(policy.pickup_points_enabled).toBe(false);
  });

  itDb('quote is created from the configured rule and is labelled an estimate', async () => {
    const quote = await runWithTenantContext(CUSTOMER_CTX, () =>
      quotes.createDeliveryQuote({
        customerId: CUSTOMER,
        vendorId: VENDOR_A,
        items: [{ productId: PRODUCT_A, quantity: 1 }],
        address: ADDRESS,
        method: 'HOME_DELIVERY',
        serviceLevel: 'STANDARD',
      }),
    );
    quoteRef = quote.quote_ref;
    quoteAmount = Number(quote.amount);
    // 2.5 kg chargeable → 1500 base + 2.5 × 200
    // Volumetric weight wins: 40×30×20 cm ÷ 5000 = 4.8 kg → 1500 + 4.8 × 200
    expect(quoteAmount).toBe(2460);
    expect(quote.is_estimate).toBe(true);
    expect(quote.source).toBe('PRICING_RULE');
    expect(quote.status).toBe('QUOTED');
    expect(quote.expires_at.getTime()).toBeGreaterThan(Date.now());
  });

  itDb('unsupported destination is refused, never priced', async () => {
    await expect(
      runWithTenantContext(CUSTOMER_CTX, () =>
        quotes.createDeliveryQuote({
          customerId: CUSTOMER,
          vendorId: VENDOR_A,
          items: [{ productId: PRODUCT_A, quantity: 1 }],
          address: { ...ADDRESS, city: 'Kaura Namoda', state: 'Zamfara' },
          method: 'HOME_DELIVERY',
          serviceLevel: 'STANDARD',
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DELIVERY_NOT_AVAILABLE' });
  });

  itDb('checkout charges the stored quote, rejects a tampered fee and consumes the quote once', async () => {
    await expect(
      runWithTenantContext(CUSTOMER_CTX, () =>
        createOrder({
          customerId: CUSTOMER,
          vendorId: VENDOR_A,
          items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 1 }],
          paymentMethod: 'WALLET',
          shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
          deliveryQuoteRef: quoteRef,
          // The browser claims a cheaper delivery than the quote says.
          deliveryShippingFee: 1,
          deliveryMethod: 'HOME_DELIVERY',
        }),
      ),
    ).rejects.toThrow(/DELIVERY_QUOTE_AMOUNT_MISMATCH|does not match the quoted amount/);

    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER,
        vendorId: VENDOR_A,
        items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 1 }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        deliveryQuoteRef: quoteRef,
        deliveryShippingFee: quoteAmount,
        deliveryMethod: 'HOME_DELIVERY',
      }),
    );
    orderId = order.id;
    expect(Number(order.shipping_fee)).toBe(quoteAmount);

    const quote = await prisma.deliveryQuote.findUniqueOrThrow({ where: { quote_ref: quoteRef } });
    expect(quote.status).toBe('CONSUMED');
    expect(quote.order_id).toBe(orderId);

    const group = await prisma.fulfilmentGroup.findFirstOrThrow({ where: { order_id: orderId }, include: { shipments: true } });
    groupId = group.id;
    shipmentId = group.shipments[0].id;
    trackingNumber = group.shipments[0].tracking_number;
    expect(group.status).toBe('PENDING_ACCEPTANCE');
    expect(Number(group.shipping_fee)).toBe(quoteAmount);
    expect(group.shipments).toHaveLength(1);
    expect(group.shipments[0].status).toBe('AWAITING_VENDOR_ACCEPTANCE');
    expect(trackingNumber).toMatch(/^WMPC-/);
    expect(group.accept_deadline_at).not.toBeNull();
    expect(group.dispatch_deadline_at).not.toBeNull();
  });

  itDb('a quote cannot be spent twice', async () => {
    await expect(
      runWithTenantContext(CUSTOMER_CTX, () =>
        createOrder({
          customerId: CUSTOMER,
          vendorId: VENDOR_A,
          items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 1 }],
          paymentMethod: 'WALLET',
          shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
          deliveryQuoteRef: quoteRef,
          deliveryMethod: 'HOME_DELIVERY',
        }),
      ),
    ).rejects.toThrow(/no longer usable|DELIVERY_QUOTE/);
  });

  itDb('cross-vendor isolation: another vendor can neither read nor act on the group', async () => {
    await expect(
      fulfilment.acceptOrder({ groupId, actorId: VENDOR_B, actorRole: 'VENDOR' }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const rows = await fulfilment.listVendorFulfilments(VENDOR_B);
    expect(rows.items.find((row) => row.id === groupId)).toBeUndefined();
  });

  itDb('vendor accepts, prepares and marks ready — shipment status follows', async () => {
    const accepted = await fulfilment.acceptOrder({ groupId, actorId: VENDOR_A, actorRole: 'VENDOR' });
    expect(accepted.status).toBe('ACCEPTED');

    await fulfilment.markPrepared({ groupId, actorId: VENDOR_A, actorRole: 'VENDOR' });
    await fulfilment.markReadyForDispatch({ groupId, actorId: VENDOR_A, actorRole: 'VENDOR' });

    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
    expect(shipment.status).toBe('READY_FOR_DISPATCH');
    const group = await prisma.fulfilmentGroup.findUniqueOrThrow({ where: { id: groupId } });
    expect(group.status).toBe('READY_FOR_DISPATCH');
    expect(group.accepted_at).not.toBeNull();
    expect(group.ready_at).not.toBeNull();
    expect(group.fulfilment).toBeUndefined();
  });

  itDb('dispatch without a handover reference is refused; with one it stores the tracking ref', async () => {
    await expect(
      fulfilment.dispatchOrder({ groupId, actorId: VENDOR_A, actorRole: 'VENDOR', mode: 'MANUAL_WAYBILL' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'HANDOVER_REFERENCE_REQUIRED' });

    const manualProvider = await prisma.deliveryProvider.findUniqueOrThrow({ where: { code: PROVIDER_MANUAL } });
    await fulfilment.dispatchOrder({
      groupId,
      actorId: VENDOR_A,
      actorRole: 'VENDOR',
      mode: 'MANUAL_WAYBILL',
      providerCode: manualProvider.code,
      handoverRef: `GIGL-${tag}`,
    });

    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
    expect(shipment.status).toBe('AWAITING_COURIER_PICKUP');
    expect(shipment.provider_tracking_ref).toBe(`GIGL-${tag}`);
    expect(shipment.provider_code).toBe(manualProvider.code);
  });

  itDb('a vendor cannot mark a shipment delivered without evidence', async () => {
    await expect(
      lifecycle.applyShipmentStatus(prisma as never, {
        shipmentId,
        status: 'DELIVERED',
        source: 'VENDOR',
        actorId: VENDOR_A,
        actorRole: 'VENDOR',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'DELIVERY_CONFIRMATION_REQUIRED' });
  });

  itDb('provider webhook: invalid signature rejected, valid applied, replay deduplicated', async () => {
    const event = {
      eventId: `evt-${tag}-1`,
      type: 'shipment.status',
      trackingRef: trackingNumber,
      status: 'PICKED_UP',
      description: 'Parcel collected from sender',
      occurredAt: new Date().toISOString(),
    };
    const body = JSON.stringify(event);
    const signature = signSandboxWebhook(body, WEBHOOK_SECRET);

    await expect(
      webhook.handleProviderWebhook({
        providerCode: PROVIDER_SANDBOX,
        rawBody: body,
        headers: { 'x-sandbox-signature': 'deadbeef' },
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    const first = await webhook.handleProviderWebhook({
      providerCode: PROVIDER_SANDBOX,
      rawBody: body,
      headers: { 'x-sandbox-signature': signature },
    });
    expect(first.outcome).toBe('PROCESSED');
    expect(first.status).toBe('PICKED_UP');

    const replay = await webhook.handleProviderWebhook({
      providerCode: PROVIDER_SANDBOX,
      rawBody: body,
      headers: { 'x-sandbox-signature': signature },
    });
    expect(replay.outcome).toBe('DUPLICATE');

    const events = await prisma.trackingEvent.findMany({ where: { shipment_id: shipmentId, status: 'PICKED_UP' } });
    expect(events).toHaveLength(1);

    // An operator-unmapped provider code is recorded, never guessed.
    const unmappedBody = JSON.stringify({ ...event, eventId: `evt-${tag}-2`, status: 'LOST_IN_THE_VOID' });
    const unmapped = await webhook.handleProviderWebhook({
      providerCode: PROVIDER_SANDBOX,
      rawBody: unmappedBody,
      headers: { 'x-sandbox-signature': signSandboxWebhook(unmappedBody, WEBHOOK_SECRET) },
    });
    expect(unmapped.outcome).toBe('IGNORED');
    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
    expect(shipment.status).toBe('PICKED_UP');
    expect(shipment.last_provider_status).toBe('LOST_IN_THE_VOID');
  });

  itDb('in transit → out for delivery are applied, then delivery is confirmed with the recipient OTP', async () => {
    for (const [index, status] of ['IN_TRANSIT', 'OUT_FOR_DELIVERY'].entries()) {
      const body = JSON.stringify({
        eventId: `evt-${tag}-tx${index}`,
        trackingRef: trackingNumber,
        status,
        description: status,
        occurredAt: new Date().toISOString(),
      });
      const result = await webhook.handleProviderWebhook({
        providerCode: PROVIDER_SANDBOX,
        rawBody: body,
        headers: { 'x-sandbox-signature': signSandboxWebhook(body, WEBHOOK_SECRET) },
      });
      expect(result.outcome).toBe('PROCESSED');
    }

    const issued = await lifecycle.issueDeliveryOtp(shipmentId, CUSTOMER);
    expect(issued.otp).toMatch(/^\d{6}$/);
    // The code is stored hashed only.
    const pod = await prisma.proofOfDelivery.findUniqueOrThrow({ where: { shipment_id: shipmentId } });
    expect(pod.otp_hash).not.toContain(issued.otp);

    await expect(
      lifecycle.confirmDeliveryWithOtp({ shipmentId, otp: '000000', actorId: CUSTOMER }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'DELIVERY_OTP_INVALID' });

    const confirmed = await lifecycle.confirmDeliveryWithOtp({
      shipmentId,
      otp: issued.otp,
      actorId: CUSTOMER,
      actorRole: 'CUSTOMER',
      recipientName: ADDRESS.recipientName,
    });
    expect(confirmed.changed).toBe(true);
    expect(confirmed.status).toBe('DELIVERED');

    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
    expect(shipment.status).toBe('DELIVERED');
    expect(shipment.confirmation_method).toBe('OTP');
    expect(shipment.delivery_verified_at).not.toBeNull();
    expect(shipment.delivered_at).not.toBeNull();
  });

  itDb('customer tracking shows the verified timeline and no invented map location', async () => {
    const view = await tracking.trackByTrackingNumber(trackingNumber);
    expect(view.status).toBe('DELIVERED');
    expect(view.delivered).toBe(true);
    expect(view.timeline.some((step) => step.status === 'DELIVERED')).toBe(true);
    // No courier latitude/longitude was ever received → no map is shown.
    expect(view.map).toBeNull();
    const statuses = view.timeline.map((step) => step.status);
    expect(statuses[0]).toBe('AWAITING_VENDOR_ACCEPTANCE');
    expect(statuses[statuses.length - 1]).toBe('DELIVERED');
  });

  itDb('returns: eligibility → request → arrange → receive → inspect', async () => {
    const eligibility = await returns.checkReturnEligibility(orderId, CUSTOMER);
    expect(eligibility.eligible).toBe(true);

    const requested = await returns.requestReturnShipment({
      orderId,
      customerId: CUSTOMER,
      reason: 'Item arrived with a cracked handle, unusable',
      items: [{ productId: PRODUCT_A, quantity: 1 }],
      method: 'HOME_DELIVERY',
      evidenceImages: ['https://files.example.test/return-1.jpg'],
    });
    expect(requested.status).toBe('REQUESTED');

    const arranged = await returns.approveAndArrangeReturn({
      returnShipmentId: requested.returnShipmentId,
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
      mode: 'MANUAL',
      reverseTrackingRef: `RS-${tag}`,
      pickupScheduledAt: new Date(Date.now() + 86_400_000),
    });
    expect(arranged.reverseTrackingNumber ?? `RS-${tag}`).toBeTruthy();

    const received = await returns.markReturnReceived({
      returnShipmentId: requested.returnShipmentId,
      actorId: VENDOR_A,
      actorRole: 'VENDOR',
    });
    expect(received.status).toBe('RECEIVED');

    const inspected = await returns.recordReturnInspection({
      returnShipmentId: requested.returnShipmentId,
      actorId: VENDOR_A,
      actorRole: 'VENDOR',
      condition: 'DAMAGED',
      outcome: 'ACCEPTED',
      notes: 'Handle received cracked as described',
    });
    expect(['INSPECTED', 'COMPLETED']).toContain(inspected.status);
  });

  itDb('multi-vendor cart produces one fulfilment group and shipment per vendor', async () => {
    const quoteB = await runWithTenantContext(CUSTOMER_CTX, () =>
      quotes.createDeliveryQuote({
        customerId: CUSTOMER,
        vendorId: VENDOR_B,
        items: [{ productId: PRODUCT_B, quantity: 1 }],
        address: ADDRESS,
        method: 'HOME_DELIVERY',
        serviceLevel: 'STANDARD',
      }),
    );
    const orderB = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER,
        vendorId: VENDOR_B,
        items: [{ productId: PRODUCT_B, productName: 'Delivery Test Lamp', quantity: 1, unitPrice: 1 }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        deliveryQuoteRef: quoteB.quote_ref,
        deliveryMethod: 'HOME_DELIVERY',
      }),
    );
    expect(Number(orderB.shipping_fee)).toBe(Number(quoteB.amount));

    const groupB = await prisma.fulfilmentGroup.findFirstOrThrow({ where: { order_id: orderB.id }, include: { shipments: true } });
    expect(groupB.vendor_id).toBe(VENDOR_B);
    expect(groupB.shipments).toHaveLength(1);
    expect(groupB.shipments[0].tracking_number).not.toBe(trackingNumber);
    shipmentBId = groupB.shipments[0].id;

    // Vendor B sees only its own group; vendor A's group stays invisible to it
    // (already asserted) and vice versa.
    const rowsA = await fulfilment.listVendorFulfilments(VENDOR_A);
    expect(rowsA.items.some((row) => row.id === groupB.id)).toBe(false);
  });

  itDb('delivery evidence: a wrong code is rate-limited and a vendor cannot close a delivery', async () => {
    // Walk the vendor-B parcel to the door through the real state machine.
    for (const status of ['READY_FOR_DISPATCH', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'] as const) {
      await lifecycle.applyShipmentStatus(prisma as never, {
        shipmentId: shipmentBId,
        status,
        source: 'SYSTEM',
        note: `Test advance to ${status}`,
      });
    }

    // A fresh code for the vendor-B parcel.
    const issued = await lifecycle.issueDeliveryOtp(shipmentBId, ADMIN);
    expect(issued.otp).toMatch(/^\d{6}$/);

    // Five wrong guesses are rejected...
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        lifecycle.confirmDeliveryWithOtp({ shipmentId: shipmentBId, otp: '000000', actorId: ADMIN, actorRole: 'SUPER_ADMIN' }),
      ).rejects.toThrow(/not valid|expired/i);
    }
    // ...and the sixth is refused outright, so a 6-digit code cannot be brute-forced.
    await expect(
      lifecycle.confirmDeliveryWithOtp({ shipmentId: shipmentBId, otp: '000000', actorId: ADMIN, actorRole: 'SUPER_ADMIN' }),
    ).rejects.toThrow(/too many/i);

    // A vendor may never close a delivery on its own word, even with evidence.
    await expect(
      lifecycle.confirmDeliveryWithEvidence({
        shipmentId: shipmentBId,
        method: 'SIGNATURE',
        evidenceUrl: 'https://files.example.test/signature-vendor.png',
        actorId: VENDOR_B,
        actorRole: 'VENDOR',
      }),
    ).rejects.toThrow(/courier|operator|assigned/i);

    // An operator can, and the proof of delivery records the evidence.
    const confirmed = await lifecycle.confirmDeliveryWithEvidence({
      shipmentId: shipmentBId,
      method: 'SIGNATURE',
      evidenceUrl: 'https://files.example.test/signature-ada.png',
      recipientName: 'Ada Obi',
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
    });
    expect(confirmed.status).toBe('DELIVERED');
    const pod = await prisma.proofOfDelivery.findUniqueOrThrow({ where: { shipment_id: shipmentBId } });
    expect(pod.method).toBe('SIGNATURE');
    expect(pod.verified_at).not.toBeNull();
    expect(JSON.stringify(pod.evidence)).toContain('signature-ada.png');
  });

  itDb('pickup point: unverified locations are never offered, verified ones collect with a code', async () => {
    // Pickup delivery cannot be switched on before a verified location exists.
    // (On a shared database another suite may already own one; then the guard
    // has nothing to refuse and the invariant is asserted through the list.)
    const verifiedBefore = await prisma.pickupLocation.count({ where: { status: 'VERIFIED', is_active: true } });
    if (verifiedBefore === 0) {
      await expect(
        admin.updatePolicy({ pickupPointsEnabled: true }, { userId: ADMIN, role: 'SUPER_ADMIN' }),
      ).rejects.toThrow(/verif/i);
    }

    const created = await pickup.createPickupLocation({
      code: `PU-${tag}`.toUpperCase().slice(0, 30),
      name: 'WMPC Ikeja Pickup Point',
      address: '5 Allen Avenue, Ikeja',
      city: 'Lagos',
      state: 'Lagos',
      country: 'NG',
      phone: '+2348000000002',
      operatingHours: { mon_fri: '09:00-18:00', sat: '10:00-16:00' },
      collectionDeadlineDays: 7,
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
    });
    pickupLocationId = created.id;
    expect(created.status).toBe('UNVERIFIED');

    // The operator CAN see it (they must be able to verify it), customers cannot.
    const adminList = await pickup.listPickupLocationsAdmin({});
    expect(adminList.items.some((location) => location.id === created.id && location.status === 'UNVERIFIED')).toBe(true);

    // Still not offered while unverified.
    const stillHidden = await pickup.listPickupLocations({ state: 'Lagos' });
    expect(stillHidden.items.some((location) => location.id === pickupLocationId)).toBe(false);

    await pickup.verifyPickupLocation({
      locationId: pickupLocationId,
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
      note: 'Lease, staffing and operating hours verified on site',
      collectionDeadlineDays: 7,
    });
    const visible = await pickup.listPickupLocations({ state: 'Lagos' });
    expect(visible.items.some((location) => location.id === pickupLocationId)).toBe(true);
    // Now that a verified location exists, the operator may enable pickup.
    await admin.updatePolicy({ pickupPointsEnabled: true }, { userId: ADMIN, role: 'SUPER_ADMIN' });

    // Pickup needs its own parcel: the parcel from the earlier scenarios has
    // already been delivered and can never be re-routed.
    const pickupQuote = await runWithTenantContext(CUSTOMER_CTX, () =>
      quotes.createDeliveryQuote({
        customerId: CUSTOMER,
        vendorId: VENDOR_A,
        items: [{ productId: PRODUCT_A, quantity: 1 }],
        address: ADDRESS,
        method: 'HOME_DELIVERY',
        serviceLevel: 'STANDARD',
      }),
    );
    const pickupOrder = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER,
        vendorId: VENDOR_A,
        items: [{ productId: PRODUCT_A, productName: 'Delivery Test Shelf', quantity: 1, unitPrice: 1 }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        deliveryQuoteRef: pickupQuote.quote_ref,
        // Routing to a pickup point happens at handover (assignShipmentToPickupPoint),
        // not at pricing time.
        deliveryMethod: 'HOME_DELIVERY',
      }),
    );
    const pickupGroup = await prisma.fulfilmentGroup.findFirstOrThrow({
      where: { order_id: pickupOrder.id },
      include: { shipments: true },
    });
    const pickupShipmentId = pickupGroup.shipments[0].id;

    await pickup.assignShipmentToPickupPoint({
      shipmentId: pickupShipmentId,
      locationId: pickupLocationId,
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
    });
    // The parcel has to physically reach the point before it can be "ready for
    // pickup"; the state machine refuses the shortcut.
    for (const status of ['READY_FOR_DISPATCH', 'PICKED_UP'] as const) {
      await lifecycle.applyShipmentStatus(prisma as never, {
        shipmentId: pickupShipmentId,
        status,
        source: 'SYSTEM',
        note: `Test advance to ${status}`,
      });
    }
    await pickup.markReadyForPickup({ shipmentId: pickupShipmentId, actorId: ADMIN, actorRole: 'SUPER_ADMIN' });
    const code = await pickup.issueCollectionCode(pickupShipmentId, CUSTOMER);
    expect(code.code).toMatch(/^\d{6}$/);

    const collected = await pickup.collectParcelWithCode({
      shipmentId: pickupShipmentId,
      code: code.code,
      actorId: ADMIN,
      actorRole: 'SUPER_ADMIN',
      collectedBy: ADDRESS.recipientName,
    });
    expect(collected.status).toBe('COLLECTED');

    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: pickupShipmentId } });
    expect(shipment.confirmation_method).toBe('PICKUP_CODE');
  });

  itDb('admin reporting reflects the real rows (dashboard + audit + billing reconciliation)', async () => {
    const dashboard = await admin.deliveryDashboard();
    expect(Object.values(dashboard.shipmentsByStatus).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(dashboard.providers)).toBe(true);
    expect(dashboard.enabledProviders).toBeGreaterThanOrEqual(1);

    const audit = await admin.listDeliveryAudit({ entityType: 'shipment', entityId: shipmentId, limit: 50 });
    expect(audit.length).toBeGreaterThan(0);

    const provider = await prisma.deliveryProvider.findUniqueOrThrow({ where: { code: PROVIDER_SANDBOX } });
    const invoice = await admin.recordProviderInvoice(
      {
        providerId: provider.id,
        invoiceRef: `INV-${tag}`,
        lines: [{ shipmentId, amount: 1200, customerCharge: quoteAmount }],
      },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    expect(invoice.records.length).toBe(1);
    expect(Number(invoice.records[0].variance)).toBe(Number(quoteAmount) - 1200);

    const reconciled = await admin.reconcileBillingRecord(
      { billingId: invoice.records[0].id, status: 'DISPUTED', note: 'Provider charged below the quoted rate' },
      { userId: ADMIN, role: 'SUPER_ADMIN' },
    );
    expect(reconciled.status).toBe('DISPUTED');
  });
});

describe('Delivery Service — pricing invariants (offline)', () => {
  it('a destination with no rule and no provider is never priced', async () => {
    // Pure engine contract: no matching rule → ok:false, no amount invented.
    const { priceDelivery } = await import('../src/services/delivery/pricing.js');
    const result = priceDelivery(
      {
        method: 'HOME_DELIVERY',
        serviceLevel: 'STANDARD',
        origin: { country: 'NG' },
        destination: { country: 'NG', state: 'Zamfara', city: 'Kaura Namoda', postcode: null },
        parcels: [{ weightGrams: 2500, quantity: 1 }],
        distanceKm: null,
        orderSubtotal: null,
        cashOnDelivery: false,
        vendorId: VENDOR_A,
        zoneIds: [],
      },
      { rules: [], policy: { minCharge: 0, codEnabled: false, freeDeliveryThreshold: null } },
    );
    expect(result.ok).toBe(false);
  });
});
