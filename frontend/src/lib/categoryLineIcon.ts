/**
 * Catalog category → line-icon resolver
 * ------------------------------------
 * The sidebar draws stroked line icons instead of emoji glyphs: emoji render
 * inconsistently across platforms (and not at all in some headless/Linux font
 * stacks), which made departments look icon-less next to the slider.
 *
 * Resolution mirrors `categoryIcon.ts` so a category added or renamed in admin
 * still lands on a sensible icon rather than a bare placeholder:
 *   1. exact slug             — `home-living` → home
 *   2. slugified display name — "Home & Living" → `home-living` → home
 *   3. keyword match          — "Garden Furniture" → leaf
 * Only a genuinely unrecognisable name falls back to the neutral tag.
 *
 * This is presentation-only. Names, slugs and destinations are never rewritten.
 */
export type CategoryLineIconName =
  | 'plug' | 'palette' | 'car' | 'blocks' | 'bottle' | 'bag' | 'beauty' | 'book'
  | 'download' | 'monitor' | 'solar' | 'shirt' | 'utensils' | 'leaf' | 'gift'
  | 'basket' | 'health' | 'home' | 'factory' | 'pot' | 'grid' | 'music' | 'paw'
  | 'building' | 'bookOpen' | 'shield' | 'tools' | 'shoe' | 'ball' | 'plane'
  | 'watch' | 'phone' | 'laptop' | 'briefcase' | 'tag';

const SLUG_ICONS: Record<string, CategoryLineIconName> = {
  // Real catalog departments.
  appliances: 'plug',
  'art-crafts-collectibles': 'palette',
  'automotive-vehicles': 'car',
  'baby-kids-toys': 'blocks',
  'baby-maternity-family': 'bottle',
  'bags-luggage-accessories': 'bag',
  'beauty-personal-care': 'beauty',
  'books-education-stationery': 'book',
  'digital-products': 'download',
  'digital-products-software': 'download',
  electronics: 'monitor',
  'energy-solar-electrical': 'solar',
  fashion: 'shirt',
  'fashion-clothing': 'shirt',
  'fashion-apparel': 'shirt',
  'food-restaurants-catering': 'utensils',
  'garden-outdoor-agriculture': 'leaf',
  'gifts-parties-occasions': 'gift',
  'food-drinks': 'basket',
  'grocery-food': 'basket',
  'food-grocery': 'basket',
  'health-wellness': 'health',
  'home-living': 'home',
  'industrial-commercial-scientific-equipment': 'factory',
  'kitchen-dining': 'pot',
  'additional-marketplace-departments': 'grid',
  'more-finds': 'grid',
  'music-movies-entertainment': 'music',
  'pet-supplies': 'paw',
  'property-real-estate': 'building',
  'religious-spiritual-products': 'bookOpen',
  'security-safety': 'shield',
  'services-professional-services': 'tools',
  'shoes-footwear': 'shoe',
  'sports-outdoors': 'ball',
  'travel-tourism': 'plane',
  'watches-jewellery': 'watch',
  // Alternate naming conventions the catalog has been seeded under.
  home: 'home',
  'home-kitchen': 'pot',
  'home-garden': 'leaf',
  'home-decor': 'home',
  furniture: 'home',
  kitchen: 'pot',
  grocery: 'basket',
  groceries: 'basket',
  food: 'utensils',
  clothing: 'shirt',
  shoes: 'shoe',
  bags: 'bag',
  jewelry: 'watch',
  beauty: 'beauty',
  'beauty-health': 'beauty',
  phones: 'phone',
  'phones-tablets': 'phone',
  computers: 'laptop',
  'computers-laptops': 'laptop',
  audio: 'music',
  digital: 'download',
  sports: 'ball',
  books: 'book',
  'books-stationery': 'book',
  automotive: 'car',
  vehicles: 'car',
  'baby-kids': 'blocks',
  'toys-games': 'blocks',
  agriculture: 'leaf',
  'animal-livestock': 'paw',
  pets: 'paw',
  construction: 'tools',
  office: 'briefcase',
  services: 'tools',
  industrial: 'factory',
  wholesale: 'basket',
  'wholesale-bulk-products': 'basket',
  'second-hand-refurbished-products': 'tag',
  'second-hand-products': 'tag',
  pharmacy: 'health',
  health: 'health',
};

/** Keyword → icon, for names the slug/name passes could not match. */
const KEYWORD_ICONS: ReadonlyArray<readonly [RegExp, CategoryLineIconName]> = [
  [/appliance|white-?goods/, 'plug'],
  [/solar|energy|electrical|power/, 'solar'],
  [/art|craft|collectib|hobby/, 'palette'],
  [/beauty|cosmetic|skin|hair|fragrance|personal-care/, 'beauty'],
  [/phone|mobile|tablet|sim|telecom/, 'phone'],
  [/computer|laptop|pc|gadget/, 'laptop'],
  [/electr|tech|gadget|tv|television/, 'monitor'],
  [/digital|software|ebook|course|download/, 'download'],
  [/music|movie|entertain|audio|video/, 'music'],
  [/grocery|groceries|supermarket|bulk|wholesale/, 'basket'],
  [/food|drink|restaurant|cater|snack|beverage|meal/, 'utensils'],
  [/kitchen|dining|cook|utensil/, 'pot'],
  [/fashion|cloth|apparel|wear|tailor/, 'shirt'],
  [/shoe|footwear|sneaker|sandal/, 'shoe'],
  [/bag|luggage|handbag|backpack/, 'bag'],
  [/watch|jewel|gold|ring/, 'watch'],
  [/sport|fitness|gym/, 'ball'],
  [/book|stationer|education|school|library/, 'book'],
  [/religio|spirit|faith/, 'bookOpen'],
  [/car|vehicle|auto|motor|tyre|spare/, 'car'],
  [/baby|maternity|infant|nursing/, 'bottle'],
  [/kid|toy|child|game/, 'blocks'],
  [/garden|outdoor|agricultur|farm|crop|plant/, 'leaf'],
  [/pet|animal|livestock|poultry/, 'paw'],
  [/pharma|medicine|drug|health|clinic|wellness/, 'health'],
  [/secur|safety|protect|surveillance/, 'shield'],
  [/service|repair|professional|consult|hire|tool|construct|hardware/, 'tools'],
  [/industrial|commercial|scientific|factory|machin/, 'factory'],
  [/propert|real-?estate|building|housing|land/, 'building'],
  [/travel|tourism|flight|holiday|hotel/, 'plane'],
  [/gift|party|occasion|celebrat/, 'gift'],
  [/office|business|corporate/, 'briefcase'],
  [/home|living|furnitur|decor|interior/, 'home'],
];

/** Neutral last resort — only for names nothing above recognises. */
export const DEFAULT_CATEGORY_LINE_ICON: CategoryLineIconName = 'tag';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Line icon for a catalog category. Pass the API's `slug` and `name`; both are
 * optional so callers with partial data still resolve something sensible.
 */
export function categoryLineIcon(slug?: string | null, name?: string | null): CategoryLineIconName {
  const rawSlug = (slug ?? '').trim().toLowerCase();
  if (rawSlug && Object.prototype.hasOwnProperty.call(SLUG_ICONS, rawSlug)) return SLUG_ICONS[rawSlug];

  const rawName = (name ?? '').trim();
  if (!rawName) return DEFAULT_CATEGORY_LINE_ICON;

  const nameSlug = slugify(rawName);
  if (nameSlug && Object.prototype.hasOwnProperty.call(SLUG_ICONS, nameSlug)) return SLUG_ICONS[nameSlug];

  const haystack = `${rawSlug} ${rawName.toLowerCase()}`;
  for (const [pattern, icon] of KEYWORD_ICONS) {
    if (pattern.test(haystack)) return icon;
  }

  return DEFAULT_CATEGORY_LINE_ICON;
}
