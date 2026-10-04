import api from '../src/api/client';

jest.mock('../src/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  unwrap: (response: any) => response?.data?.data,
}));

// ============================================================
// Guard: fabricated showcase data must never reach a normal build.
//
// The service used to substitute DEMO_PRODUCTS whenever an endpoint failed
// OR returned an empty list. Those entries carry invented prices, stock of
// 20, ratings of 4.8 and invented vendors, so a customer could search, see
// "In stock (20)" and add a product that does not exist to their cart.
// Demo data is now behind an explicit, default-off flag.
// ============================================================

const mockGet = api.get as jest.Mock;
const mockPost = api.post as jest.Mock;

describe('demo data is gated (DEMO_MODE off by default)', () => {
  // NOTE: deliberately no jest.resetModules() here. Resetting re-runs the
  // mock factory, handing the service a *different* jest.fn() than the one
  // configured below, so rejections never fire and the test silently passes
  // through the success branch instead.
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('is off unless explicitly enabled', () => {
    const { DEMO_MODE } = require('../src/constants/config');
    expect(DEMO_MODE).toBe(false);
  });

  it('returns an empty feed rather than invented products when the API fails', async () => {
    mockGet.mockRejectedValue(new Error('offline'));
    const { fetchStorefrontFeed } = require('../src/services/wmpc.service');
    await expect(fetchStorefrontFeed()).resolves.toEqual([]);
  });

  it('treats a genuinely empty catalogue as empty, not as a prompt for demo data', async () => {
    mockGet.mockResolvedValue({ data: { data: { items: [] } } });
    const { fetchStorefrontFeed } = require('../src/services/wmpc.service');
    await expect(fetchStorefrontFeed()).resolves.toEqual([]);
  });

  it('never hands back a fabricated product for a real id', async () => {
    mockGet.mockRejectedValue(new Error('offline'));
    const { getProduct } = require('../src/services/wmpc.service');
    await expect(getProduct(-1)).resolves.toBeNull();
  });

  it('returns no search results instead of filtered demo products', async () => {
    mockGet.mockRejectedValue(new Error('offline'));
    const { searchProducts } = require('../src/services/wmpc.service');
    await expect(searchProducts('macbook')).resolves.toEqual([]);
  });

  it('returns no image-search matches instead of demo products', async () => {
    mockPost.mockRejectedValue(new Error('offline'));
    const { imageSearch } = require('../src/services/wmpc.service');
    await expect(imageSearch('abc')).resolves.toEqual([]);
  });

  it('returns no voice-search products instead of demo products', async () => {
    mockPost.mockRejectedValue(new Error('offline'));
    const { voiceSearch } = require('../src/services/wmpc.service');
    await expect(voiceSearch('abc')).resolves.toEqual({ transcript: '', products: [] });
  });

  it('demoOnly passes the real value through while the flag is off', () => {
    const { demoOnly } = require('../src/services/wmpc.service');
    expect(demoOnly(['fake'], [])).toEqual([]);
    expect(demoOnly({ id: -1 }, null)).toBeNull();
  });
});
