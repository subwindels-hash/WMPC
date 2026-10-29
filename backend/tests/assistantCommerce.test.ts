import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * AI-assisted shopping (§6 of the AI 2.0 brief) under test.
 *
 * Rules proven here:
 *  • the assistant never owns a cart — every write goes to the authoritative
 *    `windels.gateway.service` cart;
 *  • a write is PREPARED, never executed, until explicit approval;
 *  • the answer may only claim a write that was read back from the cart;
 *  • an ambiguous or unknown product produces a question, not a guess;
 *  • checkout is routed to the real flow, never performed by the assistant.
 */
const cart = vi.hoisted(() => ({
  getCart: vi.fn(),
  addCartItem: vi.fn(),
  removeCartItem: vi.fn(),
}));

vi.mock('../src/services/windels/windels.gateway.service.js', () => ({
  getCart: cart.getCart,
  addCartItem: cart.addCartItem,
  removeCartItem: cart.removeCartItem,
  updateCartItem: vi.fn(),
  clearCart: vi.fn(),
}));

vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(() => ({ tenantId: 1, userId: 7, serviceIdentity: 'test' })),
  withTenantContext: (_ctx: unknown, fn: (db: unknown) => unknown) => fn({ auditLog: { create: vi.fn() } }),
  withFreshTenantContext: (_ctx: unknown, fn: (db: unknown) => unknown) => fn({}),
  withTenantId: <T>(data: T) => data,
  runWithTenantContext: (_ctx: unknown, fn: () => unknown) => fn(),
}));

import { detectCartIntent, resolveCartTarget, targetTokens } from '../src/services/assistantCart.js';
import { executePlan } from '../src/services/aiAgentRuntime.service.js';
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';

const ACTOR = { userId: 7, role: 'CUSTOMER' as const };

function emptyCart() {
  return { cartId: 1, items: [], total: 0 };
}

beforeEach(() => {
  vi.resetAllMocks();
  cart.getCart.mockResolvedValue(emptyCart());
});

describe('cart intent detection', () => {
  it('recognises review, add, remove and checkout', () => {
    expect(detectCartIntent('what is in my cart?')?.intent).toBe('cart_review');
    expect(detectCartIntent('show me my basket')?.intent).toBe('cart_review');
    expect(detectCartIntent('add the Samsung to my cart')?.intent).toBe('cart_add');
    expect(detectCartIntent('put it in the basket')?.intent).toBe('cart_add');
    expect(detectCartIntent('remove the shoes from my cart')?.intent).toBe('cart_remove');
    expect(detectCartIntent('empty my cart')?.intent).toBe('cart_clear');
    expect(detectCartIntent('checkout')?.intent).toBe('cart_checkout');
  });

  it('marks every cart mutation as consequential and reads as not', () => {
    expect(detectCartIntent('add it to my cart')?.consequential).toBe(true);
    expect(detectCartIntent('remove it from my cart')?.consequential).toBe(true);
    expect(detectCartIntent('what is in my cart')?.consequential).toBe(false);
  });

  it('captures a quantity only when the user states one', () => {
    expect(detectCartIntent('add 2 of the iPhone to my cart')?.quantity).toBe(2);
    expect(detectCartIntent('add the iPhone to my cart')?.quantity).toBeUndefined();
  });

  it('leaves ordinary shopping phrases alone', () => {
    for (const message of ['add a case for my phone', 'find me a carton of milk', 'I want a shopping bag', 'how do I check out', 'show me phones']) {
      expect(detectCartIntent(message), message).toBeUndefined();
    }
  });
});

describe('cart target resolution', () => {
  it('resolves the product the user named', () => {
    const target = resolveCartTarget('add the Samsung to my cart', [
      { id: 103, title: 'Samsung Galaxy A55' },
      { id: 104, title: 'Tecno Spark 20' },
    ]);
    expect(target).toEqual({ kind: 'resolved', product: { id: 103, title: 'Samsung Galaxy A55' } });
  });

  it('refuses to guess when two products match equally', () => {
    const target = resolveCartTarget('add the black one to my cart', [
      { id: 301, title: 'Running Shoes - Black' },
      { id: 305, title: 'Leather Belt - Black' },
    ]);
    expect(target.kind).toBe('ambiguous');
    if (target.kind === 'ambiguous') expect(target.options.map(row => row.id)).toEqual([301, 305]);
  });

  it('reports no target when nothing matches and several rows exist', () => {
    expect(resolveCartTarget('add the sofa to my cart', [{ id: 1, title: 'HP Pavilion 15 Laptop' }, { id: 2, title: 'iPhone 13' }]).kind).toBe('none');
  });

  it('accepts a single result set without a product name', () => {
    expect(resolveCartTarget('add it to my cart', [{ id: 9, title: 'Only Product' }])).toEqual({ kind: 'resolved', product: { id: 9, title: 'Only Product' } });
  });

  it('cannot resolve from an empty catalogue', () => {
    expect(resolveCartTarget('add the Samsung to my cart', [])).toEqual({ kind: 'none' });
  });

  it('strips cart vocabulary from the search terms', () => {
    expect(targetTokens('add the Samsung to my cart')).toEqual(['samsung']);
  });
});

describe('cart writes require approval and are verified', () => {
  it('does not execute an add before approval', async () => {
    const results = await executePlan({ intent: 'cart_add', confidence: 1, requiresApproval: true, steps: [{ tool: 'cart.add', args: { productId: 103, quantity: 1 } }] }, ACTOR, false);
    expect(results[0].status).toBe('AWAITING_APPROVAL');
    expect(cart.addCartItem).not.toHaveBeenCalled();
  });

  it('executes on approval and reports only what the cart now contains', async () => {
    cart.addCartItem.mockResolvedValue({ items: [], total: 0 });
    cart.getCart.mockResolvedValue({ cartId: 1, items: [{ productId: 103, vendorId: 2, name: 'Samsung Galaxy A55', quantity: 1, unitPrice: 185000, lineTotal: 185000 }], total: 185000 });

    const results = await executePlan({ intent: 'cart_add', confidence: 1, requiresApproval: true, steps: [{ tool: 'cart.add', args: { productId: 103, quantity: 1 } }] }, ACTOR, true);

    expect(results[0].status).toBe('COMPLETED');
    const data = results[0].data as { added: boolean; verified: boolean; total: number };
    expect(data.added).toBe(true);
    expect(data.verified).toBe(true);
    expect(data.total).toBe(185000);
    expect(cart.addCartItem).toHaveBeenCalledWith(7, 103, 1);
  });

  it('reports a failed add honestly when the cart does not contain the item', async () => {
    cart.addCartItem.mockResolvedValue({ items: [], total: 0 });
    cart.getCart.mockResolvedValue(emptyCart());

    const results = await executePlan({ intent: 'cart_add', confidence: 1, requiresApproval: true, steps: [{ tool: 'cart.add', args: { productId: 103, quantity: 1 } }] }, ACTOR, true);

    const data = results[0].data as { added: boolean; verified: boolean };
    expect(data.added).toBe(false);
    expect(data.verified).toBe(false);
  });

  it('rejects a removal that the cart still shows afterwards', async () => {
    const line = { productId: 103, vendorId: 2, name: 'Samsung Galaxy A55', quantity: 1, unitPrice: 185000 };
    cart.getCart.mockResolvedValue({ cartId: 1, items: [line], total: 185000 });
    cart.removeCartItem.mockResolvedValue({ items: [line], total: 185000 });

    const results = await executePlan({ intent: 'cart_remove', confidence: 1, requiresApproval: true, steps: [{ tool: 'cart.remove', args: { productId: 103 } }] }, ACTOR, true);
    expect(results[0].status).toBe('FAILED');
    expect(JSON.stringify(results[0].data)).toContain('CART_NOT_UPDATED');
  });

  it('only ever reads the caller’s own cart', async () => {
    await executePlan({ intent: 'cart_review', confidence: 1, requiresApproval: false, steps: [{ tool: 'cart.get', args: { userId: 999 } }] }, ACTOR, false);
    expect(cart.getCart).toHaveBeenCalledWith(7);
  });
});

describe('cart in the assistant conversation', () => {
  it('tells a guest to sign in instead of touching a cart', async () => {
    const result = await publicAssistantTurn('add it to my cart');
    expect(result.intent).toBe('cart');
    expect(result.groups.products).toEqual([]);
    expect(result.answer).toMatch(/sign in/i);
    expect(cart.addCartItem).not.toHaveBeenCalled();
  });

  it('does not answer a cart question with a product-search fallback', async () => {
    const result = await publicAssistantTurn('what is in my cart');
    expect(result.answer).not.toMatch(/couldn.t find a matching/i);
    expect(result.actions.some(action => action.url === '/login')).toBe(true);
  });
});
