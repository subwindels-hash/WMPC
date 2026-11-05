import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { gateways, handleWebhook } from '../src/services/paymentGateway.service.js';

const amount = 25;
let tenantId: number | null = null;
let unrelatedTenantId: number | null = null;
let userId: number | null = null;
let walletId: number | null = null;
let walletCreated = false;
let initialBalance = 0;
let gatewayReference: string | null = null;
let baselineAuditIds: number[] = [];

const requestContext = (requestedTenantId: number | null): RequestContext => ({
  tenantId: requestedTenantId,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'payment-gateway-public-webhook-test',
  requestId: 'payment-gateway-webhook-rls',
});

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (gatewayReference !== null) {
      await tx.walletLedger.deleteMany({ where: { reference: gatewayReference } });
      await tx.paymentTransaction.deleteMany({
        where: { gateway: 'PAYSTACK', gateway_reference: gatewayReference },
      });

      if (walletId !== null) {
        const auditRows = await tx.auditLog.findMany({
          where: {
            user_id: userId,
            action_type: 'wallet_fund',
            entity_type: 'wallet',
            entity_id: walletId,
          },
          select: { id: true },
        });
        const baseline = new Set(baselineAuditIds);
        const createdIds = auditRows.filter((row) => !baseline.has(row.id)).map((row) => row.id);
        if (createdIds.length > 0) {
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
        }

        if (walletCreated) {
          await tx.wallet.deleteMany({ where: { id: walletId } });
        } else {
          await tx.wallet.update({ where: { id: walletId }, data: { balance: initialBalance } });
        }
      }
    }
    if (unrelatedTenantId !== null) {
      await tx.tenant.deleteMany({ where: { id: unrelatedTenantId } });
    }
    tenantId = null;
    unrelatedTenantId = null;
    userId = null;
    walletId = null;
    walletCreated = false;
    initialBalance = 0;
    gatewayReference = null;
    baselineAuditIds = [];
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.findFirst();
    if (!tenant) throw new Error('primary tenant fixture is required');
    tenantId = tenant.id;

    const user = await tx.user.findFirst({
      where: { tenant_id: tenant.id },
      select: { id: true },
    });
    if (!user) throw new Error('tenant-bound user fixture is required');
    userId = user.id;

    let wallet = await tx.wallet.findUnique({ where: { user_id: user.id } });
    if (!wallet) {
      wallet = await tx.wallet.create({
        data: { user_id: user.id, tenant_id: tenant.id, balance: 0 },
      });
      walletCreated = true;
    }
    walletId = wallet.id;
    initialBalance = Number(wallet.balance);
    baselineAuditIds = (await tx.auditLog.findMany({
      where: {
        user_id: user.id,
        action_type: 'wallet_fund',
        entity_type: 'wallet',
        entity_id: wallet.id,
      },
      select: { id: true },
    })).map((row) => row.id);

    const unrelatedTenant = await tx.tenant.create({
      data: {
        name: `Legacy webhook scope test ${uniq()}`,
        slug: `legacy-webhook-scope-${uniq()}`,
      },
    });
    unrelatedTenantId = unrelatedTenant.id;

    gatewayReference = `rls-legacy-webhook-${uniq()}`;
    await tx.paymentTransaction.create({
      data: {
        tenant_id: tenant.id,
        user_id: user.id,
        gateway: 'PAYSTACK',
        gateway_reference: gatewayReference,
        amount,
        currency: 'NGN',
        status: 'INITIATED',
      },
    });
  });
}

describeDb('legacy public payment gateway webhook uses the transaction tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('settles a headerless and forged-tenant webhook exactly once by gateway reference', async () => {
    const targetTenantId = tenantId;
    const forgedTenantId = unrelatedTenantId;
    const targetUserId = userId;
    const targetWalletId = walletId;
    const reference = gatewayReference;
    if (
      targetTenantId === null || forgedTenantId === null || targetUserId === null ||
      targetWalletId === null || reference === null
    ) {
      throw new Error('legacy payment webhook fixtures were not seeded');
    }

    const adapter = gateways.PAYSTACK;
    const originalVerifyWebhook = adapter.verifyWebhook;
    adapter.verifyWebhook = async () => ({ status: 'SUCCESS', reference, amount, currency: 'NGN' });

    try {
      const headerless = await runWithTenantContext(requestContext(null), () =>
        handleWebhook('PAYSTACK', {}, JSON.stringify({ event: 'charge.success', data: { reference } })),
      );
      expect(headerless).toEqual({ handled: true });

      const afterFirstDelivery = await withTenantContext(requestContext(targetTenantId), async (tx) => ({
        transaction: await tx.paymentTransaction.findUnique({
          where: { gateway_gateway_reference: { gateway: 'PAYSTACK', gateway_reference: reference } },
        }),
        wallet: await tx.wallet.findUnique({ where: { id: targetWalletId } }),
        ledger: await tx.walletLedger.findMany({ where: { reference } }),
      }));
      expect(afterFirstDelivery.transaction?.status).toBe('SUCCESS');
      expect(afterFirstDelivery.wallet?.user_id).toBe(targetUserId);
      expect(Number(afterFirstDelivery.wallet?.balance)).toBeCloseTo(initialBalance + amount, 2);
      expect(afterFirstDelivery.ledger).toHaveLength(1);
      expect(afterFirstDelivery.ledger[0]?.tenant_id).toBe(targetTenantId);

      const isolatedFromForgedTenant = await withTenantContext(requestContext(forgedTenantId), async (tx) => ({
        transaction: await tx.paymentTransaction.findUnique({
          where: { gateway_gateway_reference: { gateway: 'PAYSTACK', gateway_reference: reference } },
        }),
        ledger: await tx.walletLedger.findMany({ where: { reference } }),
      }));
      expect(isolatedFromForgedTenant.transaction).toBeNull();
      expect(isolatedFromForgedTenant.ledger).toHaveLength(0);

      const forgedTenantReplay = await runWithTenantContext(requestContext(forgedTenantId), () =>
        handleWebhook('PAYSTACK', { 'x-tenant-id': String(forgedTenantId) }, JSON.stringify({ event: 'charge.success', data: { reference } })),
      );
      expect(forgedTenantReplay).toEqual({ handled: true });

      const afterReplay = await withTenantContext(requestContext(targetTenantId), async (tx) => ({
        transaction: await tx.paymentTransaction.findUnique({
          where: { gateway_gateway_reference: { gateway: 'PAYSTACK', gateway_reference: reference } },
        }),
        wallet: await tx.wallet.findUnique({ where: { id: targetWalletId } }),
        ledger: await tx.walletLedger.findMany({ where: { reference } }),
      }));
      expect(afterReplay.transaction?.status).toBe('SUCCESS');
      expect(Number(afterReplay.wallet?.balance)).toBeCloseTo(initialBalance + amount, 2);
      expect(afterReplay.ledger).toHaveLength(1);
    } finally {
      adapter.verifyWebhook = originalVerifyWebhook;
    }
  }, 60_000);
});
