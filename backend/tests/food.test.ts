import { describe, it, expect } from 'vitest';
import {
  validatePrepTime,
  validateSpicyLevel,
  PREP_TIME_MIN,
  PREP_TIME_MAX,
  KITCHEN_TRANSITIONS,
  canTransition,
  summariseFoodVendors,
  firstProductImage,
} from '../src/services/food.service.js';
import { createError } from '../src/middleware/errorHandler.js';

describe('food: prep-time validation', () => {
  it('accepts integers within range', () => {
    expect(validatePrepTime(15)).toBe(15);
    expect(validatePrepTime(PREP_TIME_MIN)).toBe(PREP_TIME_MIN);
    expect(validatePrepTime(PREP_TIME_MAX)).toBe(PREP_TIME_MAX);
  });

  it('rejects out-of-range, fractional, and non-numeric values with 400', () => {
    const cases = [0, -5, PREP_TIME_MAX + 1, 12.5, 'x', NaN, null, undefined];
    for (const c of cases) {
      try {
        validatePrepTime(c);
        throw new Error(`should have thrown for ${String(c)}`);
      } catch (e) {
        expect((e as ReturnType<typeof createError>).statusCode).toBe(400);
        expect((e as { code?: string }).code).toBe('INVALID_PREP_TIME');
      }
    }
  });
});

describe('food: spicy-level validation', () => {
  it('accepts 0–3', () => {
    [0, 1, 2, 3].forEach((l) => expect(validateSpicyLevel(l)).toBe(l));
  });
  it('rejects 4 and -1', () => {
    expect(() => validateSpicyLevel(4)).toThrow();
    expect(() => validateSpicyLevel(-1)).toThrow();
  });
});

describe('food: kitchen workflow state machine', () => {
  it('allows the documented forward path', () => {
    expect(canTransition('PREPARING', 'READY')).toBe(true);
    expect(canTransition('READY', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransition('OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
  });

  it('allows cancellation while preparing/ready', () => {
    expect(canTransition('PREPARING', 'CANCELLED')).toBe(true);
    expect(canTransition('READY', 'CANCELLED')).toBe(true);
  });

  it('forbids skipping steps and backward moves', () => {
    expect(canTransition('PREPARING', 'DELIVERED')).toBe(false); // can't skip
    expect(canTransition('DELIVERED', 'PREPARING')).toBe(false); // terminal
    expect(canTransition('OUT_FOR_DELIVERY', 'READY')).toBe(false); // no backward
  });

  it('treats terminal states as having no exits', () => {
    expect(KITCHEN_TRANSITIONS.DELIVERED).toEqual([]);
    expect(KITCHEN_TRANSITIONS.CANCELLED).toEqual([]);
  });
});

describe('food: public vendor discovery', () => {
  const profile = (id: number, name: string, patch: Record<string, unknown> = {}) => ({
    id,
    business_name: name,
    logo_url: null,
    is_verified: true,
    business_description: `${name} description`,
    what_are_you_selling: 'Local dishes',
    vendor_type: 'FOOD',
    ...patch,
  });
  const dish = (vendorId: number, productId: number, patch: Record<string, unknown> = {}) => ({
    vendor_id: vendorId,
    product_id: productId,
    product_name: `Dish ${productId}`,
    price: '3500.00',
    images: { images: [`https://cdn.example.test/${productId}.jpg`] },
    stock: 10,
    average_rating: '4.50',
    rating_count: 20,
    sales_count: 5,
    prep_time_minutes: 20,
    spicy_level: 1,
    category_name: 'Nigerian',
    ...patch,
  });

  it('returns one summary per vendor with its four best-selling dishes', () => {
    const vendors = summariseFoodVendors(
      [
        dish(1, 101, { sales_count: 3 }),
        dish(1, 102, { sales_count: 90 }),
        dish(1, 103, { sales_count: 40 }),
        dish(1, 104, { sales_count: 12 }),
        dish(1, 105, { sales_count: 1 }),
      ],
      [profile(1, 'Mama Nkechi Kitchen')],
    );
    expect(vendors).toHaveLength(1);
    expect(vendors[0]).toMatchObject({ id: 1, name: 'Mama Nkechi Kitchen', isOpen: true, dishCount: 5 });
    expect(vendors[0].dishes.map((d) => d.productId)).toEqual([102, 103, 104, 101]);
    expect(vendors[0].dishes[0]).toMatchObject({ price: 3500, image: 'https://cdn.example.test/102.jpg', stock: 10 });
  });

  it('orders vendors by rating, then review volume, then name', () => {
    const vendors = summariseFoodVendors(
      [
        dish(1, 11, { average_rating: '4.10', rating_count: 50 }),
        dish(2, 21, { average_rating: '4.80', rating_count: 5 }),
        dish(3, 31, { average_rating: '4.10', rating_count: 90 }),
        dish(4, 41, { average_rating: '4.10', rating_count: 90 }),
      ],
      [profile(1, 'Alpha Kitchen'), profile(2, 'Beta Kitchen'), profile(3, 'Zulu Kitchen'), profile(4, 'Charlie Kitchen')],
    );
    expect(vendors.map((v) => v.name)).toEqual(['Beta Kitchen', 'Charlie Kitchen', 'Zulu Kitchen', 'Alpha Kitchen']);
    expect(vendors[0].rating).toBe(4.8);
  });

  it('derives cuisines, fastest prep time and the weighted rating', () => {
    const [vendor] = summariseFoodVendors(
      [
        dish(1, 11, { category_name: 'Nigerian', prep_time_minutes: 25 }),
        dish(1, 12, { category_name: 'Grills', prep_time_minutes: 15 }),
        dish(1, 13, { category_name: 'Nigerian', prep_time_minutes: 30 }),
      ],
      [profile(1, 'Suya Republic')],
    );
    expect(vendor.cuisines).toEqual(['Nigerian', 'Grills']);
    expect(vendor.prepTimeMinutes).toBe(15);
    expect(vendor.reviews).toBe(60);
    expect(vendor.rating).toBe(4.5);
  });

  it('never advertises a vendor without a profile and applies the limit', () => {
    const vendors = summariseFoodVendors(
      [dish(1, 11), dish(2, 21), dish(3, 31)],
      [profile(1, 'One'), profile(2, 'Two')],
      1,
    );
    expect(vendors).toHaveLength(1);
    expect(vendors[0].name).toBe('One');
  });

  it('falls back to a generic cuisine when the menu has none', () => {
    const [vendor] = summariseFoodVendors([dish(1, 11, { category_name: null })], [profile(1, 'Green Bowl')]);
    expect(vendor.cuisines).toEqual(['Local dishes']);
    expect(vendor.rating).toBe(4.5);
  });

  it('reads the first product image from every stored JSON shape', () => {
    expect(firstProductImage({ images: ['a.jpg', 'b.jpg'] })).toBe('a.jpg');
    expect(firstProductImage(['a.jpg'])).toBe('a.jpg');
    expect(firstProductImage('a.jpg')).toBe('a.jpg');
    expect(firstProductImage({ images: [] })).toBeNull();
    expect(firstProductImage(null)).toBeNull();
  });
});
