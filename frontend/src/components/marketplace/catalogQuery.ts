export const CATALOG_SORTS = ['relevance', 'price_asc', 'price_desc', 'rating', 'newest', 'distance', 'availability'] as const;
export type CatalogSort = typeof CATALOG_SORTS[number];

export const SERVICE_CATEGORY_OPTIONS = [
  { slug: 'repairs', label: 'Repairs & maintenance' },
  { slug: 'home-services', label: 'Home & property' },
  { slug: 'tech-digital', label: 'Tech & digital' },
  { slug: 'business-legal', label: 'Business & legal' },
  { slug: 'beauty-wellness', label: 'Beauty & wellness' },
  { slug: 'events-catering', label: 'Events & catering' },
  { slug: 'education', label: 'Education & tutoring' },
  { slug: 'health-care', label: 'Health & care' },
  { slug: 'logistics', label: 'Logistics & delivery' },
  { slug: 'construction', label: 'Construction & trades' },
  { slug: 'private-security-hire', label: 'Private Security Hire' },
  { slug: 'other-services', label: 'Other services' },
] as const;

export const AVAILABILITY_OPTIONS = [
  { value: 'any', label: 'Any time' },
  { value: 'today', label: 'Available today' },
  { value: 'tomorrow', label: 'Available tomorrow' },
  { value: 'weekend', label: 'Available this weekend' },
  { value: 'week', label: 'Available this week' },
] as const;

export const DELIVERY_OPTIONS = [
  { value: 'REMOTE', label: 'Remote / online' },
  { value: 'ONSITE', label: 'On-site' },
  { value: 'HYBRID', label: 'Hybrid' },
] as const;

/**
 * URL → server query for the ONE catalogue/search contract.
 *
 * Existing product URL parameters keep their meaning. The Session-40 additions
 * (service category, availability, rating, delivery, verified, product type)
 * are additive and only sent when present, so old links stay byte-identical.
 */
export function catalogQuery(params: URLSearchParams, vendorId?: number) {
  const positiveInt = (key: string) => { const value = Number(params.get(key)); return Number.isSafeInteger(value) && value > 0 ? value : undefined; };
  const price = (key: string) => { const raw = params.get(key); const value = Number(raw); return raw !== null && raw !== '' && Number.isFinite(value) && value >= 0 ? value : undefined; };
  const sort = params.get('sort');
  const availability = params.get('availability');
  const deliveryMode = params.get('deliveryMode');
  const minRating = Number(params.get('minRating'));
  return {
    q: (params.get('q') || '').slice(0, 200),
    categoryId: positiveInt('categoryId'),
    vendorId: vendorId ?? positiveInt('vendorId'),
    minPrice: price('minPrice'),
    maxPrice: price('maxPrice'),
    sort: CATALOG_SORTS.includes(sort as CatalogSort) ? sort as CatalogSort : 'relevance' as CatalogSort,
    page: positiveInt('page') ?? 1,
    limit: 24,
    ...(params.get('serviceCategory') ? { serviceCategory: String(params.get('serviceCategory')).slice(0, 60) } : {}),
    ...(availability && AVAILABILITY_OPTIONS.some((option) => option.value === availability) ? { availability } : {}),
    ...(deliveryMode && DELIVERY_OPTIONS.some((option) => option.value === deliveryMode) ? { deliveryMode } : {}),
    ...(Number.isFinite(minRating) && minRating > 0 ? { minRating } : {}),
    ...(params.get('verifiedOnly') === '1' ? { verifiedOnly: true } : {}),
    ...(params.get('productType') ? { productType: String(params.get('productType')).slice(0, 40) } : {}),
    // Department separation (2026-10-31): pass an explicit department filter
    // through to the search API (marketplace | food | services | all).
    ...(['marketplace', 'food', 'services', 'all'].includes(String(params.get('department'))) ? { department: String(params.get('department')) } : {}),
    ...(params.get('lat') && params.get('lng')
      ? { lat: Number(params.get('lat')), lng: Number(params.get('lng')), ...(params.get('radiusKm') ? { radiusKm: Number(params.get('radiusKm')) } : {}) }
      : {}),
  };
}
