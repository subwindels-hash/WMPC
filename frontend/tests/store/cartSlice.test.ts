import { describe, it, expect } from 'vitest';
import reducer, {
  addToCart,
  setQuantity,
  incrementItem,
  decrementItem,
  removeItem,
  clearCart,
  hydrateCart,
  selectCartCount,
  selectCartTotal,
  groupCartByVendor,
} from '@/store/cartSlice';
import type { CartItem } from '@/types/store.types';

// ============================================================
// Cart reducer + selectors.
//
// This is the only place quantities are clamped before checkout, so the stock
// ceiling and the floor of 1 are load-bearing: exceeding maxStock oversells,
// and dropping to 0 or below leaves a phantom line in the order.
// ============================================================

const item = (over: Partial<CartItem> = {}): CartItem => ({
  productId: 10,
  vendorId: 1,
  vendorName: 'Vendor One',
  name: 'Widget',
  price: 2500,
  quantity: 1,
  ...over,
});

const stateWith = (...items: CartItem[]) => ({ items, open: false });

const addPayload = (over: Partial<Parameters<typeof addToCart>[0]> = {}) => ({
  productId: 10,
  vendorId: 1,
  vendorName: 'Vendor One',
  name: 'Widget',
  price: 2500,
  ...over,
});

describe('addToCart', () => {
  it('adds a new line defaulting to quantity 1 and opens the drawer', () => {
    const next = reducer(stateWith(), addToCart(addPayload()));
    expect(next.items).toHaveLength(1);
    expect(next.items[0].quantity).toBe(1);
    expect(next.open).toBe(true);
  });

  it('merges into the existing line rather than duplicating the product', () => {
    const next = reducer(stateWith(item({ quantity: 2 })), addToCart(addPayload({ quantity: 3 })));
    expect(next.items).toHaveLength(1);
    expect(next.items[0].quantity).toBe(5);
  });

  it('clamps a new line to the available stock', () => {
    const next = reducer(stateWith(), addToCart(addPayload({ quantity: 99, maxStock: 4 })));
    expect(next.items[0].quantity).toBe(4);
  });

  it('clamps a merge to the available stock instead of overselling', () => {
    const next = reducer(
      stateWith(item({ quantity: 3, maxStock: 4 })),
      addToCart(addPayload({ quantity: 10, maxStock: 4 })),
    );
    expect(next.items[0].quantity).toBe(4);
  });

  it('keeps separate products on separate lines', () => {
    const next = reducer(stateWith(item()), addToCart(addPayload({ productId: 11, name: 'Other' })));
    expect(next.items.map((i) => i.productId)).toEqual([10, 11]);
  });

  it('persists the cart so it survives a reload', () => {
    reducer(stateWith(), addToCart(addPayload({ quantity: 2 })));
    const stored = JSON.parse(window.localStorage.getItem('wmpc_cart_v1') as string);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ productId: 10, quantity: 2 });
  });
});

describe('quantity mutations', () => {
  it('setQuantity floors at 1 so a line can never reach zero', () => {
    const next = reducer(stateWith(item({ quantity: 5 })), setQuantity({ productId: 10, quantity: 0 }));
    expect(next.items[0].quantity).toBe(1);
  });

  it('setQuantity rejects negatives', () => {
    const next = reducer(stateWith(item({ quantity: 5 })), setQuantity({ productId: 10, quantity: -7 }));
    expect(next.items[0].quantity).toBe(1);
  });

  it('setQuantity clamps to stock', () => {
    const next = reducer(
      stateWith(item({ quantity: 1, maxStock: 3 })),
      setQuantity({ productId: 10, quantity: 50 }),
    );
    expect(next.items[0].quantity).toBe(3);
  });

  it('setQuantity on an unknown product leaves the cart untouched', () => {
    const before = stateWith(item({ quantity: 2 }));
    const next = reducer(before, setQuantity({ productId: 999, quantity: 9 }));
    expect(next.items[0].quantity).toBe(2);
  });

  it('incrementItem stops at the stock ceiling', () => {
    const next = reducer(stateWith(item({ quantity: 3, maxStock: 3 })), incrementItem(10));
    expect(next.items[0].quantity).toBe(3);
  });

  it('incrementItem is unbounded when the product has no stock limit', () => {
    const next = reducer(stateWith(item({ quantity: 99 })), incrementItem(10));
    expect(next.items[0].quantity).toBe(100);
  });

  it('decrementItem stops at 1 rather than removing the line', () => {
    const next = reducer(stateWith(item({ quantity: 1 })), decrementItem(10));
    expect(next.items).toHaveLength(1);
    expect(next.items[0].quantity).toBe(1);
  });
});

describe('removal', () => {
  it('removeItem drops only the targeted product', () => {
    const next = reducer(stateWith(item(), item({ productId: 11 })), removeItem(10));
    expect(next.items.map((i) => i.productId)).toEqual([11]);
  });

  it('clearCart empties the cart and the persisted copy', () => {
    window.localStorage.setItem('wmpc_cart_v1', JSON.stringify([item()]));
    const next = reducer(stateWith(item()), clearCart());
    expect(next.items).toEqual([]);
    expect(window.localStorage.getItem('wmpc_cart_v1')).toBeNull();
  });
});

describe('hydrateCart', () => {
  it('starts with SSR-safe empty markup even when this device has a saved basket', () => {
    window.localStorage.setItem('wmpc_cart_v1', JSON.stringify([item()]));
    expect(reducer(undefined, { type: '@@INIT' }).items).toEqual([]);
    expect(reducer(undefined, hydrateCart()).items).toHaveLength(1);
  });

  it('reads the persisted cart back into state', () => {
    window.localStorage.setItem('wmpc_cart_v1', JSON.stringify([item({ quantity: 4 })]));
    const next = reducer(stateWith(), hydrateCart());
    expect(next.items).toHaveLength(1);
    expect(next.items[0].quantity).toBe(4);
  });

  it('recovers from a corrupt persisted cart instead of throwing', () => {
    window.localStorage.setItem('wmpc_cart_v1', '{ not an array }');
    expect(reducer(stateWith(), hydrateCart()).items).toEqual([]);
  });

  it('ignores a persisted value that is not an array', () => {
    window.localStorage.setItem('wmpc_cart_v1', JSON.stringify({ productId: 10 }));
    expect(reducer(stateWith(), hydrateCart()).items).toEqual([]);
  });
});

describe('selectors', () => {
  it('selectCartCount sums quantities, not lines', () => {
    expect(selectCartCount([item({ quantity: 2 }), item({ productId: 11, quantity: 3 })])).toBe(5);
  });

  it('selectCartTotal multiplies unit price by quantity', () => {
    const total = selectCartTotal([
      item({ price: 2500, quantity: 2 }),
      item({ productId: 11, price: 1000, quantity: 3 }),
    ]);
    expect(total).toBe(8000);
  });

  it('both selectors are zero for an empty cart', () => {
    expect(selectCartCount([])).toBe(0);
    expect(selectCartTotal([])).toBe(0);
  });

  it('groupCartByVendor splits the cart for multi-vendor checkout', () => {
    const groups = groupCartByVendor([
      item({ productId: 10, vendorId: 1, vendorName: 'One', price: 1000, quantity: 2 }),
      item({ productId: 11, vendorId: 2, vendorName: 'Two', price: 500, quantity: 1 }),
      item({ productId: 12, vendorId: 1, vendorName: 'One', price: 250, quantity: 4 }),
    ]);

    expect(groups).toHaveLength(2);
    const [one, two] = groups;
    expect(one).toMatchObject({ vendorId: 1, vendorName: 'One', subtotal: 3000 });
    expect(one.items).toHaveLength(2);
    expect(two).toMatchObject({ vendorId: 2, subtotal: 500 });
  });

  it('vendor subtotals add up to the cart total', () => {
    const items = [
      item({ productId: 10, vendorId: 1, price: 1000, quantity: 2 }),
      item({ productId: 11, vendorId: 2, price: 500, quantity: 1 }),
      item({ productId: 12, vendorId: 3, price: 250, quantity: 4 }),
    ];
    const summed = groupCartByVendor(items).reduce((s, g) => s + g.subtotal, 0);
    expect(summed).toBe(selectCartTotal(items));
  });
});
