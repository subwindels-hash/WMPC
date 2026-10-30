/**
 * Canonical category glyph resolver
 * --------------------------------
 * Every storefront template paints a category's "image" in its navigation,
 * sidebar and Popular Categories circles from a slug → glyph map. Each template
 * used to keep its OWN copy of that map, so a category added to the catalog
 * after a template shipped rendered as the bare `◈` placeholder — which is
 * exactly what happened to the seeded `home-living` ("Home & Living")
 * category: the maps only knew `home-kitchen`.
 *
 * One map, three resolution passes, so an unknown or newly-seeded category
 * always gets a sensible glyph instead of a placeholder:
 *   1. exact slug            — `home-living` → 🛋️
 *   2. slugified display name — "Home & Living" → `home-living` → 🛋️
 *      (also catches a category renamed in admin without its slug changing)
 *   3. keyword match          — "Garden Furniture" → 🏠
 * Only a genuinely unrecognisable name falls back to the neutral tag.
 *
 * Keys are deliberately duplicated across naming conventions (`phones` /
 * `phones-tablets`, `food` / `food-drinks`, …) because the catalog has been
 * seeded under both over time; keep them when adding a category.
 */
const CATEGORY_ICONS: Record<string, string> = {
  'fashion-clothing': '👕', 'shoes-footwear': '👟', 'bags-luggage-accessories': '👜',
  'watches-jewellery': '⌚', 'beauty-personal-care': '💄', 'kitchen-dining': '🍳',
  'grocery-food': '🛒', 'baby-kids-toys': '🧸', 'health-wellness': '💊',
  'automotive-vehicles': '🚙', 'books-education-stationery': '📚', 'art-crafts-collectibles': '🎨',
  'industrial-commercial-scientific-equipment': '🏭', 'garden-outdoor-agriculture': '🌱',
  'pet-supplies': '🐶', 'music-movies-entertainment': '🎵', 'digital-products-software': '🎧',
  'services-professional-services': '🛠️', 'food-restaurants-catering': '🍲',
  'property-real-estate': '🏠', 'travel-tourism': '✈️', 'baby-maternity-family': '👶',
  'security-safety': '🛡️', 'gifts-parties-occasions': '🎁', 'energy-solar-electrical': '☀️',
  'religious-spiritual-products': '📿', 'additional-marketplace-departments': '📦', 'more-finds': '📦',
  // Home & living
  'home-living': '🛋️',
  home: '🏠',
  'home-kitchen': '🏠',
  'home-garden': '🏡',
  'home-decor': '🖼️',
  furniture: '🛋️',
  kitchen: '🍳',
  appliances: '🔌',
  // Fashion & beauty
  fashion: '👕',
  clothing: '👕',
  'fashion-apparel': '👕',
  shoes: '👟',
  bags: '👜',
  jewelry: '💍',
  beauty: '💄',
  'beauty-health': '💄',
  // Electronics & digital
  electronics: '📱',
  phones: '📲',
  'phones-tablets': '📲',
  computers: '💻',
  audio: '🎧',
  digital: '🎧',
  'digital-products': '🎧',
  // Food
  food: '🍲',
  'food-drinks': '🛒',
  grocery: '🛒',
  groceries: '🛒',
  'food-grocery': '🛒',
  // Everything else in the catalog taxonomy
  sports: '⚽',
  'sports-outdoors': '⚽',
  books: '📚',
  'books-stationery': '📚',
  automotive: '🚙',
  vehicles: '🚗',
  'baby-kids': '🧸',
  'toys-games': '🧸',
  agriculture: '🐄',
  'animal-livestock': '🐄',
  pets: '🐶',
  construction: '🧱',
  office: '💼',
  services: '🛠️',
  industrial: '🏭',
  wholesale: '📦',
  pharmacy: '💊',
  health: '💊',
};

/** Keyword → glyph, for names the slug/name passes could not match. */
const KEYWORD_ICONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/home|living|kitchen|furnitur|decor|garden|appliance|interior/, '🏠'],
  [/beauty|cosmetic|skin|hair|fragrance/, '💄'],
  [/phone|mobile|tablet|sim|telecom/, '📲'],
  [/computer|laptop|electr|gadget|tech/, '💻'],
  [/food|drink|grocery|restaurant|snack|beverage|meal/, '🍲'],
  [/fashion|cloth|apparel|shoe|bag|wear|tailor/, '👕'],
  [/sport|fitness|outdoor|gym/, '⚽'],
  [/book|stationer|education|school|library/, '📚'],
  [/car|vehicle|auto|motor|tyre|spare/, '🚙'],
  [/baby|kid|toy|child|infant/, '🧸'],
  [/digital|audio|music|software|ebook|course/, '🎧'],
  [/service|repair|professional|consult|hire/, '🛠️'],
  [/pet|animal|livestock|poultry|farm|crop/, '🐶'],
  [/jewel|gold|ring|watch/, '💍'],
  [/pharma|medicine|drug|health|clinic/, '💊'],
  [/build|construct|cement|tool|hardware/, '🧱'],
  [/office|stationery-supplies|business|corporate/, '💼'],
];

/** Neutral last resort — only for names nothing above recognises. */
export const DEFAULT_CATEGORY_ICON = '🏷️';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Glyph for a catalog category. Pass the API's `slug` and `name`; both are
 * optional so callers with partial data still resolve something sensible.
 */
export function categoryIcon(slug?: string | null, name?: string | null, customIcon?: string | null): string {
  if (customIcon?.trim()) return customIcon.trim();
  const rawSlug = (slug ?? '').trim().toLowerCase();
  if (rawSlug && CATEGORY_ICONS[rawSlug]) return CATEGORY_ICONS[rawSlug];

  const rawName = (name ?? '').trim();
  if (!rawName) return DEFAULT_CATEGORY_ICON;

  const nameSlug = slugify(rawName);
  if (nameSlug && CATEGORY_ICONS[nameSlug]) return CATEGORY_ICONS[nameSlug];

  const haystack = `${rawSlug} ${rawName.toLowerCase()}`;
  for (const [pattern, icon] of KEYWORD_ICONS) {
    if (pattern.test(haystack)) return icon;
  }

  return DEFAULT_CATEGORY_ICON;
}
