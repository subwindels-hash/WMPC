import type { FoodVendor } from './food.types';

/**
 * Sample kitchens shown only when the platform has no live food vendors yet
 * (fresh install / preview). They exist so the homepage never renders an
 * empty "Food vendors near you" rail; their product ids are negative so a
 * sample dish can never be added to a real cart.
 */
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
