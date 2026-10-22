import api from '../src/api/client';
import { searchUnifiedCatalog } from '../src/services/catalog.service';

jest.mock('../src/api/client', () => ({ __esModule: true, default: { get: jest.fn() } }));

const getMock = api.get as jest.MockedFunction<typeof api.get>;

describe('mobile unified search contract', () => {
  beforeEach(() => getMock.mockReset());

  it('uses the shared API route and forwards product/service/vendor filters', async () => {
    const payload = { products: [], services: [{ id: 9, product_type: 'SERVICE' }], vendors: [], meta: { total: 1 } };
    getMock.mockResolvedValue({ data: { data: payload } } as never);

    await expect(searchUnifiedCatalog({ q: 'plumber', entityType: 'service', city: 'Abuja', minPrice: 2500, maxPrice: 50000, minRating: 4, vendorType: 'SERVICE', availableOnly: true })).resolves.toEqual(payload);
    expect(getMock).toHaveBeenCalledWith('/search/unified', { params: expect.objectContaining({
      q: 'plumber', entityType: 'service', city: 'Abuja', minPrice: 2500, maxPrice: 50000,
      minRating: 4, vendorType: 'SERVICE', availableOnly: true,
    }) });
  });
});
