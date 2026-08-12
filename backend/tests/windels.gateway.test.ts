import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock the authoritative persistence + services so the gateway flow can be
// exercised end-to-end without a live DB, mirroring the real WMPC contracts. ----
const { fakePrisma } = vi.hoisted(() => ({
  fakePrisma: {
    cartSession: {
      findFirst: vi.fn(async () => ({ id: 1, user_id: 42, items: [], total: '0', status: 'ACTIVE', updated_at: new Date() })),
    },
    product: { findUnique: vi.fn() },
    giftCard: { findFirst: vi.fn() },
    giftCardRedemption: { findMany: vi.fn(async () => []) },
    order: { findUnique: vi.fn() },
    shipment: { findFirst: vi.fn(async () => null) },
    user: { findUnique: vi.fn() },
  },
}));

vi.mock('../src/config/database.js', () => ({
  prisma: fakePrisma,
  getBasePrisma: () => fakePrisma,
  // Module 16 — gateway reads run inside withTenantContext; in unit tests
  // the callback executes directly against the fake prisma (no real tx).
  withTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
}));

vi.mock('../src/services/search.service.js', () => ({
  searchProducts: vi.fn(async () => ({
    items: [{ id: 7, name: 'Black Sneaker', slug: 'black-sneaker', price: 45000, currency: 'NGN', status: 'ACTIVE', stock: 20, images: ['https://img/bs.jpg'], vendor_id: 9, category: { name: 'Fashion' }, vendor: { vendor_profile: { business_name: 'XYZ Store', is_verified: true } } }],
    meta: { total: 1 },
  })),
}));

vi.mock('../src/services/product.service.js', () => ({
  getProduct: vi.fn(async (id: number) =>
    id === 7 ? { id: 7, name: 'Black Sneaker', slug: 'black-sneaker', description: 'sleek', price: 45000, currency: 'NGN', status: 'ACTIVE', stock: 20, images: ['https://img/bs.jpg'], vendor_id: 9, category: { name: 'Fashion' }, vendor: { vendor_profile: { business_name: 'XYZ Store' } } } : null
  ),
}));

vi.mock('../src/services/cartRecovery.service.js', () => ({
  upsertActiveCart: vi.fn(async () => ({ id: 1 })),
}));

vi.mock('../src/services/order.service.js', () => ({
  createOrder: vi.fn(async (input: any) => ({
    id: 12345,
    order_number: 'WMPC-12345',
    customer_id: input.customerId,
    vendor_id: input.vendorId,
    status: 'PENDING',
    subtotal: '45000',
    total_amount: '48000',
    shipping_fee: '3000',
    tax_amount: '0',
    discount_amount: '0',
    currency: 'NGN',
    created_at: new Date().toISOString(),
    items: [],
  })),
  createPaymentIntentForOrder: vi.fn(async (order: any) => ({
    intent_key: `ORDER-${order.id}-${order.order_number}`,
    status: 'CREATED',
    amount: Number(order.total_amount),
    currency: 'NGN',
    order_id: order.id,
  })),
  getOrder: vi.fn(async (id: number, userId: number, role: string) => ({
    id,
    order_number: 'WMPC-12345',
    customer_id: 42,
    vendor_id: 9,
    status: 'PENDING',
    subtotal: '45000',
    total_amount: '48000',
    shipping_fee: '3000',
    tax_amount: '0',
    discount_amount: '0',
    currency: 'NGN',
    created_at: new Date().toISOString(),
    items: [{ id: 1, product_id: 7, product_name: 'Black Sneaker', quantity: 1, unit_price: '45000', total_price: '45000' }],
    status_history: [{ status: 'PENDING' }],
  })),
  listOrders: vi.fn(async () => ({ orders: [], pagination: { total: 0 } })),
}));

vi.mock('../src/services/paymentIntentEngine.service.js', () => ({
  createPaymentIntent: vi.fn(async (input: any) => ({ intent_key: input.intentKey, status: 'CREATED', amount: input.amount, currency: 'NGN', order_id: input.orderId })),
  listIntents: vi.fn(async () => []),
  listProviderAccounts: vi.fn(async () => [
    { provider: 'PAYSTACK', is_active: true, countries: ['NG'], currencies: ['NGN'], methods: ['card'], fee_percent: '1.5', fixed_fee: '0' },
    { provider: 'BANK_TRANSFER', is_active: true, countries: ['NG'], currencies: ['NGN'], methods: ['bank'], fee_percent: '0', fixed_fee: '0' },
  ]),
}));

vi.mock('../src/services/giftCardPlatform.service.js', () => ({
  redeemCard: vi.fn(async (cardId: number, orderId?: number, userId?: number, amount?: number) => ({ id: 900, amount })),
}));

vi.mock('../src/services/refund.service.js', () => ({
  requestRefund: vi.fn(async (userId: number, orderId: number, reason: string) => ({ id: 77, status: 'PENDING' })),
  listRefunds: vi.fn(async () => []),
}));

vi.mock('../src/services/windels/windels.events.service.js', () => ({
  publishWindelsEvent: vi.fn(async (eventType: string) => ({ eventId: `${eventType}:1`, deliveryId: 1, enqueued: true })),
}));

import {
  searchCatalog,
  getProductDto,
  getCart,
  addCartItem,
  createCheckout,
  initiatePayment,
  getPaymentStatus,
  validateGiftCard,
  applyGiftCard,
  requestRefund,
  getPaymentMethods,
  listCustomerOrders,
  getTracking,
  getCustomerContext,
} from '../src/services/windels/windels.gateway.service.js';

const USER_A = 42;
const USER_B = 43;

beforeEach(() => {
  vi.clearAllMocks();
  fakePrisma.product.findUnique.mockResolvedValue({
    id: 7, name: 'Black Sneaker', vendor_id: 9, price: 45000, stock: 20, status: 'ACTIVE', images: ['https://img/bs.jpg'],
  });
  fakePrisma.giftCard.findFirst.mockResolvedValue({ id: 500, code: 'WMPC-GIFT', amount: '50000', status: 'ACTIVE', expires_at: null });
  fakePrisma.order.findUnique.mockResolvedValue({ id: 12345, customer_id: USER_A, status: 'PENDING', paid_at: null });
  fakePrisma.user.findUnique.mockResolvedValue({ id: USER_A, email: 'a@wmpc.com', first_name: 'A', last_name: 'One' });
  fakePrisma.cartSession.findFirst.mockResolvedValue({ id: 1, user_id: USER_A, items: [], total: '0', status: 'ACTIVE', updated_at: new Date() });
});

describe('windels gateway — catalog & cart', () => {
  it('searches WMPC and returns authoritative product data', async () => {
    const result = await searchCatalog({ q: 'sneaker' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].productId).toBe(7);
    expect(result.items[0].name).toBe('Black Sneaker');
    expect(result.items[0].price).toBe(45000);
  });

  it('returns authoritative product details', async () => {
    const p = await getProductDto(7);
    expect(p.productId).toBe(7);
    expect(p.available).toBe(true);
    expect(p.vendor.name).toBe('XYZ Store');
  });

  it('adds to the ONE authoritative cart with server pricing', async () => {
    const cart = await addCartItem(USER_A, 7, 1);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].unitPrice).toBe(45000);
    expect(cart.total).toBe(45000);
  });
});

describe('windels gateway — checkout & payment', () => {
  it('creates a checkout where WMPC calculates the authoritative total', async () => {
    // Pre-seed a cart with an item.
    fakePrisma.cartSession.findFirst.mockResolvedValue({
      id: 1, user_id: USER_A, items: [{ productId: 7, vendorId: 9, name: 'Black Sneaker', quantity: 1, unitPrice: 45000 }], total: '45000', status: 'ACTIVE', updated_at: new Date(),
    });
    const checkout = await createCheckout(USER_A, { currency: 'NGN' });
    // Total comes from the authoritative order engine (45000 subtotal + 3000 shipping).
    expect(checkout.total).toBe(48000);
    expect(checkout.orders).toHaveLength(1);
    expect(checkout.checkoutId).toBeTruthy();
  });

  it('initiates payment and returns a WMPC payment intent', async () => {
    const res = await initiatePayment(USER_A, { orderId: 12345 });
    expect(res.amount).toBe(48000);
    expect(res.paymentLink).toContain('intent=');
  });

  it('returns payment methods from configured providers + WMPC options', async () => {
    const methods = await getPaymentMethods('NG', 'NGN');
    const names = methods.methods.map((m: any) => m.provider);
    expect(names).toContain('PAYSTACK');
    expect(names).toContain('BANK_TRANSFER');
  });

  it('reports payment NOT verified when the intent is still CREATED (fake "paid" is rejected)', async () => {
    // Simulate the authoritative state: intent still CREATED, order not PAID.
    const { listIntents } = await import('../src/services/paymentIntentEngine.service.js');
    (listIntents as any).mockResolvedValue([{ intent_key: 'WINDELS-12345-WMPC-12345', status: 'CREATED', order_id: 12345 }]);
    fakePrisma.order.findUnique.mockResolvedValue({ id: 12345, customer_id: USER_A, status: 'PENDING', paid_at: null });
    const status = await getPaymentStatus(USER_A, { orderId: 12345 });
    expect(status.verified).toBe(false);
    expect(status.status).toBe('CREATED');
  });

  it('reports verified only when authoritative state is paid', async () => {
    const { listIntents } = await import('../src/services/paymentIntentEngine.service.js');
    (listIntents as any).mockResolvedValue([{ intent_key: 'WINDELS-12345-WMPC-12345', status: 'SUCCEEDED', order_id: 12345 }]);
    fakePrisma.order.findUnique.mockResolvedValue({ id: 12345, customer_id: USER_A, status: 'PAID', paid_at: new Date().toISOString() });
    const status = await getPaymentStatus(USER_A, { orderId: 12345 });
    expect(status.verified).toBe(true);
  });
});

describe('windels gateway — gift cards', () => {
  it('validates a valid gift card and returns its balance', async () => {
    const res = await validateGiftCard('WMPC-GIFT');
    expect(res.valid).toBe(true);
    expect(res.balance).toBe(50000);
  });

  it('applies a gift card through the authoritative WMPC redemption ledger', async () => {
    const res = await applyGiftCard(USER_A, 'WMPC-GIFT', 12345, 5000);
    expect(res.applied).toBe(true);
    expect(res.amount).toBe(5000);
    const { publishWindelsEvent } = await import('../src/services/windels/windels.events.service.js');
    expect(publishWindelsEvent).toHaveBeenCalledWith('giftcard.applied', expect.any(Object), USER_A);
  });
});

describe('windels gateway — orders, tracking, refunds', () => {
  it('lists orders the user is authorized to see', async () => {
    const res = await listCustomerOrders(USER_A, {});
    expect(res.orders).toBeDefined();
  });

  it('returns authoritative tracking/fulfillment state', async () => {
    fakePrisma.shipment.findFirst.mockResolvedValue({ tracking_number: 'TRK-9', carrier: 'GIG', estimated_delivery: new Date() });
    const t = await getTracking(USER_A, 12345);
    expect(t.trackingNumber).toBe('TRK-9');
  });

  it('requests a refund (execution stays WMPC-controlled)', async () => {
    const res = await requestRefund(USER_A, 12345, 'Wrong size');
    expect(res.refundId).toBe(77);
    expect(res.status).toBe('PENDING');
  });

  it('returns minimal authorized customer context (no credentials)', async () => {
    const ctx = await getCustomerContext(USER_A);
    expect(ctx.customerId).toBe(USER_A);
    expect(ctx.email).toBe('a@wmpc.com');
    expect(ctx).not.toHaveProperty('password');
    expect(ctx).not.toHaveProperty('paymentCredentials');
  });
});

describe('windels gateway — security & ownership', () => {
  it('does not allow User B to read User A payment state (ownership enforced in service)', async () => {
    fakePrisma.order.findUnique.mockResolvedValue({ id: 12345, customer_id: USER_A, status: 'PENDING', paid_at: null });
    await expect(getPaymentStatus(USER_B, { orderId: 12345 })).rejects.toMatchObject({ statusCode: 403 });
  });
});
