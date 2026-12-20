import { describe, it, expect, vi, beforeEach } from 'vitest';

// ------------------------------------------------------------------
// `orders.idempotency_key` is globally unique. The replay lookup must be
// scoped to the caller, otherwise anyone who can guess a key reads (and with
// WALLET checkout, pays) somebody else's order. Auction keys are especially
// guessable: `auction-winner-order:<winnerId>`.
//
// These tests drive the real service functions against a fake Prisma so the
// guard is exercised at runtime, not just grepped out of the source.
// ------------------------------------------------------------------

const { state, fakePrisma } = vi.hoisted(() => {
  const state: { order: any; walletDebits: number } = { order: null, walletDebits: 0 };
  const fakePrisma = {
    $executeRaw: vi.fn(async () => 1),
    order: {
      findUnique: vi.fn(async (args: any) => {
        const o = state.order;
        if (!o) return null;
        if (args?.where?.id === o.id) return o;
        if (args?.where?.idempotency_key === o.idempotency_key) return o;
        return null;
      }),
      create: vi.fn(async () => {
        throw new Error('order.create must not be reached on a replay or a foreign key');
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    wallet: {
      updateMany: vi.fn(async () => {
        state.walletDebits += 1;
        return { count: 1 };
      }),
    },
  };
  return { state, fakePrisma };
});

vi.mock('../src/config/database.js', () => ({
  prisma: fakePrisma,
  withTenantId: (data: any) => ({ ...data, tenant_id: 7 }),
  withTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
  getServiceContext: () => ({
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'test',
    requestId: undefined,
  }),
  onPostCommit: () => undefined,
}));

import { createOrder, payOrderWithWallet } from '../src/services/order.service.js';

const VICTIM = 42;
const ATTACKER = 99;
const VENDOR = 7;

function victimOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 501,
    tenant_id: 7,
    order_number: 'WMPC-20261020-0001',
    idempotency_key: 'auction-winner-order:88',
    customer_id: VICTIM,
    vendor_id: VENDOR,
    status: 'PENDING',
    payment_method: 'WALLET',
    total_amount: '125000.00',
    items: [],
    status_history: [],
    ...overrides,
  };
}

function baseInput(overrides: Record<string, unknown> = {}) {
  return {
    customerId: ATTACKER,
    vendorId: VENDOR,
    items: [{ productId: 1, productName: 'Lot', quantity: 1, unitPrice: 125000 }],
    paymentMethod: 'WALLET' as const,
    idempotencyKey: 'auction-winner-order:88',
    ...overrides,
  };
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return e as { statusCode?: number; code?: string };
  }
  throw new Error('expected a rejection');
}

beforeEach(() => {
  state.order = victimOrder();
  state.walletDebits = 0;
  fakePrisma.order.findUnique.mockClear();
  fakePrisma.order.create.mockClear();
  fakePrisma.wallet.updateMany.mockClear();
});

describe('order idempotency is scoped to the customer who owns the key', () => {
  it("refuses to replay another customer's order for guessing the key", async () => {
    const err = await rejection(createOrder(baseInput() as never));
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    // The order body never leaves the service, and nothing was written.
    expect(fakePrisma.order.create).not.toHaveBeenCalled();
  });

  it('still replays the caller’s own order (normal double-submit)', async () => {
    const replayed = await createOrder(baseInput({ customerId: VICTIM }) as never);
    expect(replayed.id).toBe(501);
    expect(fakePrisma.order.create).not.toHaveBeenCalled();
  });

  it('rejects a changed vendor or payment method on an existing order', async () => {
    for (const overrides of [{ vendorId: VENDOR + 1 }, { paymentMethod: 'PAYSTACK' }]) {
      const err = await rejection(createOrder(baseInput({ customerId: VICTIM, ...overrides }) as never));
      expect(err).toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });
      expect(fakePrisma.order.create).not.toHaveBeenCalled();
    }
  });

  it('a key nobody owns is not a conflict', async () => {
    state.order = null;
    const err = await rejection(createOrder(baseInput() as never));
    // Falls through the replay gate and fails later in the real checkout path
    // (no products in the fake) — anything but IDEMPOTENCY_KEY_CONFLICT.
    expect(err.code).not.toBe('IDEMPOTENCY_KEY_CONFLICT');
  });
});

describe('payOrderWithWallet re-derives the payer, vendor and amount from the order', () => {
  it("refuses to pay another customer's order", async () => {
    const err = await rejection(payOrderWithWallet({
      customerId: ATTACKER,
      vendorId: VENDOR,
      orderId: 501,
      amount: 125000,
    }));
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('ORDER_FORBIDDEN');
    expect(state.walletDebits).toBe(0);
  });

  it('refuses to route settlement to a vendor that does not own the order', async () => {
    const err = await rejection(payOrderWithWallet({
      customerId: VICTIM,
      vendorId: VENDOR + 1,
      orderId: 501,
      amount: 125000,
    }));
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('ORDER_VENDOR_MISMATCH');
    expect(state.walletDebits).toBe(0);
  });

  it('refuses an amount that disagrees with the order total', async () => {
    const err = await rejection(payOrderWithWallet({
      customerId: VICTIM,
      vendorId: VENDOR,
      orderId: 501,
      amount: 1,
    }));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('ORDER_AMOUNT_MISMATCH');
    expect(state.walletDebits).toBe(0);
  });

  it('refuses an order id that does not exist', async () => {
    const err = await rejection(payOrderWithWallet({
      customerId: VICTIM,
      vendorId: VENDOR,
      orderId: 999,
      amount: 125000,
    }));
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('ORDER_NOT_FOUND');
  });
});

describe('variation identity on a replayed order', () => {
  const input = (variationId: number) => baseInput({
    customerId: VICTIM,
    items: [{ productId: 1, variationId, productName: 'Variant', quantity: 1, unitPrice: 125000 }],
  });
  beforeEach(() => {
    state.order = victimOrder({ items: [{ product_id: 1, variation_id: 10, quantity: 1 }] });
  });
  it('returns the same order for an unchanged variation', async () => {
    expect((await createOrder(input(10) as never)).id).toBe(501);
    expect(fakePrisma.order.create).not.toHaveBeenCalled();
  });
  it('accepts the same variation supplied through selected options', async () => {
    const request = baseInput({ customerId: VICTIM, items: [{ productId: 1, productName: 'Variant', quantity: 1, unitPrice: 125000, options: { variationId: 10 } }] });
    expect((await createOrder(request as never)).id).toBe(501);
  });
  it('rejects a missing variation or inconsistent duplicate variation fields', async () => {
    const missing = baseInput({ customerId: VICTIM });
    const inconsistent = baseInput({ customerId: VICTIM, items: [{ productId: 1, variationId: 10, options: { variationId: 11 }, productName: 'Variant', quantity: 1, unitPrice: 125000 }] });
    expect((await rejection(createOrder(missing as never))).code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect((await rejection(createOrder(inconsistent as never))).code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  });
  it('rejects a changed variation before creating another order', async () => {
    const err = await rejection(createOrder(input(11) as never));
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect(fakePrisma.order.create).not.toHaveBeenCalled();
    expect(state.walletDebits).toBe(0);
  });
});
