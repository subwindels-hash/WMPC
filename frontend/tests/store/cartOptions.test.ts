import { describe, it, expect } from 'vitest';
import reducer, {
  addToCart,
  decrementItem,
  incrementItem,
  removeItem,
  setQuantity,
  groupCartByVendor,
} from '@/store/cartSlice';
import { checkoutSignature } from '@/lib/checkout';
import { formatOptions, optionsComplete, optionsKey, weightPremium, hasVariantOptions } from '@/lib/variantOptions';
import type { CartItem } from '@/types/store.types';

const DEF = {
  colors: ['Red', 'Blue'],
  sizes: ['M', 'L'],
  weights: [
    { label: '1 kg', kg: 1, priceAdjustment: 0 },
    { label: '5 kg', kg: 5, priceAdjustment: 2500 },
  ],
};

const base = {
  vendorId: 9,
  vendorName: 'Shop',
  name: 'Ankara Dress',
  price: 10000,
};

function state(items: CartItem[] = []) {
  return { items, open: false };
}

describe('cart lines keyed by product and options', () => {
  it('keeps two option choices of one product as separate lines', () => {
    let s = reducer(state(), addToCart({ ...base, productId: 1, quantity: 1, options: { color: 'Red', size: 'M' } }));
    s = reducer(s, addToCart({ ...base, productId: 1, quantity: 2, options: { color: 'Blue', size: 'M' } }));
    expect(s.items).toHaveLength(2);
    expect(s.items.map((i) => i.quantity)).toEqual([1, 2]);
  });

  it('merges the same option choice into one line', () => {
    let s = reducer(state(), addToCart({ ...base, productId: 1, quantity: 1, options: { color: 'Red' } }));
    s = reducer(s, addToCart({ ...base, productId: 1, quantity: 2, options: { color: 'Red' } }));
    expect(s.items).toHaveLength(1);
    expect(s.items[0].quantity).toBe(3);
  });

  it('increments, decrements and removes only the chosen line', () => {
    let s = reducer(state(), addToCart({ ...base, productId: 1, quantity: 1, options: { color: 'Red' } }));
    s = reducer(s, addToCart({ ...base, productId: 1, quantity: 1, options: { color: 'Blue' } }));
    s = reducer(s, incrementItem({ productId: 1, options: { color: 'Red' } }));
    expect(s.items.find((i) => i.options?.color === 'Red')?.quantity).toBe(2);
    expect(s.items.find((i) => i.options?.color === 'Blue')?.quantity).toBe(1);
    s = reducer(s, decrementItem({ productId: 1, options: { color: 'Red' } }));
    s = reducer(s, setQuantity({ productId: 1, options: { color: 'Blue' }, quantity: 4 }));
    expect(s.items.find((i) => i.options?.color === 'Blue')?.quantity).toBe(4);
    s = reducer(s, removeItem({ productId: 1, options: { color: 'Red' } }));
    expect(s.items).toHaveLength(1);
    expect(s.items[0].options?.color).toBe('Blue');
  });

  it('keeps the numeric id form working for items without options', () => {
    let s = reducer(state(), addToCart({ ...base, productId: 5, quantity: 1 }));
    s = reducer(s, incrementItem(5));
    expect(s.items[0].quantity).toBe(2);
    s = reducer(s, removeItem(5));
    expect(s.items).toHaveLength(0);
  });

  it('groups option lines under their vendor with the chosen price', () => {
    const s = reducer(state(), addToCart({ ...base, price: 12500, productId: 1, quantity: 2, options: { weight: '5 kg' } }));
    const [group] = groupCartByVendor(s.items);
    expect(group.subtotal).toBe(25000);
  });

  it('gives different checkout signatures for different option choices', () => {
    const a = checkoutSignature([{ vendorId: 9, items: [{ productId: 1, quantity: 1, options: { color: 'Red' } }] }], '', 'WALLET');
    const b = checkoutSignature([{ vendorId: 9, items: [{ productId: 1, quantity: 1, options: { color: 'Blue' } }] }], '', 'WALLET');
    expect(a).not.toBe(b);
  });
});

describe('variant option helpers', () => {
  it('requires every option the product offers', () => {
    expect(optionsComplete(DEF, { color: 'Red', size: 'M' })).toBe(false);
    expect(optionsComplete(DEF, { color: 'Red', size: 'M', weight: '1 kg' })).toBe(true);
  });

  it('treats a product without options as complete', () => {
    expect(hasVariantOptions(null)).toBe(false);
    expect(optionsComplete(null, undefined)).toBe(true);
  });

  it('returns the weight premium for the chosen weight only', () => {
    expect(weightPremium(DEF, { weight: '5 kg' })).toBe(2500);
    expect(weightPremium(DEF, { weight: '1 kg' })).toBe(0);
    expect(weightPremium(DEF, { color: 'Red' })).toBe(0);
  });

  it('formats and keys a selection', () => {
    expect(formatOptions({ color: 'Red', size: 'M', weight: '5 kg' })).toBe('Red · M · 5 kg');
    expect(optionsKey({ color: 'Red' })).not.toBe(optionsKey({ size: 'Red' }));
  });
});
