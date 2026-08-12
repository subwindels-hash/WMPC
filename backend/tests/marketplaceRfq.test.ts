import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock authoritative persistence + services so the RFQ flow runs
// end-to-end without a live DB (same style as windels.gateway tests). ----
const { fakePrisma } = vi.hoisted(() => ({
  fakePrisma: {
    user: { findUnique: vi.fn(async () => ({ id: 42, tenant_id: 7 })) },
    marketplaceRfq: {
      create: vi.fn(async (args: any) => ({ id: 1, ...args.data, status: 'OPEN', created_at: new Date(), quotes: [] })),
      findUnique: vi.fn(async (args: any) => (args.where.id === 1 ? { id: 1, user_id: 42, product_name: 'School uniforms', description: null, quantity: '100', target_price: '150000', location: 'Abuja', specs: null, deadline: null, status: 'OPEN', matched_vendors: [9, 11], quotes: [], created_at: new Date() } : null)),
      findMany: vi.fn(async () => []),
      update: vi.fn(async (args: any) => ({ id: args.where.id, user_id: 42, product_name: 'School uniforms', status: args.data.status ?? 'OPEN', matched_vendors: [9, 11], quotes: [] })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      count: vi.fn(async () => 0),
    },
    marketplaceRfqQuote: {
      create: vi.fn(async (args: any) => ({ id: 10, ...args.data, status: 'PENDING', created_at: new Date() })),
      findUnique: vi.fn(async (args: any) => {
        if (args.where.id === 10) return { id: 10, rfq_id: 1, vendor_id: 9, unit_price: '1500', total_price: '150000', moq: 100, lead_time: '5 days', notes: null, status: 'PENDING', rfq: { id: 1, user_id: 42, status: 'OPEN', product_name: 'School uniforms' }, vendor: { id: 9, vendor_profile: { business_name: 'Lagos Textiles Co.' } } };
        return null;
      }),
      update: vi.fn(async (args: any) => ({ id: args.where.id, rfq_id: 1, vendor_id: 9, unit_price: '1500', total_price: '150000', moq: 100, lead_time: '5 days', notes: null, status: args.data.status ?? 'PENDING', vendor: { id: 9, vendor_profile: { business_name: 'Lagos Textiles Co.' } } })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      findMany: vi.fn(async () => []),
    },
  },
}));

vi.mock('../src/config/database.js', () => ({
  prisma: fakePrisma,
  withTenantId: (data: any) => ({ ...data, tenant_id: 7 }),
  withTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
}));

vi.mock('../src/services/auth.service.js', () => ({
  authIdentityContext: () => ({ platformRole: 'SUPER_ADMIN' }),
}));

vi.mock('../src/services/search.service.js', () => ({
  searchProducts: vi.fn(async (query: any) => ({
    items: [
      { id: 101, vendor_id: 9, sales_count: 120 },
      { id: 102, vendor_id: 9, sales_count: 40 },
      { id: 103, vendor_id: 11, sales_count: 30 },
      { id: 104, vendor_id: 9, sales_count: 10 },
      { id: 105, vendor_id: 13, sales_count: 2 },
    ],
    meta: { total: 5 },
  })),
}));

vi.mock('../src/services/notification.service.js', () => ({
  notify: vi.fn(async () => undefined),
}));

vi.mock('../src/services/adminAudit.service.js', () => ({
  recordAdminAudit: vi.fn(async () => undefined),
}));

import {
  createMarketplaceRfq,
  listMyRfqs,
  getMarketplaceRfq,
  closeMarketplaceRfq,
  submitMarketplaceRfqQuote,
  listVendorRfqQuotes,
  acceptMarketplaceRfqQuote,
  matchRfqVendors,
  RFQ_MAX_MATCHED_VENDORS,
} from '../src/services/marketplaceRfq.service.js';

const BUYER = 42;
const VENDOR = 9;

beforeEach(() => {
  vi.clearAllMocks();
  fakePrisma.user.findUnique.mockResolvedValue({ id: 42, tenant_id: 7 });
});

describe('marketplace RFQ — vendor matching', () => {
  it('matches vendors from the authoritative catalog and ranks by relevance', async () => {
    const vendors = await matchRfqVendors({ productName: 'school uniforms', description: 'navy blue cotton' });
    expect(vendors).toContain(9);
    expect(vendors.length).toBeLessThanOrEqual(RFQ_MAX_MATCHED_VENDORS);
    expect(vendors[0]).toBe(9); // most relevant first
  });
});

describe('marketplace RFQ — buyer flow', () => {
  it('creates a request, stamps tenant, matches vendors and notifies them', async () => {
    const res = await createMarketplaceRfq(BUYER, { productName: 'School uniforms', quantity: '100', targetPrice: '150000', location: 'Abuja' });
    expect(res.rfqId).toBe(1);
    expect(res.matchedVendors).toEqual([9, 11, 13]);
    const createArgs = fakePrisma.marketplaceRfq.create.mock.calls[0][0];
    expect(createArgs.data.tenant_id).toBe(7); // tenant-stamped
    expect(createArgs.data.user_id).toBe(BUYER);
    const { notify } = await import('../src/services/notification.service.js');
    expect(notify).toHaveBeenCalledTimes(3); // one per matched vendor
  });

  it('rejects an empty product name', async () => {
    await expect(createMarketplaceRfq(BUYER, { productName: '   ' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('lists only the caller’s own requests', async () => {
    fakePrisma.marketplaceRfq.findMany.mockResolvedValueOnce([{ id: 1, user_id: BUYER, product_name: 'School uniforms', status: 'OPEN', matched_vendors: [9], quotes: [{ id: 10 }] }]);
    const rows = await listMyRfqs(BUYER);
    expect(rows).toHaveLength(1);
    expect(rows[0].quoteCount).toBe(1);
  });

  it('lets the owner (or a quoted vendor) read the request; others get 403', async () => {
    const ownerView = await getMarketplaceRfq(BUYER, 1);
    expect(ownerView.isOwner).toBe(true);
    await expect(getMarketplaceRfq(999, 1)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('lets only the owner close a request', async () => {
    const closed = await closeMarketplaceRfq(BUYER, 1);
    expect(closed.status).toBe('CLOSED');
    fakePrisma.marketplaceRfq.findUnique.mockResolvedValueOnce({ id: 1, user_id: 777, product_name: 'x', status: 'OPEN', matched_vendors: [] });
    await expect(closeMarketplaceRfq(BUYER, 1)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('marketplace RFQ — vendor quotes', () => {
  it('rejects quotes from vendors the request was not matched to', async () => {
    fakePrisma.marketplaceRfq.findUnique.mockResolvedValueOnce({ id: 1, user_id: BUYER, product_name: 'x', status: 'OPEN', matched_vendors: [11] });
    await expect(submitMarketplaceRfqQuote(VENDOR, 1, { totalPrice: 100000 })).rejects.toMatchObject({ statusCode: 403 });
  });

  it('creates a quote for a matched vendor and notifies the buyer', async () => {
    fakePrisma.marketplaceRfq.findUnique.mockResolvedValueOnce({ id: 1, user_id: BUYER, product_name: 'School uniforms', status: 'OPEN', matched_vendors: [9, 11] });
    const res = await submitMarketplaceRfqQuote(VENDOR, 1, { unitPrice: 1500, totalPrice: 150000, moq: 100, leadTime: '5 days' });
    expect(res.quoteId).toBe(10);
    expect(res.updated).toBe(false);
    const createArgs = fakePrisma.marketplaceRfqQuote.create.mock.calls[0][0];
    expect(createArgs.data.tenant_id).toBe(7);
    const { notify } = await import('../src/services/notification.service.js');
    expect(notify).toHaveBeenCalledWith(BUYER, expect.objectContaining({ type: 'MARKETPLACE' }));
  });

  it('updates an existing quote instead of duplicating (one quote per vendor)', async () => {
    fakePrisma.marketplaceRfq.findUnique.mockResolvedValueOnce({ id: 1, user_id: BUYER, product_name: 'School uniforms', status: 'OPEN', matched_vendors: [9] });
    fakePrisma.marketplaceRfqQuote.findUnique.mockResolvedValueOnce({ id: 10, rfq_id: 1, vendor_id: 9, status: 'PENDING' });
    const res = await submitMarketplaceRfqQuote(VENDOR, 1, { totalPrice: 140000 });
    expect(res.updated).toBe(true);
    expect(fakePrisma.marketplaceRfqQuote.create).not.toHaveBeenCalled();
  });

  it('rejects quotes once the request is closed', async () => {
    fakePrisma.marketplaceRfq.findUnique.mockResolvedValueOnce({ id: 1, user_id: BUYER, product_name: 'x', status: 'CLOSED', matched_vendors: [9] });
    await expect(submitMarketplaceRfqQuote(VENDOR, 1, { totalPrice: 100000 })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('lists the vendor’s own quotes with request summaries', async () => {
    fakePrisma.marketplaceRfqQuote.findMany.mockResolvedValueOnce([
      { id: 10, rfq_id: 1, vendor_id: VENDOR, unit_price: '1500', total_price: '150000', moq: 100, lead_time: '5 days', notes: null, status: 'PENDING', rfq: { id: 1, product_name: 'School uniforms', status: 'OPEN' }, vendor: null },
    ]);
    const rows = await listVendorRfqQuotes(VENDOR);
    expect(rows).toHaveLength(1);
    expect(rows[0].request.productName).toBe('School uniforms');
  });
});

describe('marketplace RFQ — quote acceptance', () => {
  it('lets only the buyer accept a quote; declines the rest and marks MATCHED', async () => {
    const res = await acceptMarketplaceRfqQuote(BUYER, 10);
    expect(res.status).toBe('ACCEPTED');
    expect(fakePrisma.marketplaceRfqQuote.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { rfq_id: 1 } }));
    expect(fakePrisma.marketplaceRfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'MATCHED' } }));
    const { notify } = await import('../src/services/notification.service.js');
    expect(notify).toHaveBeenCalledWith(VENDOR, expect.objectContaining({ title: expect.stringContaining('accepted') }));
  });

  it('rejects acceptance by anyone but the buyer', async () => {
    fakePrisma.marketplaceRfqQuote.findUnique.mockResolvedValueOnce({ id: 10, rfq_id: 1, vendor_id: VENDOR, status: 'PENDING', rfq: { id: 1, user_id: 888, status: 'OPEN' } });
    await expect(acceptMarketplaceRfqQuote(BUYER, 10)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rejects acceptance on a closed request', async () => {
    fakePrisma.marketplaceRfqQuote.findUnique.mockResolvedValueOnce({ id: 10, rfq_id: 1, vendor_id: VENDOR, status: 'PENDING', rfq: { id: 1, user_id: BUYER, status: 'CLOSED' } });
    await expect(acceptMarketplaceRfqQuote(BUYER, 10)).rejects.toMatchObject({ statusCode: 409 });
  });
});
