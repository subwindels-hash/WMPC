import { DEMO_PRODUCTS, fetchVendors } from '../src/services/wmpc.service';
import api from '../src/api/client';

jest.mock('../src/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  unwrap: (response: any) => response?.data?.data,
}));

const mockGet = api.get as jest.Mock;

describe('wmpc service helpers', () => {
  beforeEach(() => mockGet.mockReset());

  // ============================================================
  // §8/§39 — vendor discovery comes from the backend of record.
  //
  // This replaces an earlier client-side derivation that inferred a
  // vendor's rating from one of its products and defaulted it to 4.5,
  // i.e. it displayed review scores that did not exist.
  // ============================================================

  it('maps vendors from GET /vendors rather than deriving them locally', async () => {
    mockGet.mockResolvedValue({
      data: {
        data: {
          vendors: [
            { vendorId: 7, name: 'Lagos Fabrics', rating: 4.2, reviewCount: 18, logoUrl: null, isVerified: true },
          ],
        },
      },
    });

    const vendors = await fetchVendors({ limit: 8 });

    expect(mockGet).toHaveBeenCalledWith('/vendors', { params: { limit: 8 } });
    expect(vendors).toEqual([
      { id: 7, name: 'Lagos Fabrics', rating: 4.2, reviews: 18, logo: null, initials: 'LF', isVerified: true },
    ]);
  });

  it('keeps an unreviewed vendor rating null instead of inventing a score', async () => {
    mockGet.mockResolvedValue({
      data: { data: { vendors: [{ vendorId: 9, name: 'New Seller', rating: null, reviewCount: 0 }] } },
    });

    const [vendor] = await fetchVendors();

    expect(vendor.rating).toBeNull();
    expect(vendor.reviews).toBe(0);
  });

  it('degrades to an empty list when the endpoint is unreachable', async () => {
    mockGet.mockRejectedValue(new Error('offline'));
    await expect(fetchVendors()).resolves.toEqual([]);
  });

  it('demo catalog is non-empty for offline preview', () => {
    expect(DEMO_PRODUCTS.length).toBeGreaterThanOrEqual(4);
    expect(Number(DEMO_PRODUCTS[0].price)).toBeGreaterThan(0);
  });
});
