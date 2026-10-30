import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORY_ICON, categoryIcon } from '@/lib/categoryIcon';

/**
 * Regression coverage for the seeded catalog. Every category the seed creates
 * must resolve to a real glyph — the placeholder that used to be shown for
 * "Home & Living" (the icon map only knew `home-kitchen`) is asserted absent
 * by name, so re-introducing a gap fails here instead of rendering `◈`.
 */
const SEEDED_CATEGORIES = [
  { slug: 'fashion', name: 'Fashion' },
  { slug: 'electronics', name: 'Electronics' },
  { slug: 'food-drinks', name: 'Food & Drinks' },
  { slug: 'digital-products', name: 'Digital Products' },
  { slug: 'home-living', name: 'Home & Living' },
];

describe('categoryIcon', () => {
  it.each(SEEDED_CATEGORIES)('resolves a glyph for the seeded "$name" category', ({ slug, name }) => {
    const icon = categoryIcon(slug, name);
    expect(icon).toBeTruthy();
    expect(icon).not.toBe('◈');
    expect(icon).not.toBe(DEFAULT_CATEGORY_ICON);
  });

  it('gives Home & Living its own home glyph', () => {
    expect(categoryIcon('home-living', 'Home & Living')).toBe('🛋️');
  });

  it('keeps Home & Living distinct from Home & Kitchen', () => {
    expect(categoryIcon('home-kitchen', 'Home & Kitchen')).not.toBe(categoryIcon('home-living', 'Home & Living'));
  });

  it('resolves from the display name when the slug is unknown or missing', () => {
    // A category created in admin whose slug has not been added to the map yet.
    expect(categoryIcon('custom-slug-7', 'Home & Living')).toBe('🛋️');
    expect(categoryIcon(null, 'Food & Drinks')).not.toBe(DEFAULT_CATEGORY_ICON);
    expect(categoryIcon('', 'Digital Products')).toBe('🎧');
  });

  it('falls back to keyword matching for names built after this shipped', () => {
    expect(categoryIcon('garden-furniture', 'Garden Furniture')).toBe('🏠');
    expect(categoryIcon(null, 'Pet Supplies')).not.toBe(DEFAULT_CATEGORY_ICON);
  });

  it('never returns the old ◈ placeholder', () => {
    const inputs: Array<[string | null, string | null]> = [
      ...SEEDED_CATEGORIES.map(({ slug, name }) => [slug, name] as [string, string]),
      [null, null],
      ['', ''],
      ['totally-unknown', 'Something Unmapped'],
    ];
    for (const [slug, name] of inputs) {
      expect(categoryIcon(slug, name)).not.toBe('◈');
    }
  });
});

describe('expanded marketplace departments', () => {
  it('uses the same colored glyph for legacy slugs and the new department names', () => {
    expect(categoryIcon('fashion', 'Fashion & Clothing')).toBe(categoryIcon(null, 'Fashion & Clothing'));
    expect(categoryIcon('food-drinks', 'Grocery & Food')).toBe(categoryIcon(null, 'Grocery & Food'));
    expect(categoryIcon('digital-products', 'Digital Products & Software')).toBe(categoryIcon(null, 'Digital Products & Software'));
    expect(categoryIcon('additional-marketplace-departments', 'More Finds')).toBe(categoryIcon(null, 'More Finds'));
  });
  it('assigns icons to new departments instead of placeholders', () => {
    for (const name of ['Shoes & Footwear', 'Travel & Tourism', 'Energy, Solar & Electrical', 'Gifts, Parties & Occasions', 'Security & Safety']) {
      expect(categoryIcon(null, name)).not.toBe(DEFAULT_CATEGORY_ICON);
    }
  });
});

it('prefers a saved icon while retaining the automatic fallback', () => {
  expect(categoryIcon('electronics', 'Electronics', '🎁')).toBe('🎁');
  expect(categoryIcon('electronics', 'Electronics', null)).toBe('📱');
});
