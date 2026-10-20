import { describe, it, expect, vi, beforeEach } from 'vitest';

// ------------------------------------------------------------------
// Scenario E: the fallback bidder is offered the lot by the vendor's
// disclosed policy after the original winner defaults. That offer needs
// explicit consent before it becomes payable — a bid was placed to win the
// close, not to be bound later by somebody else's failure.
//
// The gate lives in finalizeWinnerPurchase (the only path that can create an
// auction order). These tests drive it against a fake Prisma, so the gate is
// exercised at runtime rather than grepped out of the source.
// ------------------------------------------------------------------

const { state, fakePrisma } = vi.hoisted(() => {
  const state: { auction: any; order: any } = { auction: null, order: null };
  const fakePrisma = {
    auction: { findUnique: vi.fn(async () => state.auction) },
    order: {
      findUnique: vi.fn(async (args: any) => (state.order && args?.where?.id === state.order.id ? state.order : null)),
      create: vi.fn(async () => {
        throw new Error('order.create must not be reached behind a blocked fallback');
      }),
    },
    auctionWinner: { update: vi.fn(async () => ({ id: 55 })) },
    auctionEvent: { create: vi.fn(async () => ({ id: 1 })) },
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

import { finalizeWinnerPurchase } from '../src/services/auction.service.js';

const AUCTION_ID = 7;
const BIDDER = 42;

function auctionWith(winnerOverrides: Record<string, unknown> = {}, auctionOverrides: Record<string, unknown> = {}) {
  return {
    id: AUCTION_ID,
    tenant_id: 7,
    status: 'ENDED_AWAITING_PAYMENT',
    vendor_id: 3,
    product_id: 11,
    quantity: 1,
    start_price: '50000.00',
    current_price: '90000.00',
    final_price: '90000.00',
    fallback_depth: 1,
    product: { id: 11, name: 'Lot', price: '90000.00', vendor_id: 3, product_type: 'DIGITAL' },
    winners: [{
      id: 55,
      auction_id: AUCTION_ID,
      bidder_id: BIDDER,
      status: 'PENDING_PAYMENT',
      final_amount: '90000.00',
      payment_deadline: new Date(Date.now() + 60 * 60 * 1000),
      order_id: null,
      fallback_offered: false,
      ...winnerOverrides,
    }],
    ...auctionOverrides,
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
  state.auction = auctionWith();
  state.order = null;
  fakePrisma.order.create.mockClear();
  fakePrisma.auctionWinner.update.mockClear();
});

describe('a fallback winner must accept the offer before paying', () => {
  it('refuses /pay while the fallback offer is unaccepted', async () => {
    const err = await rejection(finalizeWinnerPurchase(AUCTION_ID, BIDDER, { paymentMethod: 'WALLET' }));
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('AUCTION_FALLBACK_NOT_ACCEPTED');
    // Nothing was created on the way to the refusal.
    expect(fakePrisma.order.create).not.toHaveBeenCalled();
    expect(fakePrisma.auctionWinner.update).not.toHaveBeenCalled();
  });

  it('proceeds once the offer was accepted', async () => {
    state.auction = auctionWith({ fallback_offered: true, order_id: 501 });
    state.order = { id: 501, status: 'PAID', items: [] };
    const result = await finalizeWinnerPurchase(AUCTION_ID, BIDDER, { paymentMethod: 'WALLET' });
    expect(result.paid).toBe(true);
    expect(result.createdOrder).toBe(false);
    expect(result.order.id).toBe(501);
  });

  it('does not ask the original winner for a consent step', async () => {
    state.auction = auctionWith({ order_id: 501 }, { fallback_depth: 0 });
    state.order = { id: 501, status: 'PAID', items: [] };
    const result = await finalizeWinnerPurchase(AUCTION_ID, BIDDER, { paymentMethod: 'WALLET' });
    expect(result.order.id).toBe(501);
  });

  it('still refuses a caller who is not the offered bidder', async () => {
    const err = await rejection(finalizeWinnerPurchase(AUCTION_ID, BIDDER + 1, { paymentMethod: 'WALLET' }));
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('AUCTION_FORBIDDEN');
  });
});
