import { beforeEach, expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { gateways, handleWebhook } from '../src/services/paymentGateway.service.js';

// Settlement-gating tests for the shared payment verification hardening.
// A provider-reported SUCCESS alone must NEVER authorise fulfilment / wallet
// credit: the exact reference, amount, currency and final captured state must
// match the persisted PaymentTransaction. On mismatch: no settlement, and a
// reconciliation_record + audit trail are written for manual review.
//
// Gated behind WMPC_RUN_DB_TESTS=1 (skipped offline).

const amount = 125;
let tenantId: number | null = null;
let userId: number | null = null;
let walletId: number | null = null;
let walletCreated = false;
let initialBalance = 0;
const createdReferences: string[] = [];

const requestContext = (requestedTenantId: number | null): RequestContext => ({
  tenantId: requestedTenantId,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'payment-gateway-verification-test',
  requestId: 'payment-gateway-verification-rls',
});

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (createdReferences.length > 0) {
      await tx.walletLedger.deleteMany({ where: { reference: { in: createdReferences } } });
      await tx.paymentTransaction.deleteMany({
        where: { gateway: 'PAYSTACK', gateway_reference: { in: createdReferences } },
      });
      await tx.reconciliationRecord.deleteMany({
        where: { provider_transaction_id: { in: createdReferences } },
      });
    }
    if (walletId !== null) {
      if (walletCreated) {
        await tx.wallet.deleteMany({ where: { id: walletId } });
      } else {
        await tx.wallet.update({ where: { id: walletId }, data: { balance: initialBalance } });
      }
    }
    walletId = null;
    walletCreated = false;
    initialBalance = 0;
    createdReferences.length = 0;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.findFirst();
    if (!tenant) throw new Error('primary tenant fixture is required');
    tenantId = tenant.id;
    const user = await tx.user.findFirst({ where: { tenant_id: tenant.id }, select: { id: true } });
    if (!user) throw new Error('tenant-bound user fixture is required');
    userId = user.id;
    let wallet = await tx.wallet.findUnique({ where: { user_id: user.id } });
    if (!wallet) {
      wallet = await tx.wallet.create({ data: { user_id: user.id, tenant_id: tenant.id, balance: 0 } });
      walletCreated = true;
    }
    walletId = wallet.id;
    initialBalance = Number(wallet.balance);
  });
}

async function createTransaction(): Promise<{ reference: string }> {
  const reference = `verify-${uniq()}`;
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.paymentTransaction.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        gateway: 'PAYSTACK',
        gateway_reference: reference,
        amount,
        currency: 'NGN',
        status: 'INITIATED',
      },
    });
  });
  createdReferences.push(reference);
  return { reference };
}

function mockWebhook(result: unknown): () => void {
  const adapter = gateways.PAYSTACK;
  const originalIsConfigured = adapter.isConfigured;
  const originalVerifyWebhook = adapter.verifyWebhook;
  adapter.isConfigured = () => true;
  adapter.verifyWebhook = async () => result as never;
  return () => {
    adapter.isConfigured = originalIsConfigured;
    adapter.verifyWebhook = originalVerifyWebhook;
  };
}

async function deliver(reference: string) {
  return runWithTenantContext(requestContext(null), () =>
    handleWebhook('PAYSTACK', {}, JSON.stringify({ event: 'charge.success', data: { reference } })),
  );
}

async function readState(reference: string) {
  return withTenantContext(requestContext(tenantId), async (tx) => ({
    transaction: await tx.paymentTransaction.findUnique({
      where: { gateway_gateway_reference: { gateway: 'PAYSTACK', gateway_reference: reference } },
    }),
    wallet: walletId !== null ? await tx.wallet.findUnique({ where: { id: walletId } }) : null,
    ledger: await tx.walletLedger.findMany({ where: { reference } }),
    recon: await tx.reconciliationRecord.findMany({ where: { provider_transaction_id: reference } }),
  }));
}

describeDb('payment gateway settlement is gated on trusted-invoice verification', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  // Every test in this suite shares one wallet fixture, so the balance credit
  // from one test leaked into the next: the mismatch/overpayment tests asserted
  // `initialBalance` after an earlier test had already credited 125, and the
  // duplicate-callback test expected 125 but saw 250. Reset the shared wallet to
  // the seeded baseline (and drop this run's ledger rows) before each test so
  // each one proves its own settlement decision.
  beforeEach(async () => {
    if (walletId === null) return;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.walletLedger.deleteMany({ where: { reference: { in: createdReferences } } });
      await tx.wallet.update({ where: { id: walletId as number }, data: { balance: initialBalance } });
    });
  });

  afterAllDb(cleanup, 60_000);

  itDb('settles a valid verified payment and credits the wallet once', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, amount, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).toBe('SUCCESS');
      expect(Number(state.wallet?.balance)).toBeCloseTo(initialBalance + amount, 2);
      expect(state.ledger).toHaveLength(1);
      expect(state.recon).toHaveLength(0);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses settlement on an amount mismatch and records a reconciliation', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, amount: 100, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).not.toBe('SUCCESS');
      expect(Number(state.wallet?.balance)).toBeCloseTo(initialBalance, 2);
      expect(state.ledger).toHaveLength(0);
      expect(state.recon).toHaveLength(1);
      expect(state.recon[0]?.status).toBe('MISMATCHED');
      expect(Number(state.recon[0]?.wmpc_amount)).toBe(amount);
      expect(Number(state.recon[0]?.provider_amount)).toBe(100);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses settlement on a currency mismatch', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, amount, currency: 'USD' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).not.toBe('SUCCESS');
      expect(state.ledger).toHaveLength(0);
      expect(state.recon).toHaveLength(1);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses settlement when the provider reference differs from the invoice', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference: `other-${uniq()}`, amount, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      // The webhook's reference resolves to no PaymentTransaction → the invoice
      // transaction is left untouched (no paid status, no credit).
      expect(state.transaction?.status).toBe('INITIATED');
      expect(state.ledger).toHaveLength(0);
      expect(state.recon).toHaveLength(0);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses settlement on a PENDING provider status', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'PENDING', reference, amount, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: false });
      const state = await readState(reference);
      expect(state.transaction?.status).toBe('INITIATED');
      expect(state.ledger).toHaveLength(0);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses an overpayment under the default REJECT policy', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, amount: 200, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).not.toBe('SUCCESS');
      expect(state.ledger).toHaveLength(0);
      expect(state.recon).toHaveLength(1);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('refuses a manipulated response with no verifiable amount', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).not.toBe('SUCCESS');
      expect(state.ledger).toHaveLength(0);
      expect(state.recon).toHaveLength(1);
    } finally {
      restore();
    }
  }, 60_000);

  itDb('settles a duplicate webhook callback exactly once', async () => {
    const { reference } = await createTransaction();
    const restore = mockWebhook({ status: 'SUCCESS', reference, amount, currency: 'NGN' });
    try {
      expect(await deliver(reference)).toEqual({ handled: true });
      expect(await deliver(reference)).toEqual({ handled: true });
      const state = await readState(reference);
      expect(state.transaction?.status).toBe('SUCCESS');
      expect(Number(state.wallet?.balance)).toBeCloseTo(initialBalance + amount, 2);
      expect(state.ledger).toHaveLength(1);
    } finally {
      restore();
    }
  }, 60_000);
});
