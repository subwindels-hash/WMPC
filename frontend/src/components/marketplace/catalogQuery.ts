export const CATALOG_SORTS = ['relevance', 'price_asc', 'price_desc', 'rating', 'newest'] as const;
export type CatalogSort = typeof CATALOG_SORTS[number];
export function catalogQuery(params: URLSearchParams, vendorId?: number) {
  const positiveInt = (key: string) => { const value = Number(params.get(key)); return Number.isSafeInteger(value) && value > 0 ? value : undefined; };
  const price = (key: string) => { const raw = params.get(key); const value = Number(raw); return raw !== null && raw !== '' && Number.isFinite(value) && value >= 0 ? value : undefined; };
  const sort = params.get('sort');
  return { q: (params.get('q') || '').slice(0, 200), categoryId: positiveInt('categoryId'), vendorId: vendorId ?? positiveInt('vendorId'), minPrice: price('minPrice'), maxPrice: price('maxPrice'), sort: CATALOG_SORTS.includes(sort as CatalogSort) ? sort as CatalogSort : 'relevance' as CatalogSort, page: positiveInt('page') ?? 1, limit: 24 };
}
