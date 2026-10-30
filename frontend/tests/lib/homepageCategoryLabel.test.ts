import { describe, expect, it } from 'vitest';
import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

describe('homepage category labels', () => {
  it.each([
    ['Mobile Phones & Accessories', 'Phones'], ['Computers & Laptops', 'Computers'],
    ['Watches & Jewellery', 'Watches'], ['Beauty & Personal Care', 'Beauty'],
    ['Home & Living', 'Home'], ['Kitchen & Dining', 'Kitchen'], ['Baby, Kids & Toys', 'Baby & Toys'],
    ['Sports & Outdoors', 'Sports'], ['Books, Education & Stationery', 'Books'],
    ['Art, Crafts & Collectibles', 'Arts & Crafts'], ['Industrial, Commercial & Scientific Equipment', 'Industrial'],
    ['Garden, Outdoor & Agriculture', 'Garden'], ['Music, Movies & Entertainment', 'Entertainment'],
    ['Digital Products & Software', 'Digital Products'], ['Services & Professional Services', 'Services'],
    ['Food, Restaurants & Catering', 'Food'], ['Property & Real Estate', 'Real Estate'], ['Travel & Tourism', 'Travel'],
    ['Security & Safety', 'Security'], ['Gifts, Parties & Occasions', 'Gifts'],
    ['Energy, Solar & Electrical', 'Solar & Electrical'], ['Religious & Spiritual Products', 'Religious'],
    ['Wholesale & Bulk Products', 'Wholesale'], ['Second-Hand & Refurbished Products', 'Second-Hand'],
  ])('shortens %s to %s', (name, expected) => expect(homepageCategoryLabel(name)).toBe(expected));

  it('handles ampersand entities and spacing without changing unknown or edited names', () => {
    expect(homepageCategoryLabel('  Beauty &amp; Personal Care  ')).toBe('Beauty');
    expect(homepageCategoryLabel('Specialist Outdoor Photography Equipment')).toBe('Specialist Outdoor Photography Equipment');
    expect(homepageCategoryLabel('Electronics')).toBe('Electronics');
    expect(homepageCategoryLabel('constructor')).toBe('constructor');
  });
});
