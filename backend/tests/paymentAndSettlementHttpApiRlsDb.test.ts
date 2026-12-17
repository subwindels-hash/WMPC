import http from 'node:http';
import express from 'express';
import { expect } from 'vitest';
import { router } from '../src/routes/index.js';
import '../src/services/financialEventConsumers.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';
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
import { createPaymentIntentForOrder } from '../src/services/order.service.js';
import { initiatePayment } from '../src/services/windels/windels.gateway.service.js';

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

class HttpRequestBuilder implements PromiseLike<{ status: number; body: any }> {
  private headers: Record<string, string> = { 'content-type': 'application/json' };
  private payload: unknown = undefined;

  constructor(
    private readonly method: string,
    private readonly path: string,
  ) {}

  set(key: string, value: string): this {
    this.headers[key] = value;
    return this;
  }

  send(body: unknown): this {
    this.payload = body;
    return this;
  }

  then<TResult1 = { status: number; body: any }, TResult2 = never>(
    onfulfilled?: ((value: { status: number; body: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<{ status: number; body: any }> {
    const res = await fetch(`${baseUrl}${this.path}`, {
      method: this.method,
      headers: this.headers,
      body: this.payload !== undefined ? JSON.stringify(this.payload) : undefined,
    });
    const text = await res.text();
    let parsed: any = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }
    return { status: res.status, body: parsed };
  }
}

function request(_app: unknown) {
  return {
    get: (path: string) => new HttpRequestBuilder('GET', path),
    post: (path: string) => new HttpRequestBuilder('POST', path),
    put: (path: string) => new HttpRequestBuilder('PUT', path),
    patch: (path: string) => new HttpRequestBuilder('PATCH', path),
    delete: (path: string) => new HttpRequestBuilder('DELETE', path),
  };
}

interface SeededIdentity {
  id: number;
  email: string;
  roleId: number;
  roleName: string;
  tenantId: number | null;
  token: string;
}

let tenantAId = 0;
let tenantBId = 0;
let customerA!: SeededIdentity;
let customerB!: SeededIdentity;
let vendorA!: SeededIdentity;
let vendorB!: SeededIdentity;
let adminA!: SeededIdentity;
let adminB!: SeededIdentity;
let superAdmin!: SeededIdentity;
let orderAId = 0;
let orderANumber = '';
let orderBId = 0;
let orderBNumber = '';
let intentAId = 0;
let intentAKey = '';
let intentBId = 0;
let intentBKey = '';
let reconRecordAId = 0;
let reconRecordBId = 0;
let accountAId = 0;
let accountBId = 0;
let settlementAId = 0;
let settlementBId = 0;
let eventAId = 0;
let eventBId = 0;

const createdIntentKeys: string[] = [];
const createdSettlementRefs: string[] = [];
const createdEventKeys: string[] = [];

const tenantScopeContext = (tenantId: number): RequestContext => ({
  tenantId,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'test.tenantScope',
  requestId: 'payment-settlement-http-rls-test',
});

async function cleanup() {
  if (httpServer) {
    await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
    httpServer = null;
  }
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (createdEventKeys.length > 0) {
      await tx.financialDomainEvent.deleteMany({
        where: { event_key: { in: createdEventKeys } },
      });
    }
    if (createdSettlementRefs.length > 0) {
      const settlements = await tx.vendorSettlement.findMany({
        where: { settlement_ref: { in: createdSettlementRefs } },
        select: { id: true },
      });
      const sIds = settlements.map((s) => s.id);
      if (sIds.length > 0) {
        await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: sIds } } });
        await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: sIds } } });
        await tx.vendorSettlement.deleteMany({ where: { id: { in: sIds } } });
      }
    }
    if (vendorA?.id || vendorB?.id) {
      const vIds = [vendorA?.id, vendorB?.id].filter((v): v is number => Boolean(v));
      const vSettle = await tx.vendorSettlement.findMany({
        where: { vendor_id: { in: vIds } },
        select: { id: true },
      });
      const vsIds = vSettle.map((s) => s.id);
      if (vsIds.length > 0) {
        await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: vsIds } } });
        await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: vsIds } } });
        await tx.vendorSettlement.deleteMany({ where: { id: { in: vsIds } } });
      }
      await tx.vendorSettlementAccount.deleteMany({ where: { vendor_id: { in: vIds } } });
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
        await tx.paymentDispute.deleteMany({ where: { intent_id: { in: iIds } } });
        await tx.reconciliationCase.deleteMany({ where: { record_id: { in: [reconRecordAId, reconRecordBId].filter(Boolean) } } });
        await tx.reconciliationRecord.deleteMany({ where: { intent_id: { in: iIds } } });
        await tx.paymentIntent.deleteMany({ where: { id: { in: iIds } } });
      }
    }
    if (orderAId || orderBId) {
      const oIds = [orderAId, orderBId].filter(Boolean);
      await tx.order.deleteMany({ where: { id: { in: oIds } } });
    }
    const uIds = [
      customerA?.id,
      customerB?.id,
      vendorA?.id,
      vendorB?.id,
      adminA?.id,
      adminB?.id,
      superAdmin?.id,
    ].filter((u): u is number => Boolean(u));
    if (uIds.length > 0) {
      await tx.user.deleteMany({ where: { id: { in: uIds } } });
    }
    if (tenantAId || tenantBId) {
      const tIds = [tenantAId, tenantBId].filter(Boolean);
      await tx.settlementBatch.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.financialDomainEvent.deleteMany({
        where: { tenant_id: { in: tIds } },
      });
      await tx.settlementAuditEntry.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.settlementFundsCheck.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.bankTransferInstruction.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.vendorSettlement.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.vendorSettlementAccount.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.routingDecision.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.paymentAttempt.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.paymentDispute.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.reconciliationCase.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.reconciliationRecord.deleteMany({ where: { tenant_id: { in: tIds } } });
      await tx.paymentIntent.deleteMany({ where: { tenant_id: { in: tIds } } });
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
    const tenantA = await tx.tenant.create({
      data: { name: `Audit Tenant A ${tag}`, slug: `audit-ta-${tag}`, status: 'ACTIVE' },
    });
    const tenantB = await tx.tenant.create({
      data: { name: `Audit Tenant B ${tag}`, slug: `audit-tb-${tag}`, status: 'ACTIVE' },
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    const roles = await tx.role.findMany({
      where: { name: { in: ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'] } },
    });
    const roleMap = new Map(roles.map((r) => [r.name, r.id]));

    async function makeUser(
      label: string,
      roleName: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN',
      tenantId: number | null,
    ): Promise<SeededIdentity> {
      const roleId = roleMap.get(roleName)!;
      const email = `${label}-${ uniq()}@wmpc.test`;
      const u = await tx.user.create({
        data: {
          email,
          password_hash: 'x',
          first_name: label,
          last_name: 'Audit',
          role_id: roleId,
          account_status: 'ACTIVE',
          tenant_id: tenantId,
          email_verified: true,
        },
      });
      return {
        id: u.id,
        email,
        roleId,
        roleName,
        tenantId,
        token: signAccessToken({ tokenVersion: 0,
          userId: u.id,
          email,
          roleId,
          roleName,
        }),
      };
    }

    customerA = await makeUser('custA', 'CUSTOMER', tenantAId);
    customerB = await makeUser('custB', 'CUSTOMER', tenantBId);
    vendorA = await makeUser('vendA', 'VENDOR', tenantAId);
    vendorB = await makeUser('vendB', 'VENDOR', tenantBId);
    adminA = await makeUser('admA', 'ADMIN', tenantAId);
    adminB = await makeUser('admB', 'ADMIN', tenantBId);
    superAdmin = await makeUser('supAdm', 'SUPER_ADMIN', null);

    orderANumber = `ORD-A-${uniq()}`;
    const orderA = await tx.order.create({
      data: {
        order_number: orderANumber,
        customer_id: customerA.id,
        vendor_id: vendorA.id,
        tenant_id: tenantAId,
        status: 'PENDING',
        payment_method: 'PAYSTACK',
        subtotal: 15000,
        total_amount: 15000,
        currency: 'NGN',
        shipping_address: { city: 'Abuja', country: 'NG' },
      },
    });
    orderAId = orderA.id;

    orderBNumber = `ORD-B-${uniq()}`;
    const orderB = await tx.order.create({
      data: {
        order_number: orderBNumber,
        customer_id: customerB.id,
        vendor_id: vendorB.id,
        tenant_id: tenantBId,
        status: 'PENDING',
        payment_method: 'PAYSTACK',
        subtotal: 25000,
        total_amount: 25000,
        currency: 'NGN',
        shipping_address: { city: 'Lagos', country: 'NG' },
      },
    });
    orderBId = orderB.id;

    intentAKey = `PI-SEED-A-${uniq()}`;
    createdIntentKeys.push(intentAKey);
    const iA = await tx.paymentIntent.create({
      data: {
        intent_key: intentAKey,
        tenant_id: tenantAId,
        customer_id: customerA.id,
        merchant_id: vendorA.id,
        order_id: orderAId,
        amount: 15000,
        currency: 'NGN',
        payment_method: 'card',
        selected_provider: 'PAYSTACK',
        status: 'CREATED',
      },
    });
    intentAId = iA.id;

    intentBKey = `PI-SEED-B-${uniq()}`;
    createdIntentKeys.push(intentBKey);
    const iB = await tx.paymentIntent.create({
      data: {
        intent_key: intentBKey,
        tenant_id: tenantBId,
        customer_id: customerB.id,
        merchant_id: vendorB.id,
        order_id: orderBId,
        amount: 25000,
        currency: 'NGN',
        payment_method: 'card',
        selected_provider: 'PAYSTACK',
        status: 'CREATED',
      },
    });
    intentBId = iB.id;

    const rA = await tx.reconciliationRecord.create({
      data: {
        tenant_id: tenantAId,
        intent_id: intentAId,
        provider_transaction_id: `REF-A-${uniq()}`,
        wmpc_amount: 15000,
        provider_amount: 14000,
        match: false,
        discrepancy: 1000,
        status: 'AMOUNT_MISMATCH',
      },
    });
    reconRecordAId = rA.id;

    const rB = await tx.reconciliationRecord.create({
      data: {
        tenant_id: tenantBId,
        intent_id: intentBId,
        provider_transaction_id: `REF-B-${uniq()}`,
        wmpc_amount: 25000,
        provider_amount: 20000,
        match: false,
        discrepancy: 5000,
        status: 'AMOUNT_MISMATCH',
      },
    });
    reconRecordBId = rB.id;

    const accA = await tx.vendorSettlementAccount.create({
      data: {
        tenant_id: tenantAId,
        vendor_id: vendorA.id,
        legal_business_name: 'Vendor A Ltd',
        settlement_currency: 'NGN',
        bank_country: 'NG',
        bank_name: 'Access Bank',
        bank_account_identifier: '0123456789',
        account_holder_name: 'Vendor A Ltd',
        verification_status: 'VERIFIED',
        is_active: true,
      },
    });
    accountAId = accA.id;

    const accB = await tx.vendorSettlementAccount.create({
      data: {
        tenant_id: tenantBId,
        vendor_id: vendorB.id,
        legal_business_name: 'Vendor B Ltd',
        settlement_currency: 'NGN',
        bank_country: 'NG',
        bank_name: 'GTBank',
        bank_account_identifier: '9876543210',
        account_holder_name: 'Vendor B Ltd',
        verification_status: 'VERIFIED',
        is_active: true,
      },
    });
    accountBId = accB.id;

    const sRefA = `SET-SEED-A-${uniq()}`;
    createdSettlementRefs.push(sRefA);
    const sA = await tx.vendorSettlement.create({
      data: {
        settlement_ref: sRefA,
        tenant_id: tenantAId,
        vendor_id: vendorA.id,
        order_id: orderAId,
        intent_id: intentAId,
        vendor_category: 'VERIFIED',
        product_type: 'PHYSICAL',
        gross_amount: 15000,
        wmpc_fee: 750,
        processing_fee: 225,
        affiliate_commission: 0,
        tax: 56.25,
        refund_adjustment: 0,
        other_fees: 0,
        net_amount: 13968.75,
        currency: 'NGN',
        settlement_currency: 'NGN',
        settlement_date: new Date(),
        status: 'ELIGIBLE',
      },
    });
    settlementAId = sA.id;

    const sRefB = `SET-SEED-B-${uniq()}`;
    createdSettlementRefs.push(sRefB);
    const sB = await tx.vendorSettlement.create({
      data: {
        settlement_ref: sRefB,
        tenant_id: tenantBId,
        vendor_id: vendorB.id,
        order_id: orderBId,
        intent_id: intentBId,
        vendor_category: 'VERIFIED',
        product_type: 'PHYSICAL',
        gross_amount: 25000,
        wmpc_fee: 1250,
        processing_fee: 375,
        affiliate_commission: 0,
        tax: 93.75,
        refund_adjustment: 0,
        other_fees: 0,
        net_amount: 23281.25,
        currency: 'NGN',
        settlement_currency: 'NGN',
        settlement_date: new Date(),
        status: 'ELIGIBLE',
      },
    });
    settlementBId = sB.id;

    const eKeyA = `fevt-a-${uniq()}`;
    createdEventKeys.push(eKeyA);
    const eA = await tx.financialDomainEvent.create({
      data: {
        event_key: eKeyA,
        event_type: 'settlement.approved',
        emitted_by: 'vendor_settlement',
        aggregate_type: 'settlement',
        aggregate_id: sRefA,
        tenant_id: tenantAId,
        payload: { vendor_id: vendorA.id, settlement_ref: sRefA, net_amount: 13275 },
        status: 'DELIVERED',
      },
    });
    eventAId = eA.id;

    const eKeyB = `fevt-b-${uniq()}`;
    createdEventKeys.push(eKeyB);
    const eB = await tx.financialDomainEvent.create({
      data: {
        event_key: eKeyB,
        event_type: 'settlement.approved',
        emitted_by: 'vendor_settlement',
        aggregate_type: 'settlement',
        aggregate_id: sRefB,
        tenant_id: tenantBId,
        payload: { vendor_id: vendorB.id, settlement_ref: sRefB, net_amount: 22125 },
        status: 'DELIVERED',
      },
    });
    eventBId = eB.id;
  });
}

describeDb('HTTP/API + FORCE RLS verification: Payment Intent Engine, Callers, Settlements & Admin Routes', () => {
  beforeAllDb(seed);
  afterAllDb(cleanup);

  itDb('rejects unauthenticated requests and X-Tenant-ID / JWT user.tenant_id mismatches with 401/403', async () => {
    const unauth = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .send({ intentKey: `PI-UNAUTH-${uniq()}`, amount: 5000 });
    expect(unauth.status).toBe(401);

    // Authenticated Customer A (tenantA) sending X-Tenant-ID for tenantB -> 403 TENANT_MISMATCH
    const headerMismatch = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`)
      .set('X-Tenant-ID', String(tenantBId))
      .send({ intentKey: `PI-HDR-MISMATCH-${uniq()}`, amount: 5000 });
    expect(headerMismatch.status).toBe(403);
    expect(headerMismatch.body.error?.code).toBe('TENANT_MISMATCH');

    // Authenticated Customer A sending body.tenantId = tenantBId -> 403 TENANT_MISMATCH
    const bodyMismatch = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({
        intentKey: `PI-BODY-MISMATCH-${uniq()}`,
        tenantId: tenantBId,
        amount: 5000,
      });
    expect(bodyMismatch.status).toBe(403);
    expect(bodyMismatch.body.error?.code).toBe('TENANT_MISMATCH');
  });

  itDb('creates Payment Intent via HTTP, derives user tenant when header omitted, and blocks cross-user/cross-record spoofing', async () => {
    const validKey = `PI-HTTP-VALID-${uniq()}`;
    createdIntentKeys.push(validKey);

    // Headerless request from Customer A derives tenantAId automatically
    const created = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({
        intentKey: validKey,
        orderId: orderAId,
        merchantId: vendorA.id,
        amount: 15000,
        currency: 'NGN',
        paymentMethod: 'card',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.tenant_id).toBe(tenantAId);
    expect(created.body.data.customer_id).toBe(customerA.id);
    expect(created.body.data.order_id).toBe(orderAId);

    // Verify FORCE RLS visibility: Tenant A sees the intent + routing decision; Tenant B sees 0 rows
    const visibleToB = await withTenantContext(tenantScopeContext(tenantBId), (tx) =>
      tx.paymentIntent.findMany({ where: { intent_key: validKey } }),
    );
    expect(visibleToB).toHaveLength(0);

    // Customer A cannot spoof customerId = customerB.id
    const spoofCustomer = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({
        intentKey: `PI-SPOOF-CUST-${uniq()}`,
        customerId: customerB.id,
        amount: 5000,
      });
    expect(spoofCustomer.status).toBe(403);

    // Customer A cannot link Tenant B's orderId
    const crossOrder = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({
        intentKey: `PI-CROSS-ORD-${uniq()}`,
        orderId: orderBId,
        amount: 25000,
      });
    expect(crossOrder.status).toBe(403);
    expect(crossOrder.body.error?.code).toBe('TENANT_MISMATCH');

    // Admin A cannot link Tenant B's merchantId to a Tenant A payment intent
    const crossMerchant = await request(app)
      .post('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        intentKey: `PI-CROSS-MERCH-${uniq()}`,
        customerId: customerA.id,
        merchantId: vendorB.id,
        amount: 15000,
      });
    expect(crossMerchant.status).toBe(403);
    expect(crossMerchant.body.error?.code).toBe('TENANT_MISMATCH');
  });

  itDb('verifies payment callers (order.service.createPaymentIntentForOrder & windels.gateway.initiatePayment) propagate tenant_id under FORCE RLS', async () => {
    const orderIntent = await withTenantContext(tenantScopeContext(tenantAId), () =>
      createPaymentIntentForOrder({
        id: orderAId,
        order_number: `${orderANumber}-CALLER`,
        customer_id: customerA.id,
        vendor_id: vendorA.id,
        tenant_id: tenantAId,
        total_amount: 15000,
        currency: 'NGN',
        payment_method: 'PAYSTACK',
        shipping_address: { country: 'NG' },
      }),
    );
    expect(orderIntent).toBeTruthy();
    if (orderIntent) {
      createdIntentKeys.push(orderIntent.intent_key);
      expect(orderIntent.tenant_id).toBe(tenantAId);
    }

    const windelsInitiated = await withTenantContext(tenantScopeContext(tenantAId), () =>
      initiatePayment(customerA.id, {
        orderId: orderAId,
        country: 'NG',
      }),
    );
    const windelsIntentKey = windelsInitiated.paymentIntent.intentKey ?? windelsInitiated.paymentIntent.intent_key;
    createdIntentKeys.push(windelsIntentKey);
    const persistedWindels = await withTenantContext(tenantScopeContext(tenantAId), (tx) =>
      tx.paymentIntent.findUnique({ where: { intent_key: windelsIntentKey } }),
    );
    expect(persistedWindels?.tenant_id).toBe(tenantAId);
    expect(persistedWindels?.customer_id).toBe(customerA.id);
    expect(persistedWindels?.order_id).toBe(orderAId);
  });

  itDb('enforces tenant isolation, ownership, and admin RBAC across Payment Intent reads, execution, confirmation, and admin routes', async () => {
    // Customer A listing intents only sees Customer A's intents in Tenant A
    const listA = await request(app)
      .get('/api/v1/payment-intent-engine/intents')
      .set('Authorization', `Bearer ${customerA.token}`);
    expect(listA.status).toBe(200);
    const listIds = (listA.body.data as Array<{ id: number; tenant_id: number; customer_id: number }>).map(
      (i) => i.id,
    );
    expect(listIds).toContain(intentAId);
    expect(listIds).not.toContain(intentBId);

    // Customer A requesting ?tenantId=tenantBId -> 403 TENANT_MISMATCH
    const listCrossTenant = await request(app)
      .get(`/api/v1/payment-intent-engine/intents?tenantId=${tenantBId}`)
      .set('Authorization', `Bearer ${customerA.token}`);
    expect(listCrossTenant.status).toBe(403);
    expect(listCrossTenant.body.error?.code).toBe('TENANT_MISMATCH');

    // Customer A confirming Tenant B's intent -> 403 TENANT_MISMATCH
    const getCross = await request(app)
      .post(`/api/v1/payment-intent-engine/intents/${intentBId}/confirm`)
      .set('Authorization', `Bearer ${customerA.token}`);
    expect(getCross.status).toBe(403);
    expect(getCross.body.error?.code).toBe('TENANT_MISMATCH');

    // Non-admin Customer A attempting admin status transition -> 403 FORBIDDEN
    const customerTransition = await request(app)
      .patch(`/api/v1/payment-intent-engine/intents/${intentAId}/status`)
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({ status: 'SUCCEEDED' });
    expect(customerTransition.status).toBe(403);

    // Admin A attempting to transition Tenant B's intent -> 403 TENANT_MISMATCH
    const adminCrossTransition = await request(app)
      .patch(`/api/v1/payment-intent-engine/intents/${intentBId}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'FAILED' });
    expect(adminCrossTransition.status).toBe(403);
    expect(adminCrossTransition.body.error?.code).toBe('TENANT_MISMATCH');

    // Customer B attempting to execute Customer A's intent -> 403 TENANT_MISMATCH / FORBIDDEN
    const crossExecute = await request(app)
      .post(`/api/v1/payment-intent-engine/intents/${intentAId}/execute`)
      .set('Authorization', `Bearer ${customerB.token}`)
      .send({ email: customerB.email });
    expect(crossExecute.status).toBe(403);

    // Customer A executing own intent in Tenant A -> 200
    const execOk = await request(app)
      .post(`/api/v1/payment-intent-engine/intents/${intentAId}/execute`)
      .set('Authorization', `Bearer ${customerA.token}`)
      .send({ email: customerA.email });
    expect(execOk.status).toBe(200);
    expect(execOk.body.data.intentId).toBe(intentAId);

    // Admin routes reject non-admins (Customer A & Vendor A)
    for (const path of [
      '/api/v1/payment-intent-engine/providers',
      '/api/v1/payment-intent-engine/geo-rules',
      '/api/v1/payment-intent-engine/reconciliation',
      '/api/v1/payment-intent-engine/reconciliation-cases',
      '/api/v1/payment-intent-engine/disputes',
      '/api/v1/payment-intent-engine/webhooks',
    ]) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${customerA.token}`);
      expect(res.status).toBe(403);
    }

    // Admin A cannot create a dispute on Tenant B's intent -> 403 TENANT_MISMATCH
    const crossDispute = await request(app)
      .post('/api/v1/payment-intent-engine/disputes')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        intentId: intentBId,
        provider: 'PAYSTACK',
        amount: 25000,
        reason: 'cross-tenant dispute test',
      });
    expect(crossDispute.status).toBe(403);
    expect(crossDispute.body.error?.code).toBe('TENANT_MISMATCH');

    // Admin A cannot create a reconciliation case linking Tenant B's reconciliation record
    const crossReconCase = await request(app)
      .post('/api/v1/payment-intent-engine/reconciliation-cases')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        recordId: reconRecordBId,
        caseType: 'AMOUNT_MISMATCH',
        detail: 'cross-tenant recon case test',
      });
    expect(crossReconCase.status).toBe(403);
    expect(crossReconCase.body.error?.code).toBe('TENANT_MISMATCH');

    // Admin A creating reconciliation case for Tenant A's record succeeds (201)
    const validReconCase = await request(app)
      .post('/api/v1/payment-intent-engine/reconciliation-cases')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        recordId: reconRecordAId,
        caseType: 'AMOUNT_MISMATCH',
        detail: 'valid tenant A recon case',
      });
    expect(validReconCase.status).toBe(201);
    expect(validReconCase.body.data.tenant_id).toBe(tenantAId);
  });

  itDb('enforces vendor ownership, admin RBAC, and cross-record tenant guards on Vendor Settlements & Financial Events routes', async () => {
    // Vendor A cannot upsert settlement account for Vendor B -> 403 FORBIDDEN
    const crossVendorAcc = await request(app)
      .post('/api/v1/vendor-settlements/accounts')
      .set('Authorization', `Bearer ${vendorA.token}`)
      .send({
        vendorId: vendorB.id,
        legalBusinessName: 'Spoof Ltd',
      });
    expect(crossVendorAcc.status).toBe(403);

    // Vendor A cannot self-verify a settlement account (`verificationStatus: 'VERIFIED'`) -> 403 FORBIDDEN
    const selfVerifyAcc = await request(app)
      .post('/api/v1/vendor-settlements/accounts')
      .set('Authorization', `Bearer ${vendorA.token}`)
      .send({
        vendorId: vendorA.id,
        legalBusinessName: 'Self Verify Ltd',
        verificationStatus: 'VERIFIED',
      });
    expect(selfVerifyAcc.status).toBe(403);

    // Vendor A cannot create a settlement directly -> 403 FORBIDDEN
    const vendorCreateSettlement = await request(app)
      .post('/api/v1/vendor-settlements/settlements')
      .set('Authorization', `Bearer ${vendorA.token}`)
      .send({
        vendorId: vendorA.id,
        vendorCategory: 'VERIFIED',
        grossAmount: 10000,
      });
    expect(vendorCreateSettlement.status).toBe(403);

    // Admin A cannot create a settlement linking Tenant B's orderId or intentId -> 403 TENANT_MISMATCH
    const crossOrderSettlement = await request(app)
      .post('/api/v1/vendor-settlements/settlements')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        vendorId: vendorA.id,
        vendorCategory: 'VERIFIED',
        orderId: orderBId,
        grossAmount: 15000,
      });
    expect(crossOrderSettlement.status).toBe(403);
    expect(crossOrderSettlement.body.error?.code).toBe('TENANT_MISMATCH');

    const crossIntentSettlement = await request(app)
      .post('/api/v1/vendor-settlements/settlements')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        vendorId: vendorA.id,
        vendorCategory: 'VERIFIED',
        intentId: intentBId,
        grossAmount: 15000,
      });
    expect(crossIntentSettlement.status).toBe(403);
    expect(crossIntentSettlement.body.error?.code).toBe('TENANT_MISMATCH');

    // Admin A creating settlement for Vendor A + Order A + Intent A succeeds (201)
    const validSettlement = await request(app)
      .post('/api/v1/vendor-settlements/settlements')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        vendorId: vendorA.id,
        vendorCategory: 'VERIFIED',
        orderId: orderAId,
        intentId: intentAId,
        grossAmount: 15000,
      });
    expect(validSettlement.status).toBe(201);
    expect(validSettlement.body.data.tenant_id).toBe(tenantAId);
    createdSettlementRefs.push(validSettlement.body.data.settlement_ref);

    // Vendor A listing settlements only sees Vendor A's settlements in Tenant A
    const vendorList = await request(app)
      .get('/api/v1/vendor-settlements/settlements')
      .set('Authorization', `Bearer ${vendorA.token}`);
    expect(vendorList.status).toBe(200);
    const sIds = (vendorList.body.data as Array<{ id: number }>).map((s) => s.id);
    expect(sIds).toContain(settlementAId);
    expect(sIds).not.toContain(settlementBId);

    // Vendor A querying ?vendorId=vendorB.id -> 403 FORBIDDEN
    const vendorCrossQuery = await request(app)
      .get(`/api/v1/vendor-settlements/settlements?vendorId=${vendorB.id}`)
      .set('Authorization', `Bearer ${vendorA.token}`);
    expect(vendorCrossQuery.status).toBe(403);

    // Admin A attempting to approve or hold Tenant B's settlement -> 403 TENANT_MISMATCH
    const crossApprove = await request(app)
      .post(`/api/v1/vendor-settlements/settlements/${settlementBId}/approve`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ approvedBy: adminA.email });
    expect(crossApprove.status).toBe(403);
    expect(crossApprove.body.error?.code).toBe('TENANT_MISMATCH');

    // Admin A attempting to batch Tenant B's settlement -> 403 TENANT_MISMATCH
    const crossBatch = await request(app)
      .post('/api/v1/vendor-settlements/batches')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        settlementIds: [settlementAId, settlementBId],
        totalAmount: 37250,
      });
    expect(crossBatch.status).toBe(403);
    expect(crossBatch.body.error?.code).toBe('TENANT_MISMATCH');

    // Financial Events routes: Vendor A rejected (403 FORBIDDEN); Admin A blocked from reading/replaying Tenant B event (403 TENANT_MISMATCH)
    const vendorFinEvents = await request(app)
      .get('/api/v1/financial-events')
      .set('Authorization', `Bearer ${vendorA.token}`);
    expect(vendorFinEvents.status).toBe(403);

    const adminCrossEventGet = await request(app)
      .get(`/api/v1/financial-events/${eventBId}`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(adminCrossEventGet.status).toBe(403);
    expect(adminCrossEventGet.body.error?.code).toBe('TENANT_MISMATCH');

    const adminCrossEventReplay = await request(app)
      .post(`/api/v1/financial-events/${eventBId}/replay`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(adminCrossEventReplay.status).toBe(403);
    expect(adminCrossEventReplay.body.error?.code).toBe('TENANT_MISMATCH');

    const adminOwnEventGet = await request(app)
      .get(`/api/v1/financial-events/${eventAId}`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(adminOwnEventGet.status).toBe(200);
    expect(adminOwnEventGet.body.data.id).toBe(eventAId);
  });
});
