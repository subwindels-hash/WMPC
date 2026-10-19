import type { FoodVendor } from './food.types';

/**
 * Sample kitchens shown only when the platform has no live food vendors yet
 * (fresh install / preview). They exist so the homepage never renders an
 * empty "Food vendors near you" rail; their product ids are negative so a
 * sample dish can never be added to a real cart.
 */
export const SAMPLE_FOOD_VENDORS: FoodVendor[] = [
  {
    id: -1,
    name: 'Mama Nkechi Kitchen',
    logo: null,
    isVerified: true,
    description: 'Home-style Nigerian cooking — jollof, soups and swallows made fresh daily.',
    vendorType: 'FOOD',
    cuisines: ['Nigerian', 'Soups', 'Rice'],
    rating: 4.8,
    reviews: 412,
    prepTimeMinutes: 20,
    dishCount: 3,
    isOpen: true,
    sample: true,
    dishes: [
      { productId: -101, name: 'Jollof rice & grilled chicken', price: 3800, image: null, stock: 20, prepTimeMinutes: 20, spicyLevel: 1 },
      { productId: -102, name: 'Egusi soup & pounded yam', price: 4200, image: null, stock: 15, prepTimeMinutes: 25, spicyLevel: 1 },
      { productId: -103, name: 'Ofada rice & ayamase', price: 4500, image: null, stock: 10, prepTimeMinutes: 30, spicyLevel: 3 },
    ],
  },
  {
    id: -2,
    name: 'Suya Republic',
    logo: null,
    isVerified: true,
    description: 'Charcoal-grilled suya, kilishi and peppered grills — ready in minutes.',
    vendorType: 'FOOD',
    cuisines: ['Grills', 'Street food'],
    rating: 4.9,
    reviews: 286,
    prepTimeMinutes: 15,
    dishCount: 3,
    isOpen: true,
    sample: true,
    dishes: [
      { productId: -201, name: 'Beef suya plate', price: 3000, image: null, stock: 25, prepTimeMinutes: 15, spicyLevel: 2 },
      { productId: -202, name: 'Chicken suya & onions', price: 3500, image: null, stock: 18, prepTimeMinutes: 18, spicyLevel: 2 },
      { productId: -203, name: 'Kilishi snack pack', price: 2500, image: null, stock: 30, prepTimeMinutes: 5, spicyLevel: 1 },
    ],
  },
  {
    id: -3,
    name: 'Green Bowl Abuja',
    logo: null,
    isVerified: true,
    description: 'Fresh bowls, salads and cold-pressed juices for a lighter lunch.',
    vendorType: 'FOOD',
    cuisines: ['Healthy', 'Salads', 'Juices'],
    rating: 4.7,
    reviews: 174,
    prepTimeMinutes: 12,
    dishCount: 3,
    isOpen: true,
    sample: true,
    dishes: [
      { productId: -301, name: 'Grilled chicken power bowl', price: 4500, image: null, stock: 12, prepTimeMinutes: 12, spicyLevel: 0 },
      { productId: -302, name: 'Avocado garden salad', price: 3200, image: null, stock: 16, prepTimeMinutes: 8, spicyLevel: 0 },
      { productId: -303, name: 'Ginger & pineapple juice', price: 1500, image: null, stock: 40, prepTimeMinutes: 3, spicyLevel: 0 },
    ],
  },
  {
    id: -4,
    name: 'Iya Basira Foods',
    logo: null,
    isVerified: false,
    description: 'Amala, ewedu and local delicacies cooked the traditional way.',
    vendorType: 'FOOD',
    cuisines: ['Local dishes', 'Amala'],
    rating: 4.6,
    reviews: 98,
    prepTimeMinutes: 25,
    dishCount: 3,
    isOpen: true,
    sample: true,
    dishes: [
      { productId: -401, name: 'Amala, ewedu & gbegiri', price: 3500, image: null, stock: 14, prepTimeMinutes: 25, spicyLevel: 1 },
      { productId: -402, name: 'Moi moi (2 wraps)', price: 1200, image: null, stock: 24, prepTimeMinutes: 10, spicyLevel: 1 },
      { productId: -403, name: 'Efo riro & semo', price: 4000, image: null, stock: 10, prepTimeMinutes: 28, spicyLevel: 2 },
    ],
  },
];

/** Cuisine → presentation emoji used by the carousel cards. */
export function cuisineEmoji(vendor: { cuisines: string[] }): string {
  const text = vendor.cuisines.join(' ').toLowerCase();
  if (/suya|grill|barbecue|bbq/.test(text)) return '🍢';
  if (/salad|healthy|juice|smoothie/.test(text)) return '🥗';
  if (/pastry|bakery|cake/.test(text)) return '🥐';
  if (/grocer|market|farm/.test(text)) return '🧺';
  if (/chinese|noodle|asian/.test(text)) return '🍜';
  if (/pizza|italian/.test(text)) return '🍕';
  if (/local|soup|amala|rice|nigerian|african/.test(text)) return '🍲';
  return '🍽️';
}

export function matchSampleFoodVendors(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !['vendor', 'vendors', 'store', 'stores', 'shop', 'find', 'search', 'for'].includes(t));
  if (!tokens.length) return [];
  return SAMPLE_FOOD_VENDORS.filter((v) => {
    const haystack = [
      v.name,
      v.description ?? '',
      v.cuisines.join(' '),
      ...v.dishes.map((d) => d.name),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q) || tokens.every((token) => haystack.includes(token));
  }).map((v) => ({
    id: v.id,
    vendor_id: v.id,
    name: v.name,
    label: v.name,
    what_are_you_selling: v.cuisines.join(' · '),
    description: v.description ?? null,
    is_verified: Boolean(v.isVerified),
    vendor_type: 'FOOD',
    product_count: v.dishCount,
    store_url: `/food/sample/${v.id}`,
    reason: v.description || `Sample kitchen serving ${v.cuisines.join(', ')}`,
  }));
}
