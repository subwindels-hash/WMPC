import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from '../src/services/demoCatalog.service.js';
import { resolveOrderPricing } from '../src/services/order.service.js';
import { resolveSelectedOptions } from '../src/utils/variantOptions.js';

describe('database demo catalog input', () => {
  it('deduplicates source occurrences and preserves original pricing', async () => {
    const c = await loadDemoCatalog();
    expect(new Set(c.products.map((p: any) => p.key)).size).toBe(c.products.length);
    expect(new Set(c.products.map((p: any) => p.sku)).size).toBe(c.products.length);
    expect(c.products.reduce((n: number,p: any) => n+p.occurrences.length,0)).toBeGreaterThan(c.products.length);
    const apple = c.products.find((p: any) => p.slug === 'apple-watch-series-9');
    expect(apple.occurrences.length).toBe(2);
    expect(apple.occurrences[1].data.display_price).toBe(210000);
  });
  it('requires a real variation and uses its own price/stock', () => {
    const p: any = { id: 1, vendor_id: 2, name: 'Test', price: 100, stock: 10, status: 'ACTIVE', product_type: 'PHYSICAL', variations: [{ id: 3, product_id: 1, sku: 'T-3', name: 'Large', attributes: {}, stock: 2, is_active: true, price_adjustment: 20, regular_price: 120, sale_price: null }] };
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 1 }], [p], 2)).toThrow(/Choose a variation/);
    const r = resolveOrderPricing([{ productId: 1, quantity: 2, variationId: 3 }], [p], 2);
    expect(r.lines[0].unitPrice).toBe(120); expect(r.lines[0].variationId).toBe(3);
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 3, variationId: 3 }], [p], 2)).toThrow(/Only 2/);
    expect(resolveSelectedOptions(null, { variationId: 3 }).selected.variationId).toBe(3);
  });
});
