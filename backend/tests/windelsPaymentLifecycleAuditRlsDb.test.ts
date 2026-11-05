import http from 'node:http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { expect } from 'vitest';
import { router } from '../src/routes/index.js';
import '../src/services/financialEventConsumers.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { env } from '../src/config/env.js';
import {
  WINDELS_DEFAULT_CAPABILITIES,
  WINDELS_HEADERS,
  WINDELS_SERVICE_NAME,
  type WindelsCapability,
} from '../src/services/windels/windels.constants.js';
import { gateways } from '../src/services/paymentGateway.service.js';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';

function createTestApp() {
  const testApp = express();
  testApp.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        (req as typeof req & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  testApp.use(tenantMiddleware);
  testApp.use(databaseContextMiddleware);
  testApp.use('/api/v1', router);
  testApp.use(globalErrorHandler);
  return testApp;
}

const app = createTestApp();
let httpServer: http.Server | null = null;
let baseUrl = '';

function signMachineToken(scope: readonly WindelsCapability[] = WINDELS_DEFAULT_CAPABILITIES): string {
  return jwt.sign(
    {
      sub: WINDELS_SERVICE_NAME,
      clientId: 'windels-audit-test',
      scope: [...scope],
      type: 'service',
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '15m',
      issuer: 'wmpc',
      audience: 'wmpc-service',
    },
  );
}

async function callApi(
  method: string,
  path: string,
  opts: { headers?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.headers ?? {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

const tenantScopeContext = (tenantId: number): RequestContext => ({
  tenantId,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'test.windelsTenantScope',
  requestId: 'windels-lifecycle-rls-test',
});

let tenantAId = 0;
let tenantBId = 0;
let inactiveTenantId = 0;
let customerAId = 0;
let customerBId = 0;
let nullTenantUserId = 0;
let inactiveUserId = 0;
let vendorAId = 0;
let productAId = 0;
const createdOrderIds: number[] = [];
const createdIntentKeys: string[] = [];
const createdWebhookEventIds: string[] = [];

async function cleanup() {
  if (httpServer) {
    await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
    httpServer = null;
  }
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tIds = [tenantAId, tenantBId, inactiveTenantId].filter(Boolean);
    const uIds = [customerAId, customerBId, nullTenantUserId, inactiveUserId, vendorAId].filter(Boolean);

    if (createdWebhookEventIds.length > 0) {
      await tx.webhookInboundEvent.deleteMany({ where: { event_id: { in: createdWebhookEventIds } } });
    }
    if (tIds.length > 0) {
      await tx.financialDomainEvent.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.settlementAuditEntry.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.bankTransferInstruction.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.vendorSettlement.deleteMany({ where: { tenant_id: { in: tIds } } });
    }
    if (createdIntentKeys.length > 0) {
      const intents = await tx.paymentIntent.findMany({
        where: { intent_key: { in: createdIntentKeys } },
        select: { id: true },
      });
      const iIds = intents.map((i) => i.id);
      if (iIds.length > 0) {
        await tx.routingDecision.deleteMany({ where: { intent_id: { in: iIds } } });
        await tx.paymentAttempt.deleteMany({ where: { intent_id: { in: iIds } } });
        await tx.paymentIntent.deleteMany({ where: { id: { in: iIds } } });
      }
    }
    if (tIds.length > 0) {
      await tx.routingDecision.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.paymentAttempt.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.paymentIntent.deleteMany({ where: { tenant_id: { in: tIds } } });
    }
    if (createdOrderIds.length > 0) {
      await tx.shipment.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      await tx.fulfilmentGroup.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      await tx.commissionRecord.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      await tx.paymentTransaction.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      const escrows = await tx.escrowLedger.findMany({ where: { order_id: { in: createdOrderIds } }, select: { id: true } });
      if (escrows.length > 0) {
        await tx.escrowEvent.deleteMany({ where: { escrow_id: { in: escrows.map((e) => e.id) } } });
        await tx.escrowLedger.deleteMany({ where: { id: { in: escrows.map((e) => e.id) } } });
      }
      await tx.orderStatusHistory.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      await tx.orderItem.deleteMany({ where: { order_id: { in: createdOrderIds } } });
      await tx.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    if (uIds.length > 0) {
      await tx.cartSession.deleteMany({ where: { user_id: { in: uIds } } });
      await tx.notification.deleteMany({ where: { user_id: { in: uIds } } });
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
    }
    if (productAId) {
      await tx.product.deleteMany({ where: { id: productAId } });
    }
    if (uIds.length > 0) {
      await tx.vendorProfile.deleteMany({ where: { user_id: { in: uIds } } });
      await tx.user.deleteMany({ where: { id: { in: uIds } } });
    }
    if (tIds.length > 0) {
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
      await tx.tenant.deleteMany({ where: { id: { in: tIds } } });
    }
  });
}

async function seed() {
  httpServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => httpServer!.once('listening', () => resolve()));
  const port = (httpServer.address() as { port: number }).port;
  baseUrl = `http://127.0.0.1:${port}`;

  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tag = uniq();
    const tA = await tx.tenant.create({
      data: { name: `Windels Audit A ${tag}`, slug: `windels-a-${tag}`, status: 'ACTIVE' },
    });
    const tB = await tx.tenant.create({
      data: { name: `Windels Audit B ${tag}`, slug: `windels-b-${tag}`, status: 'ACTIVE' },
    });
    const tInactive = await tx.tenant.create({
      data: { name: `Windels Inactive ${tag}`, slug: `windels-inact-${tag}`, status: 'SUSPENDED' },
    });
    tenantAId = tA.id;
    tenantBId = tB.id;
    inactiveTenantId = tInactive.id;

    const roles = await tx.role.findMany({
      where: { name: { in: ['CUSTOMER', 'VENDOR'] } },
    });
    const customerRoleId = roles.find((r) => r.name === 'CUSTOMER')!.id;
    const vendorRoleId = roles.find((r) => r.name === 'VENDOR')!.id;

    const custA = await tx.user.create({
      data: {
        email: `windels-custa-${uniq()}@wmpc.test`,
        password_hash: 'x',
        first_name: 'Ada',
        last_name: 'CustomerA',
        role_id: customerRoleId,
        account_status: 'ACTIVE',
        tenant_id: tenantAId,
      },
    });
    customerAId = custA.id;

    const custB = await tx.user.create({
      data: {
        email: `windels-custb-${uniq()}@wmpc.test`,
        password_hash: 'x',
        first_name: 'Bola',
        last_name: 'CustomerB',
        role_id: customerRoleId,
        account_status: 'ACTIVE',
        tenant_id: tenantBId,
      },
    });
    customerBId = custB.id;

    const nullTenantU = await tx.user.create({
      data: {
        email: `windels-nullt-${uniq()}@wmpc.test`,
        password_hash: 'x',
        first_name: 'NullT',
        last_name: 'User',
        role_id: customerRoleId,
        account_status: 'ACTIVE',
        tenant_id: null,
      },
    });
    nullTenantUserId = nullTenantU.id;

    const inactiveU = await tx.user.create({
      data: {
        email: `windels-inactu-${uniq()}@wmpc.test`,
        password_hash: 'x',
        first_name: 'Inact',
        last_name: 'User',
        role_id: customerRoleId,
        account_status: 'SUSPENDED',
        tenant_id: tenantAId,
      },
    });
    inactiveUserId = inactiveU.id;

    const vendA = await tx.user.create({
      data: {
        email: `windels-venda-${uniq()}@wmpc.test`,
        password_hash: 'x',
        first_name: 'Vendor',
        last_name: 'Alpha',
        role_id: vendorRoleId,
        account_status: 'ACTIVE',
        tenant_id: tenantAId,
      },
    });
    vendorAId = vendA.id;

    // `select` is deliberate: this local database's `vendor_profiles` table has
    // drifted from the Prisma model, and returning the full row makes Prisma ask
    // for a column the table does not have ("column `(not available)`").
    await tx.vendorProfile.create({
      data: {
        user_id: vendorAId,
        tenant_id: tenantAId,
        business_name: `Vendor Alpha ${tag}`,
        what_are_you_selling: 'Footwear',
        is_verified: true,
      },
      select: { id: true },
    });

    const prod = await tx.product.create({
      data: {
        vendor_id: vendorAId,
        tenant_id: tenantAId,
        name: `Windels Sneaker ${tag}`,
        slug: `windels-sneaker-${tag}`,
        description: 'End-to-end payment lifecycle test sneaker',
        price: 18000,
        currency: 'NGN',
        stock: 25,
        status: 'ACTIVE',
      },
    });
    productAId = prod.id;
  });
}

describeDb('WINDELS routes & downstream financial event consumers: complete payment lifecycle tenant attribution (FORCE RLS)', () => {
  beforeAllDb(seed);
  afterAllDb(cleanup);

  itDb('enforces WINDELS machine JWT auth, capability checks, and tenant/user header guards (including null-tenant user mismatch)', async () => {
    const fullToken = signMachineToken();
    const readOnlyToken = signMachineToken(['catalog:read']);

    // 1. Missing token -> 401
    const noToken = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: { [WINDELS_HEADERS.userId]: String(customerAId) },
    });
    expect(noToken.status).toBe(401);

    // 2. Insufficient capability -> 403 FORBIDDEN
    const noCap = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${readOnlyToken}`,
        [WINDELS_HEADERS.userId]: String(customerAId),
      },
    });
    expect(noCap.status).toBe(403);

    // 3. Unknown X-Tenant-ID slug -> 404 TENANT_NOT_FOUND; malformed X-WMPC-User-Id -> 400 VALIDATION_ERROR
    const badTenantHdr = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.tenantId]: 'unknown-tenant-slug-xyz',
        [WINDELS_HEADERS.userId]: String(customerAId),
      },
    });
    expect(badTenantHdr.status).toBe(404);

    const badUserHdr = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.userId]: 'not-a-user-id',
      },
    });
    expect(badUserHdr.status).toBe(400);

    // 4. Inactive tenant -> 403 FORBIDDEN
    const inactiveTenantRes = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.tenantId]: String(inactiveTenantId),
        [WINDELS_HEADERS.userId]: String(customerAId),
      },
    });
    expect(inactiveTenantRes.status).toBe(403);

    // 5. Inactive user -> 403 FORBIDDEN
    const inactiveUserRes = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.tenantId]: String(tenantAId),
        [WINDELS_HEADERS.userId]: String(inactiveUserId),
      },
    });
    expect(inactiveUserRes.status).toBe(403);

    // 6. Cross-tenant user (Customer B in Tenant B with X-WMPC-Tenant-Id = Tenant A) -> 403 FORBIDDEN
    const crossTenantUser = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.tenantId]: String(tenantAId),
        [WINDELS_HEADERS.userId]: String(customerBId),
      },
    });
    expect(crossTenantUser.status).toBe(403);

    // 7. User with tenant_id = null when X-WMPC-Tenant-Id = Tenant A -> 403 FORBIDDEN
    const nullTenantMismatch = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: {
        Authorization: `Bearer ${fullToken}`,
        [WINDELS_HEADERS.tenantId]: String(tenantAId),
        [WINDELS_HEADERS.userId]: String(nullTenantUserId),
      },
    });
    expect(nullTenantMismatch.status).toBe(403);
  });

  itDb('attributes tenant_id accurately across cart -> checkout -> payment initiation -> webhook settlement -> downstream settlement/escrow/guardian consumers', async () => {
    const token = signMachineToken();
    const headersA = {
      Authorization: `Bearer ${token}`,
      // Deliberately omit X-WMPC-Tenant-Id so windelsTenantUserGuard derives tenantAId from customerAId
      [WINDELS_HEADERS.userId]: String(customerAId),
    };

    // Step 1: Add item to cart & read cart under FORCE RLS
    const addCart = await callApi('POST', '/api/v1/integrations/windels/cart/items', {
      headers: headersA,
      body: { productId: productAId, quantity: 2 },
    });
    expect(addCart.status).toBe(201);
    expect(addCart.body.data.items).toHaveLength(1);

    const getCartRes = await callApi('GET', '/api/v1/integrations/windels/cart', {
      headers: headersA,
    });
    expect(getCartRes.status).toBe(200);
    expect(getCartRes.body.data.total).toBe(36000);

    // Step 2: Create checkout -> creates Order + PaymentIntent attributed to tenantAId
    const checkoutRes = await callApi('POST', '/api/v1/integrations/windels/checkout', {
      headers: headersA,
      body: {
        shippingAddress: { street: '10 Maitama Way', city: 'Abuja', state: 'FCT', country: 'NG' },
        currency: 'NGN',
      },
    });
    expect(checkoutRes.status).toBe(201);
    const createdOrderDto = checkoutRes.body.data.orders[0].order;
    const createdOrderId = createdOrderDto.orderId ?? createdOrderDto.id;
    createdOrderIds.push(createdOrderId);
    const checkoutIntentDto = checkoutRes.body.data.orders[0].paymentIntent;
    if (checkoutIntentDto?.intentKey || checkoutIntentDto?.intent_key) {
      createdIntentKeys.push(checkoutIntentDto.intentKey ?? checkoutIntentDto.intent_key);
    }

    // Step 3: Initiate WINDELS payment -> creates PaymentIntent with tenant_id = tenantAId
    const initPayRes = await callApi('POST', '/api/v1/integrations/windels/payment/initiate', {
      headers: headersA,
      body: { orderId: createdOrderId, country: 'NG' },
    });
    expect(initPayRes.status).toBe(201);
    const windelsIntentKey: string =
      initPayRes.body.data.paymentIntent.intentKey ?? initPayRes.body.data.paymentIntent.intent_key;
    createdIntentKeys.push(windelsIntentKey);
    createdEventKeysForCleanup(windelsIntentKey);

    // Verify persisted Order and PaymentIntent carry tenant_id = tenantAId and are hidden from Tenant B
    const [orderRowA, intentRowA] = await withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
      const ord = await tx.order.findUnique({ where: { id: createdOrderId } });
      const int = await tx.paymentIntent.findUnique({ where: { intent_key: windelsIntentKey } });
      return [ord, int] as const;
    });
    expect(orderRowA?.tenant_id).toBe(tenantAId);
    expect(intentRowA?.tenant_id).toBe(tenantAId);
    expect(intentRowA?.customer_id).toBe(customerAId);
    expect(intentRowA?.merchant_id).toBe(vendorAId);

    const visibleToBBefore = await withTenantContext(tenantScopeContext(tenantBId), (tx) =>
      tx.paymentIntent.findMany({ where: { intent_key: windelsIntentKey } }),
    );
    expect(visibleToBBefore).toHaveLength(0);

    // Step 4: Check payment status via WINDELS (owner sees verified=false; Customer B gets 403 FORBIDDEN)
    const statusBefore = await callApi(
      'GET',
      `/api/v1/integrations/windels/payment/status?intentKey=${encodeURIComponent(windelsIntentKey)}`,
      { headers: headersA },
    );
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.data.verified).toBe(false);

    const statusCrossUser = await callApi(
      'GET',
      `/api/v1/integrations/windels/payment/status?intentKey=${encodeURIComponent(windelsIntentKey)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          [WINDELS_HEADERS.userId]: String(customerBId),
        },
      },
    );
    expect(statusCrossUser.status).toBe(403);

    // Step 5: Settle payment via public provider webhook (with spoofed X-Tenant-ID = tenantBId)
    const webhookEventId = `evt-windels-${uniq()}`;
    createdWebhookEventIds.push(webhookEventId);
    const origIsConfigured = gateways.PAYSTACK.isConfigured;
    const origVerify = gateways.PAYSTACK.verifyWebhook;
    gateways.PAYSTACK.isConfigured = () => true;
    gateways.PAYSTACK.verifyWebhook = () => ({
      valid: true,
      eventType: 'charge.success',
      reference: windelsIntentKey,
      status: 'SUCCESS',
      amount: Number(orderRowA!.total_amount),
      currency: 'NGN',
      raw: { id: webhookEventId, event: 'charge.success', data: { reference: windelsIntentKey } },
    });
    try {
      const webhookRes = await callApi('POST', '/api/v1/payment-intent-engine/webhooks/PAYSTACK', {
        headers: {
          'X-Tenant-ID': String(tenantBId), // Forged header must be ignored in favor of intent's tenant_id
          'x-paystack-signature': 'sig-valid-test',
        },
        body: { id: webhookEventId, event: 'charge.success', data: { reference: windelsIntentKey } },
      });
      expect(webhookRes.status).toBe(200);
      expect(webhookRes.body.data.intentStatus).toBe('SUCCEEDED');
    } finally {
      gateways.PAYSTACK.isConfigured = origIsConfigured;
      gateways.PAYSTACK.verifyWebhook = origVerify;
    }

    // Step 6: Verify downstream consumers attributed every generated record to tenantAId (and 0 rows to tenantBId)
    const afterStateA = await withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
      const intent = await tx.paymentIntent.findUnique({ where: { intent_key: windelsIntentKey } });
      const order = await tx.order.findUnique({ where: { id: createdOrderId } });
      const domainEvent = await tx.financialDomainEvent.findUnique({
        where: { event_key: `pi:${windelsIntentKey}:succeeded` },
      });
      const settlements = await tx.vendorSettlement.findMany({
        where: { intent_id: intent!.id },
      });
      return { intent, order, domainEvent, settlements };
    });

    expect(afterStateA.intent?.status).toBe('SUCCEEDED');
    expect(afterStateA.intent?.tenant_id).toBe(tenantAId);
    expect(afterStateA.order?.status).toBe('PAID');
    expect(afterStateA.order?.tenant_id).toBe(tenantAId);
    expect(afterStateA.domainEvent?.tenant_id).toBe(tenantAId);
    expect(afterStateA.domainEvent?.status).toBe('DELIVERED');
    expect(afterStateA.settlements.length).toBeGreaterThanOrEqual(1);
    expect(afterStateA.settlements[0].tenant_id).toBe(tenantAId);
    expect(afterStateA.settlements[0].vendor_id).toBe(vendorAId);

    const afterStateB = await withTenantContext(tenantScopeContext(tenantBId), async (tx) => {
      const domainEvents = await tx.financialDomainEvent.findMany({
        where: { event_key: `pi:${windelsIntentKey}:succeeded` },
      });
      const settlements = await tx.vendorSettlement.findMany({
        where: { intent_id: afterStateA.intent!.id },
      });
      return { domainEvents, settlements };
    });
    expect(afterStateB.domainEvents).toHaveLength(0);
    expect(afterStateB.settlements).toHaveLength(0);

    // Step 7: Re-check WINDELS payment status -> now verified: true, status: SUCCEEDED, orderStatus: PAID
    const statusAfter = await callApi(
      'GET',
      `/api/v1/integrations/windels/payment/status?intentKey=${encodeURIComponent(windelsIntentKey)}`,
      { headers: headersA },
    );
    expect(statusAfter.status).toBe(200);
    expect(statusAfter.body.data.verified).toBe(true);
    expect(statusAfter.body.data.status).toBe('SUCCEEDED');
    expect(statusAfter.body.data.orderStatus).toBe('PAID');
  });
});

function createdEventKeysForCleanup(_intentKey: string) {
  // Handled by tenant_id cleanup in cleanup()
}
