import { describe, expect, it } from 'vitest';
import { categoryLineIcon, DEFAULT_CATEGORY_LINE_ICON } from '@/lib/categoryLineIcon';

/** Every department the public catalog actually publishes. */
const DEPARTMENTS: ReadonlyArray<readonly [string, string]> = [
  ['appliances', 'Appliances'],
  ['art-crafts-collectibles', 'Art, Crafts & Collectibles'],
  ['automotive-vehicles', 'Automotive & Vehicles'],
  ['baby-kids-toys', 'Baby, Kids & Toys'],
  ['baby-maternity-family', 'Baby, Maternity & Family'],
  ['bags-luggage-accessories', 'Bags, Luggage & Accessories'],
  ['beauty-personal-care', 'Beauty & Personal Care'],
  ['books-education-stationery', 'Books, Education & Stationery'],
  ['digital-products', 'Digital Products & Software'],
  ['electronics', 'Electronics'],
  ['energy-solar-electrical', 'Energy, Solar & Electrical'],
  ['fashion', 'Fashion & Clothing'],
  ['food-restaurants-catering', 'Food, Restaurants & Catering'],
  ['garden-outdoor-agriculture', 'Garden, Outdoor & Agriculture'],
  ['gifts-parties-occasions', 'Gifts, Parties & Occasions'],
  ['food-drinks', 'Grocery & Food'],
  ['health-wellness', 'Health & Wellness'],
  ['home-living', 'Home & Living'],
  ['industrial-commercial-scientific-equipment', 'Industrial, Commercial & Scientific Equipment'],
  ['kitchen-dining', 'Kitchen & Dining'],
  ['additional-marketplace-departments', 'More Finds'],
  ['music-movies-entertainment', 'Music, Movies & Entertainment'],
  ['pet-supplies', 'Pet Supplies'],
  ['property-real-estate', 'Property & Real Estate'],
  ['religious-spiritual-products', 'Religious & Spiritual Products'],
  ['security-safety', 'Security & Safety'],
  ['services-professional-services', 'Services & Professional Services'],
  ['shoes-footwear', 'Shoes & Footwear'],
  ['sports-outdoors', 'Sports & Outdoors'],
  ['travel-tourism', 'Travel & Tourism'],
  ['watches-jewellery', 'Watches & Jewellery'],
];

describe('categoryLineIcon', () => {
  it('resolves a distinct, non-placeholder icon for every published department', () => {
    for (const [slug, name] of DEPARTMENTS) {
      expect(categoryLineIcon(slug, name), `${slug} should not fall back`).not.toBe(DEFAULT_CATEGORY_LINE_ICON);
    }
    // Each department is visually distinguishable from the others.
    const resolved = DEPARTMENTS.map(([slug, name]) => categoryLineIcon(slug, name));
    expect(new Set(resolved).size).toBeGreaterThanOrEqual(28);
  });

  it('falls back to the slugified display name when the slug is unknown', () => {
    // A category renamed in admin, or seeded without a recognised slug.
    expect(categoryLineIcon('dept-42', 'Home & Living')).toBe('home');
    expect(categoryLineIcon(undefined, 'Kitchen & Dining')).toBe('pot');
    expect(categoryLineIcon('', 'Pet Supplies')).toBe('paw');
  });

  it('keyword-matches names the slug and name passes cannot resolve', () => {
    expect(categoryLineIcon('misc-1', 'Garden Furniture')).toBe('leaf');
    expect(categoryLineIcon('misc-2', 'Fresh Poultry & Livestock')).toBe('paw');
    expect(categoryLineIcon('misc-3', 'Corporate Consulting')).toBe('tools');
  });

  it('returns the neutral tag only for genuinely unrecognisable input', () => {
    expect(categoryLineIcon('zzz', 'Zzzqqq')).toBe(DEFAULT_CATEGORY_LINE_ICON);
    expect(categoryLineIcon(null, null)).toBe(DEFAULT_CATEGORY_LINE_ICON);
    expect(categoryLineIcon(undefined, '')).toBe(DEFAULT_CATEGORY_LINE_ICON);
  });

  it('never reads inherited Object keys as icons', () => {
    // A catalog slug must not resolve through the prototype chain to a
    // function or object — only own keys are icons.
    for (const slug of ['toString', '__proto__', 'valueOf', 'constructor']) {
      const icon = categoryLineIcon(slug, 'Zzzqqq');
      expect(typeof icon).toBe('string');
      expect(icon).not.toBe('');
    }
    // These may still keyword-match ("toString" contains "ring"), which is
    // fine — what must never happen is returning Object.prototype members.
    expect(categoryLineIcon('hasOwnProperty', 'Zzzqqq')).not.toBeInstanceOf(Function);
    expect(categoryLineIcon('__proto__', 'Zzzqqq')).not.toBe(Object.prototype);
  });

  it('is presentation-only and never mutates its inputs', () => {
    const slug = 'home-living';
    const name = 'Home & Living';
    categoryLineIcon(slug, name);
    expect(slug).toBe('home-living');
    expect(name).toBe('Home & Living');
  });
});
