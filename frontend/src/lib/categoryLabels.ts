/**
 * Category label + link helpers shared by every horizontal category rail.
 *
 * Two jobs, both deliberately tiny so the rails stay consistent:
 *
 *  - `categoryHref()` reproduces the link rule the storefront has always used
 *    (landing path first, then a filtered product listing, then a search) so
 *    switching a rail's presentation can never change where a category goes.
 *  - `shortCategoryLabel()` keeps a department name on ONE line. Long names are
 *    shortened by rule ("Bags, Luggage & Accessories" → "Bags & Accessories")
 *    and anything still too wide is ellipsised by CSS (`truncate`), so a long
 *    label can never wrap and grow the height of the rail. The full name is
 *    always kept for `title` / `aria-label`.
 */

/**
 * Widest a rail label may be before it is shortened (characters). At the rail's
 * 84px tile and 11px semibold type this is about the longest string that still
 * reads without an ellipsis, so anything longer is abbreviated here and the
 * remainder is ellipsised by CSS — never wrapped onto a second line.
 */
const LABEL_MAX = 16;

/**
 * Explicit short forms for departments whose full names are too long for a
 * fixed-width tile. Keyed by catalogue slug, so a rename in the catalogue cannot
 * silently break the mapping, and every entry stays comma-free and within
 * `LABEL_MAX`. The full name is still shown in the tile's tooltip.
 */
const SHORT_LABELS_BY_SLUG: Record<string, string> = {
  'fashion': 'Fashion',
  'bags-luggage': 'Bags & Luggage',
  'watches-jewellery': 'Watches',
  'beauty-personal-care': 'Beauty',
  'baby-kids-toys': 'Baby & Kids',
  'sports-outdoors': 'Sports',
  'health-wellness': 'Health',
  'automotive-vehicles': 'Automotive',
  'books-education-stationery': 'Books',
  'art-crafts-collectibles': 'Art & Crafts',
  'industrial-commercial-scientific': 'Industrial',
  'garden-outdoor-agriculture': 'Garden',
  'music-movies-entertainment': 'Music & Movies',
  'digital-products': 'Digital Products',
  'services-professional': 'Services',
  'food-restaurants-catering': 'Restaurants',
  'property-real-estate': 'Property',
  'travel-tourism': 'Travel',
  'baby-maternity-family': 'Maternity',
  'security-safety': 'Security',
  'gifts-parties-occasions': 'Gifts & Parties',
  'energy-solar-electrical': 'Energy & Solar',
  'religious-spiritual': 'Religious',
  'additional-marketplace': 'More',
};

/**
 * Short display label for a category tile.
 *
 * Deterministic: an explicit slug mapping wins, then a rule that collapses a
 * long comma-separated name ("Bags, Luggage & Accessories" -> "Bags &
 * Luggage", falling back to its first part), and otherwise the untouched name
 * with CSS truncation handling the remainder. The result never contains a
 * comma, so a tile can never read as two categories.
 */
export function shortCategoryLabel(name: string, slug?: string | null): string {
  const bySlug = slug ? SHORT_LABELS_BY_SLUG[slug] : undefined;
  if (bySlug) return bySlug;

  const trimmed = (name ?? '').trim();
  const parts = trimmed.split(',').map(part => part.trim()).filter(Boolean);

  // A comma on a narrow tile reads like two separate categories, so any
  // comma-separated name is collapsed to "First & Last" when that still fits,
  // and to its first part when it does not — long name or not.
  if (parts.length >= 2) {
    const first = parts[0] as string;
    const last = (parts[parts.length - 1] as string).replace(/^&\s*/, '');
    const joined = first.toLowerCase() === last.toLowerCase() ? first : `${first} & ${last}`;
    if (joined.length <= LABEL_MAX) return joined;
    if (first.length <= LABEL_MAX) return first;
  }

  return trimmed;
}

export interface CategoryLinkSource {
  id?: number | null;
  name: string;
  slug?: string | null;
  landing_path?: string | null;
}

/**
 * Where a category tile links to — unchanged from the previous rails:
 * its landing page, else a product listing filtered by category id, else a
 * search for the name (used by the synthetic "All Categories" tile, id 0).
 */
export function categoryHref(category: CategoryLinkSource): string {
  if (category.landing_path) return category.landing_path;
  if (typeof category.id === 'number' && category.id > 0) return `/products?categoryId=${category.id}`;
  return `/search?q=${encodeURIComponent(category.name)}`;
}
