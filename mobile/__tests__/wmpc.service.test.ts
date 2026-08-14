import { DEMO_PRODUCTS, vendorsFromProducts } from '../src/services/wmpc.service';

describe('wmpc service helpers', () => {
  it('derives unique vendors from product feed', () => {
    const vendors = vendorsFromProducts(DEMO_PRODUCTS);
    expect(vendors.length).toBeGreaterThan(0);
    const ids = new Set(vendors.map((v) => v.id));
    expect(ids.size).toBe(vendors.length);
    expect(vendors[0].name).toBeTruthy();
    expect(vendors[0].initials.length).toBeGreaterThan(0);
  });

  it('demo catalog is non-empty for offline preview', () => {
    expect(DEMO_PRODUCTS.length).toBeGreaterThanOrEqual(4);
    expect(Number(DEMO_PRODUCTS[0].price)).toBeGreaterThan(0);
  });
});
