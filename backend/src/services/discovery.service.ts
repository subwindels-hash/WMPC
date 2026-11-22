import { searchPublicCatalogueSources, giftCardBackingProductIds } from './catalogueSources.service.js';
import { normalizeCatalogueQuery, catalogueTypeMatches } from './catalogueQuery.js';
/**
 * Unified discovery — the ONE search contract behind the main search bar.
 *
 * The existing product search (`search.service.ts`) stays authoritative for
 * products and keeps its response shape. This service extends the same
 * `/search` request into labelled mixed results:
 *
 *   products  — catalogue products (PHYSICAL, DIGITAL, …)
 *   services  — professional service listings (product_type = SERVICE)
 *   providers — professional-service profiles / service vendors & freelancers
 *
 * Everything is read from the same tables the rest of the marketplace uses
 * (products, service_products, professional_service_profiles, vendor_profiles,
 * appointments). Nothing is fabricated, nothing is duplicated, and every read
 * runs under the same cross-tenant PUBLIC posture as the existing search —
 * only ACTIVE / published rows are ever returned.
 */
import { PrismaClient, ProductType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withFreshTenantContext, withTenantContext } from '../config/database.js';
import { searchPlatformContext, expandMarketplaceQuery } from './search.service.js';
import { appointmentUserContext, resolveAppointmentUserTenant } from './appointment.service.js';
import { haversineKm } from './location.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import {
  SERVICE_CATEGORIES,
  availabilityFilterMatches,
  buildFacets,
  compareServicePrices,
  detectDiscoveryIntent,
  entityLabel,
  expandQuery,
  groupDiscovery,
  meaningfulTokens,
  nextAvailableDate,
  normalizeText,
  parseDiscoveryFilters,
  parseSchedule,
  rankDiscovery,
  scoreDiscoveryItem,
  type AvailabilityFilter,
  type DiscoveryEntityType,
  type DiscoveryItem,
  type DiscoveryIntentResult,
  type DiscoverySort,
  type ParsedDiscoveryFilters,
  type ServiceSchedule,
} from './discoveryIntent.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface DiscoveryQuery {
  strictErrors?: boolean;
  /** Internal read-only identity restriction; visibility checks still apply. */
  listingIds?: number[];
  inStockOnly?: boolean;
  availableOnly?: boolean;
  q?: string;
  /** Optional explicit entity restriction (mobile tabs, AI tools). */
  entityTypes?: DiscoveryEntityType[];
  productType?: string;
  currency?: string;
  denomination?: number;
  categoryId?: number;
  /** Service-category slug (repairs, tech-digital, …) or catalogue category name. */
  serviceCategory?: string;
  country?: string;
  state?: string;
  city?: string;
  countryId?: number;
  stateId?: number;
  cityId?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  verifiedOnly?: boolean;
  availability?: AvailabilityFilter;
  deliveryMode?: 'REMOTE' | 'ONSITE' | 'HYBRID';
  providerKind?: 'FREELANCER' | 'BUSINESS' | 'AGENCY';
  sort?: DiscoverySort;
  page?: number;
  limit?: number;
  /** Authenticated caller (adds their OWN bookings; never anyone else's). */
  userId?: number | null;
  role?: string | null;
  tenantId?: number | null;
  now?: Date;
}

export interface RelatedBooking {
  id: number;
  productId: number;
  serviceTitle: string;
  slotStart: string;
  slotEnd: string;
  status: string;
  timezone: string;
  role: 'CUSTOMER' | 'VENDOR';
  bookingUrl: string;
}

export interface DiscoveryResult {
  items: DiscoveryItem[];
  groups: ReturnType<typeof groupDiscovery>;
  facets: ReturnType<typeof buildFacets>;
  intent: DiscoveryIntentResult;
  appliedFilters: ParsedDiscoveryFilters;
  correctedQuery: string | null;
  expandedTokens: string[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  relatedBookings: RelatedBooking[];
  catalogue: { currencies: string[]; denominations: number[] };
  meta: { entityTypes: DiscoveryEntityType[]; sort: DiscoverySort; ranking: 'hybrid-keyword'; tookMs: number; labels: Record<DiscoveryEntityType, string> };
}

function num(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstImage(value: unknown): string | null {
  const images = Array.isArray(value) ? value : (value as { images?: unknown } | null)?.images;
  if (Array.isArray(images) && typeof images[0] === 'string') return images[0];
  return null;
}

function jsonArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function cityFilterMatches(item: { location?: { country?: string | null; state?: string | null; city?: string | null } }, query: DiscoveryQuery, filters: ParsedDiscoveryFilters): boolean {
  const wanted = {
    city: query.city ?? filters.location.city,
    state: query.state ?? filters.location.state,
    country: query.country ?? filters.location.country,
  };
  const have = item.location ?? {};
  for (const [key, value] of Object.entries(wanted)) {
    if (!value) continue;
    const target = normalizeText(value);
    const actual = normalizeText(String(have[key as keyof typeof have] ?? ''));
    if (!actual) return false;
    if (!actual.includes(target) && !target.includes(actual)) return false;
  }
  return true;
}

function withinRadius(item: DiscoveryItem, query: DiscoveryQuery): boolean {
  if (!query.lat || !query.lng || !query.radiusKm) return true;
  if (item.distanceKm == null) return false;
  return item.distanceKm <= query.radiusKm;
}

function priceInBand(item: DiscoveryItem, filters: ParsedDiscoveryFilters): boolean {
  const min = filters.minPrice;
  const max = filters.maxPrice;
  if (min == null && max == null) return true;
  const low = item.price ?? item.priceMax ?? null;
  const high = item.priceMax ?? item.price ?? null;
  if (low == null) return false;
  if (min != null && high != null && high < min) return false;
  if (max != null && low > max) return false;
  return true;
}

function deliveryMatches(item: DiscoveryItem, filters: ParsedDiscoveryFilters): boolean {
  if (!filters.deliveryMode) return true;
  const modes = item.deliveryModes ?? [];
  if (!modes.length) return true; // unspecified: never excluded
  return modes.includes(filters.deliveryMode);
}

async function cityCoordinates(names: string[]): Promise<Map<string, { lat: number; lng: number }>> {
  const map = new Map<string, { lat: number; lng: number }>();
  const wanted = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (!wanted.length) return map;
  try {
    const rows = await prisma.city.findMany({
      where: { OR: wanted.map((name) => ({ name: { equals: name, mode: 'insensitive' as const } })) },
      select: { name: true, lat: true, lng: true },
      take: 50,
    });
    for (const row of rows) {
      const lat = num(row.lat);
      const lng = num(row.lng);
      if (lat != null && lng != null) map.set(normalizeText(row.name), { lat, lng });
    }
  } catch {
    /* geo reference data is optional — distance simply stays unknown */
  }
  return map;
}

function distanceFor(city: string | null | undefined, coords: Map<string, { lat: number; lng: number }>, query: DiscoveryQuery): number | null {
  if (!query.lat || !query.lng || !city) return null;
  const point = coords.get(normalizeText(city));
  if (!point) return null;
  return Math.round(haversineKm(query.lat, query.lng, point.lat, point.lng) * 10) / 10;
}

function serviceCategoryName(slug: string | null | undefined): string | null {
  if (!slug) return null;
  const category = SERVICE_CATEGORIES.find((candidate) => candidate.slug === slug || candidate.catalogSlug === slug);
  return category ? category.name : slug;
}

/* ------------------------------------------------------------------ products */

interface ProductRow {
  attributes?: Array<{ name: string; value: string }>;
  warranty_info?: string | null;
  stock: number;
  brand?: { name: string } | null;
  id: number;
  name: string;
  description: string | null;
  price: unknown;
  currency: string;
  tags: string[];
  average_rating: unknown;
  rating_count: number;
  sales_count: number;
  images: unknown;
  product_type: string;
  category: { id: number; name: string; slug: string; parent?: { name: string } | null } | null;
  vendor: { id: number; vendor_profile: { business_name: string; is_verified: boolean; vendor_type: string; logo_url: string | null } | null } | null;
  service_extension: {
    headline: string | null;
    skills: string[];
    languages: string[];
    pricing_unit: string;
    delivery_mode: string;
    duration_minutes: number;
    city_name: string | null;
    state_name: string | null;
    country_name: string | null;
    availability: unknown;
    credentials: unknown;
    portfolio: unknown;
    contact_action: string;
  } | null;
  booking_extension: { availability: unknown; timezone: string; max_per_slot: number } | null;
}

async function loadProductRows(tokens: string[], query: DiscoveryQuery): Promise<ProductRow[]> {
  const where: Record<string, unknown> = { status: 'ACTIVE', vendor: { account_status: 'ACTIVE', ...(query.verifiedOnly ? { vendor_profile: { is_verified: true } } : {}) } };
  if (query.listingIds) where.id = { in: query.listingIds.filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 10) };
  if (query.minRating != null) where.average_rating = { gte: query.minRating };
  if (query.currency) where.currency = query.currency.toUpperCase();
  if (query.availableOnly) where.AND = [{ OR: [{ product_type: { notIn: ['PHYSICAL', 'ANIMAL'] } }, { stock: { gt: 0 } }] }];
  if (query.inStockOnly) where.stock = { gt: 0 };
  if (query.productType) where.product_type = query.productType.toUpperCase();
  if (query.categoryId) where.category_id = query.categoryId;
  const searchTerms = tokens.length ? tokens : query.q ? [query.q.trim()] : [];
  if (searchTerms.length) {
    const or: Record<string, unknown>[] = [];
    for (const term of searchTerms.slice(0, 6)) {
      if (term.length < 2) continue;
      or.push(
        { name: { contains: term, mode: 'insensitive' } },
        { category: { name: { contains: term, mode: 'insensitive' } } },
        { category: { parent: { name: { contains: term, mode: 'insensitive' } } } },
        { brand: { name: { contains: term, mode: 'insensitive' } } },
        { description: { contains: term, mode: 'insensitive' } },
        { tags: { has: term } },
        { vendor: { vendor_profile: { business_name: { contains: term, mode: 'insensitive' } } } },
        { vendor: { vendor_profile: { what_are_you_selling: { contains: term, mode: 'insensitive' } } } },
        { service_extension: { is: { skills: { has: term } } } },
        { service_extension: { is: { city_name: { contains: term, mode: 'insensitive' } } } },
      );
    }
    const types = Object.values(ProductType).filter(type => catalogueTypeMatches(type, searchTerms));
    if (types.length) or.push({ product_type: { in: types } });
    if (or.length) where.OR = or;
  }
  if (query.minPrice != null || query.maxPrice != null) {
    where.price = {
      ...(query.minPrice != null ? { gte: query.minPrice } : {}),
      ...(query.maxPrice != null ? { lte: query.maxPrice } : {}),
    };
  }
  return withFreshTenantContext(searchPlatformContext(), async db => {
    const backingIds = await giftCardBackingProductIds(db);
    if (backingIds.length) where.id = { ...(where.id as object ?? {}), notIn: backingIds };
    const include = {
      category: { select: { id: true, name: true, slug: true, parent: { select: { name: true } } } },
      brand: { select: { name: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true, vendor_type: true, logo_url: true } } } },
      service_extension: true,
      attributes: { select: { name: true, value: true }, take: 40 },
      booking_extension: { select: { availability: true, timezone: true, max_per_slot: true } },
    } as const;
    // Exact names must not disappear behind the popularity-bounded pool.
    const exact = query.q?.trim() ? await db.product.findMany({ where: { ...where, name: { equals: query.q.trim(), mode: 'insensitive' } }, include, take: 10 }) : [];
    const rows = await db.product.findMany({ where, include, orderBy: [{ sales_count: 'desc' }, { created_at: 'desc' }], take: 300 });
    return [...new Map([...exact, ...rows].map(row => [row.id, row])).values()];
  }) as unknown as Promise<ProductRow[]>;
}

function productToItem(row: ProductRow, coords: Map<string, { lat: number; lng: number }>, query: DiscoveryQuery, now: Date): Omit<DiscoveryItem, 'score' | 'matchedOn'> {
  const extension = row.service_extension;
  const isService = String(row.product_type).toUpperCase() === 'SERVICE' || Boolean(extension);
  const schedule: ServiceSchedule = {
    ...parseSchedule(extension?.availability),
    ...parseSchedule(row.booking_extension?.availability),
  };
  const tagCategory = (row.tags ?? []).find((tag) => SERVICE_CATEGORIES.some((category) => category.slug === tag));
  const location = {
    country: extension?.country_name ?? null,
    state: extension?.state_name ?? null,
    city: extension?.city_name ?? null,
  };
  const price = num(row.price);
  return {
    specifications: Object.fromEntries([...(row.attributes ?? []).map(a => [a.name.slice(0, 80), a.value.slice(0, 300)]), ...(row.warranty_info ? [['Warranty', row.warranty_info.slice(0, 300)]] : [])]),
    stock: isService ? undefined : row.stock,
    productType: row.product_type,
    skills: [...(extension?.skills ?? []), ...(row.tags ?? []), ...(row.brand?.name ? [row.brand.name] : []), ...(row.category?.parent?.name ? [row.category.parent.name] : []), row.product_type.replace(/_/g, ' '), row.product_type.replace(/_/g, ' ') + 's'],
    entityType: isService ? 'SERVICE' : 'PRODUCT',
    id: row.id,
    title: extension?.headline?.trim() || row.name,
    subtitle: isService ? row.name : row.vendor?.vendor_profile?.business_name ?? null,
    description: row.description,
    category: isService ? serviceCategoryName(tagCategory) ?? row.category?.name ?? null : row.category?.name ?? null,
    categorySlug: isService ? tagCategory ?? extension?.skills?.[0] ?? null : row.category?.slug ?? null,
    price,
    priceMax: null,
    priceUnit: isService ? extension?.pricing_unit ?? 'PROJECT' : null,
    currency: row.currency ?? 'NGN',
    rating: num(row.average_rating) ?? 0,
    ratingCount: Number(row.rating_count ?? 0),
    verified: Boolean(row.vendor?.vendor_profile?.is_verified),
    vendorId: row.vendor?.id ?? null,
    vendorName: row.vendor?.vendor_profile?.business_name ?? null,
    image: firstImage(row.images) ?? row.vendor?.vendor_profile?.logo_url ?? null,
    url: isService ? `/services/listings/${row.id}` : `/products/${row.id}`,
    location,
    distanceKm: isService ? distanceFor(location.city, coords, query) : null,
    deliveryModes: isService && extension?.delivery_mode ? [extension.delivery_mode] : [],
    providerKind: null,
    languages: isService ? extension?.languages ?? [] : [],
    credentials: isService ? jsonArray(extension?.credentials) : [],
    portfolio: isService ? jsonArray(extension?.portfolio) : [],
    availability: schedule,
    nextAvailable: nextAvailableDate(schedule, now),
    contactAction: isService ? extension?.contact_action ?? 'MESSAGE' : null,
    bookingUrl: isService ? `/bookings?service=${row.id}` : null,
  };
}

/* ----------------------------------------------------------------- providers */

interface ProviderRow {
  user_id: number;
  display_name: string;
  headline: string;
  bio: string | null;
  categories: string[];
  skills: string[];
  languages: string[];
  hourly_rate: unknown;
  currency: string;
  provider_kind: string;
  delivery_modes: string[];
  country_name: string | null;
  state_name: string | null;
  city_name: string | null;
  service_radius_km: number;
  credentials: unknown;
  portfolio: unknown;
  availability: unknown;
  is_verified: boolean;
  verification_status: string;
  rating_average: unknown;
  rating_count: number;
  completed_jobs: number;
  user: { id: number; first_name: string; last_name: string; vendor_profile: { business_name: string; logo_url: string | null; is_verified: boolean } | null } | null;
}

async function loadProviderRows(tokens: string[], query: DiscoveryQuery): Promise<ProviderRow[]> {
  const where: Record<string, unknown> = { status: 'ACTIVE' };
  const searchTerms = (tokens.length ? tokens : query.q ? [query.q.trim()] : []).filter((term) => term.length >= 2).slice(0, 6);
  if (searchTerms.length) {
    where.OR = searchTerms.flatMap((term) => [
      { display_name: { contains: term, mode: 'insensitive' } },
      { headline: { contains: term, mode: 'insensitive' } },
      { bio: { contains: term, mode: 'insensitive' } },
      { skills: { has: term } },
      { categories: { has: term } },
      { city_name: { contains: term, mode: 'insensitive' } },
    ]);
  }
  if (query.providerKind) where.provider_kind = query.providerKind;
  if (query.city) where.city_name = { contains: query.city, mode: 'insensitive' };
  if (query.state) where.state_name = { contains: query.state, mode: 'insensitive' };
  if (query.minRating != null) where.rating_average = { gte: query.minRating };
  if (query.verifiedOnly) where.is_verified = true;
  return withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.professionalServiceProfile.findMany({
    where,
    include: { user: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true } } } } },
    orderBy: [{ is_verified: 'desc' }, { rating_average: 'desc' }, { updated_at: 'desc' }],
    take: 200,
  })) as unknown as Promise<ProviderRow[]>;
}

function providerToItem(row: ProviderRow, coords: Map<string, { lat: number; lng: number }>, query: DiscoveryQuery, now: Date): Omit<DiscoveryItem, 'score' | 'matchedOn'> {
  const schedule = parseSchedule(row.availability);
  const categorySlug = (row.categories ?? []).find((slug) => SERVICE_CATEGORIES.some((category) => category.slug === slug)) ?? null;
  const location = { country: row.country_name, state: row.state_name, city: row.city_name };
  return {
    entityType: 'PROVIDER',
    id: row.user_id,
    title: row.user?.vendor_profile?.business_name || row.display_name,
    subtitle: row.headline,
    description: row.bio,
    category: serviceCategoryName(categorySlug),
    categorySlug,
    price: num(row.hourly_rate),
    priceMax: null,
    priceUnit: row.hourly_rate != null ? 'HOUR' : null,
    currency: row.currency ?? 'NGN',
    rating: num(row.rating_average) ?? 0,
    ratingCount: Number(row.rating_count ?? 0),
    verified: Boolean(row.is_verified),
    vendorId: row.user_id,
    vendorName: row.user?.vendor_profile?.business_name ?? row.display_name,
    image: row.user?.vendor_profile?.logo_url ?? null,
    url: `/stores/${row.user_id}`,
    location,
    distanceKm: distanceFor(location.city, coords, query),
    deliveryModes: row.delivery_modes ?? [],
    providerKind: row.provider_kind,
    skills: row.skills ?? [],
    languages: row.languages ?? [],
    credentials: jsonArray(row.credentials),
    portfolio: jsonArray(row.portfolio),
    availability: schedule,
    nextAvailable: nextAvailableDate(schedule, now),
    contactAction: 'MESSAGE',
    bookingUrl: `/bookings?provider=${row.user_id}`,
  };
}

/**
 * Service vendors without a professional profile still need to appear as
 * providers (their store is the profile). Reuses vendor_profiles — no duplicate
 * provider record is created.
 */
async function loadServiceVendors(tokens: string[], query: DiscoveryQuery): Promise<Array<{ user_id: number; business_name: string; what_are_you_selling: string; business_description: string | null; logo_url: string | null; is_verified: boolean; user: { id: number; _count: { products: number } } }>> {
  const where: Record<string, unknown> = { vendor_type: 'SERVICE' };
  const searchTerms = (tokens.length ? tokens : query.q ? [query.q.trim()] : []).filter((term) => term.length >= 2).slice(0, 6);
  if (searchTerms.length) {
    where.OR = searchTerms.flatMap((term) => [
      { business_name: { contains: term, mode: 'insensitive' } },
      { what_are_you_selling: { contains: term, mode: 'insensitive' } },
      { business_description: { contains: term, mode: 'insensitive' } },
    ]);
  }
  if (query.verifiedOnly) where.is_verified = true;
  return withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.vendorProfile.findMany({
    where,
    include: { user: { select: { id: true, _count: { select: { products: { where: { status: 'ACTIVE', product_type: 'SERVICE' } } } } } } },
    orderBy: [{ is_verified: 'desc' }, { updated_at: 'desc' }],
    take: 100,
  })) as unknown as Promise<Array<{ user_id: number; business_name: string; what_are_you_selling: string; business_description: string | null; logo_url: string | null; is_verified: boolean; user: { id: number; _count: { products: number } } }>>;
}

/* ------------------------------------------------------- related bookings */

export async function relatedServiceBookings(userId: number | null | undefined, role: string | null | undefined, limit = 5): Promise<RelatedBooking[]> {
  if (!userId || (role !== 'CUSTOMER' && role !== 'VENDOR')) return [];
  const tenantId = await resolveAppointmentUserTenant(userId);
  return withTenantContext(appointmentUserContext(tenantId), async (dbtx) => {
    const rows = await dbtx.appointment.findMany({
      where: {
        ...(role === 'VENDOR' ? { vendor_id: userId } : { customer_id: userId }),
        status: { notIn: ['CANCELLED'] },
        slot_start: { gte: new Date(Date.now() - 86_400_000) },
      },
      include: { product: { select: { id: true, name: true } } },
      orderBy: { slot_start: 'asc' },
      take: Math.max(1, Math.min(20, limit)),
    });
    return rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      serviceTitle: row.product?.name ?? `Service #${row.product_id}`,
      slotStart: new Date(row.slot_start).toISOString(),
      slotEnd: new Date(row.slot_end).toISOString(),
      status: row.status,
      timezone: row.timezone,
      role: role === 'VENDOR' ? 'VENDOR' as const : 'CUSTOMER' as const,
      bookingUrl: '/bookings',
    }));
  });
}

/* ------------------------------------------------------------------- search */

export async function searchDiscovery(query: DiscoveryQuery): Promise<DiscoveryResult> {
  const startedAt = Date.now();
  const now = query.now ?? new Date();
  query = { ...query, q: normalizeCatalogueQuery(query.q ?? '') };
  const intent = detectDiscoveryIntent(query.q ?? '');
  const parsed = parseDiscoveryFilters(query.q ?? '', now);
  const expanded = expandQuery(query.q ?? '');
  const synonyms = await withFreshTenantContext(searchPlatformContext(), db => db.searchSynonym.findMany({ where: { is_active: true, OR: meaningfulTokens(query.q ?? '').map(term => ({ term: { equals: term, mode: 'insensitive' as const } })) }, select: { term: true, synonyms: true }, take: 20 })).catch(error => { if (query.strictErrors) throw error; return []; });
  const tokens = [...new Set([...expanded.expandedTokens, ...expandMarketplaceQuery(query.q ?? '').flatMap(meaningfulTokens), ...synonyms.flatMap(row => row.synonyms.flatMap(meaningfulTokens))])];

  const filters: ParsedDiscoveryFilters = {
    ...parsed,
    ...(query.minPrice != null ? { minPrice: query.minPrice } : {}),
    ...(query.maxPrice != null ? { maxPrice: query.maxPrice } : {}),
    ...(query.minRating != null ? { minRating: Math.max(parsed.minRating ?? 0, query.minRating) } : {}),
    ...(query.verifiedOnly ? { verifiedOnly: true } : {}),
    ...(query.deliveryMode ? { deliveryMode: query.deliveryMode } : {}),
    ...(query.providerKind ? { providerKind: query.providerKind } : {}),
    ...(query.serviceCategory ? { serviceCategory: query.serviceCategory } : {}),
    ...(query.city ? { location: { ...parsed.location, city: query.city } } : {}),
    ...(query.state ? { location: { ...parsed.location, state: query.state } } : {}),
    ...(query.country ? { location: { ...parsed.location, country: query.country } } : {}),
    availability: query.availability ?? parsed.availability,
  };

  const wanted: DiscoveryEntityType[] = query.entityTypes?.length
    ? query.entityTypes
    : intent.intent === 'PRODUCT' ? ['PRODUCT', 'SERVICE'] : ['PRODUCT', 'SERVICE', 'PROVIDER'];

  const [productRows, providerRows, vendorRows, catalogueOffers] = await Promise.all([
    wanted.includes('PRODUCT') || wanted.includes('SERVICE')
      ? loadProductRows(tokens, { ...query, minPrice: filters.minPrice, maxPrice: filters.maxPrice, minRating: filters.minRating, verifiedOnly: filters.verifiedOnly }).catch(error => { if (query.strictErrors) throw error; return [] as ProductRow[]; })
      : Promise.resolve([] as ProductRow[]),
    wanted.includes('PROVIDER') ? loadProviderRows(tokens, query).catch(error => { if (query.strictErrors) throw error; return [] as ProviderRow[]; }) : Promise.resolve([] as ProviderRow[]),
    wanted.includes('PROVIDER') ? loadServiceVendors(tokens, query).catch(error => { if (query.strictErrors) throw error; return []; }) : Promise.resolve([]),
    wanted.includes('PRODUCT') ? searchPublicCatalogueSources({ ...query, minPrice: filters.minPrice, maxPrice: filters.maxPrice, minRating: filters.minRating, verifiedOnly: filters.verifiedOnly }).catch(error => { if (query.strictErrors) throw error; return []; }) : Promise.resolve([]),
  ]);

  const cityNames = [
    ...productRows.map((row) => row.service_extension?.city_name ?? null),
    ...providerRows.map((row) => row.city_name ?? null),
  ].filter((name): name is string => Boolean(name));
  const coords = await cityCoordinates(cityNames);

  const items: DiscoveryItem[] = [...catalogueOffers];
  for (const row of productRows) {
    const base = productToItem(row, coords, query, now);
    if (wanted.includes(base.entityType) === false) continue;
    const { score, matchedOn } = scoreDiscoveryItem(base, { query: query.q ?? '', tokens, intent: intent.intent, serviceCategory: query.serviceCategory ?? null, now });
    items.push({ ...base, score, matchedOn });
  }
  for (const row of providerRows) {
    const base = providerToItem(row, coords, query, now);
    const { score, matchedOn } = scoreDiscoveryItem(base, { query: query.q ?? '', tokens, intent: intent.intent, serviceCategory: query.serviceCategory ?? null, now });
    items.push({ ...base, score, matchedOn });
  }
  const profileUserIds = new Set(providerRows.map((row) => row.user_id));
  for (const row of vendorRows) {
    if (profileUserIds.has(row.user_id)) continue; // the professional profile is richer; never double-list
    const base: Omit<DiscoveryItem, 'score' | 'matchedOn'> = {
      entityType: 'PROVIDER',
      id: row.user_id,
      title: row.business_name,
      subtitle: row.what_are_you_selling,
      description: row.business_description,
      category: 'Service business',
      categorySlug: null,
      price: null,
      priceMax: null,
      priceUnit: null,
      currency: 'NGN',
      rating: 0,
      ratingCount: 0,
      verified: row.is_verified,
      vendorId: row.user_id,
      vendorName: row.business_name,
      image: row.logo_url,
      url: `/stores/${row.user_id}`,
      location: {},
      distanceKm: null,
      deliveryModes: [],
      providerKind: 'BUSINESS',
      skills: [],
      languages: [],
      credentials: [],
      portfolio: [],
      availability: {},
      nextAvailable: null,
      contactAction: 'MESSAGE',
      bookingUrl: `/bookings?provider=${row.user_id}`,
    };
    const { score, matchedOn } = scoreDiscoveryItem(base, { query: query.q ?? '', tokens, intent: intent.intent, serviceCategory: query.serviceCategory ?? null, now });
    items.push({ ...base, score, matchedOn });
  }

  const filtered = items.filter((item) => {
    if (query.listingIds && !query.listingIds.includes(item.id)) return false;
    // A keyword query must actually match something on the row; otherwise a
    // verified/popular unrelated listing would leak into every search.
    if (tokens.length && item.matchedOn.length === 0) return false;
    // Relevance floor: an incidental word overlap in a long description must
    // not surface a listing that has nothing to do with the query.
    if (tokens.length && item.score < 20 && !item.matchedOn.some(field => ['title', 'skill', 'category', 'provider', 'specialized-catalogue'].includes(field))) return false;
    if (filters.minRating != null && item.rating < filters.minRating) return false;
    if (filters.verifiedOnly && !item.verified) return false;
    if (!priceInBand(item, filters)) return false;
    if (!deliveryMatches(item, filters)) return false;
    if (filters.providerKind && item.entityType === 'PROVIDER' && item.providerKind !== filters.providerKind) return false;
    // A category inferred from free text ("photographers") is a RANKING signal,
    // never a hard filter — otherwise a correctly tagged listing in a sibling
    // category would disappear. Only an explicit `serviceCategory` filter does that.
    if (query.serviceCategory && item.categorySlug && item.categorySlug !== query.serviceCategory) return false;
    if (!cityFilterMatches(item, query, filters)) return false;
    if (!withinRadius(item, query)) return false;
    if (!availabilityFilterMatches(item.availability ?? {}, filters.availability, now)) return false;
    return true;
  });

  const sort: DiscoverySort = query.sort ?? (filters.affordable ? 'price_asc' : 'relevance');
  const ranked = rankDiscovery(filtered, sort, { lat: query.lat, lng: query.lng });
  const { page, limit, skip } = getPagination(query);
  const paginated = ranked.slice(skip, skip + limit);

  const relatedBookings = await relatedServiceBookings(query.userId ?? null, query.role ?? null).catch(() => []);

  return {
    items: paginated,
    groups: groupDiscovery(ranked, 8),
    facets: buildFacets(filtered, now),
    intent,
    appliedFilters: filters,
    correctedQuery: expanded.corrections.length ? expanded.raw.replace(new RegExp(expanded.corrections[0].from, 'i'), expanded.corrections[0].to) : null,
    expandedTokens: expanded.expandedTokens,
    pagination: paginationMeta(page, limit, ranked.length).pagination,
    relatedBookings,
    catalogue: { currencies: [...new Set(catalogueOffers.map(row => row.currency))], denominations: [...new Set(catalogueOffers.map(row => row.denomination!).filter(Number.isFinite))] },
    meta: {
      entityTypes: wanted,
      sort,
      ranking: 'hybrid-keyword',
      tookMs: Date.now() - startedAt,
      labels: { PRODUCT: 'Products', SERVICE: 'Professional services', PROVIDER: 'Service providers & vendors' },
    },
  };
}

/** Price comparison over the same authoritative result set (AI + UI reuse). */
export function compareDiscoveryPrices(items: DiscoveryItem[]) {
  return compareServicePrices(items);
}

/** Row label rendered by both clients ("Freelancer", "Professional service · per hour"). */
export function discoveryEntityLabel(item: DiscoveryItem): string {
  return entityLabel(item);
}

/* -------------------------------------------------------------- autocomplete */

export interface DiscoverySuggestion {
  type: 'product' | 'service' | 'provider' | 'category' | 'query';
  id?: number;
  label: string;
  sublabel?: string | null;
  url?: string;
  icon?: string;
  verified?: boolean;
}

export async function discoveryAutocomplete(rawPrefix: string, limit = 6): Promise<{ suggestions: DiscoverySuggestion[]; corrected: string | null }> {
  const prefix = (rawPrefix ?? '').trim();
  if (prefix.length < 2) return { suggestions: [], corrected: null };
  const expanded = expandQuery(prefix);
  const term = prefix;
  const mode = 'insensitive' as const;

  const [products, services, providers] = await Promise.all([
    withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findMany({
      where: { status: 'ACTIVE', OR: [{ name: { contains: term, mode } }, { tags: { has: term.toLowerCase() } }] },
      select: { id: true, name: true, product_type: true, images: true, price: true, service_extension: { select: { pricing_unit: true } } },
      orderBy: { sales_count: 'desc' },
      take: limit,
    })).catch(() => []),
    withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findMany({
      where: {
        status: 'ACTIVE',
        product_type: 'SERVICE',
        OR: [
          { name: { contains: term, mode } },
          { description: { contains: term, mode } },
          { service_extension: { is: { skills: { has: term.toLowerCase() } } } },
          { tags: { has: term.toLowerCase() } },
        ],
      },
      select: { id: true, name: true, price: true, service_extension: { select: { headline: true, pricing_unit: true } } },
      take: limit,
    })).catch(() => []),
    withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.professionalServiceProfile.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { display_name: { contains: term, mode } },
          { headline: { contains: term, mode } },
          { skills: { has: term.toLowerCase() } },
          { categories: { has: term.toLowerCase() } },
        ],
      },
      select: { user_id: true, display_name: true, headline: true, is_verified: true },
      take: limit,
    })).catch(() => []),
  ]);

  const suggestions: DiscoverySuggestion[] = [];
  const seen = new Set<string>();
  const push = (suggestion: DiscoverySuggestion) => {
    const key = `${suggestion.type}:${suggestion.id ?? suggestion.label}`;
    if (seen.has(key)) return;
    seen.add(key);
    suggestions.push(suggestion);
  };

  for (const category of SERVICE_CATEGORIES) {
    if (category.slug.startsWith(term.toLowerCase()) || category.name.toLowerCase().includes(term.toLowerCase())) {
      push({ type: 'category', label: category.name, sublabel: 'Service category', url: `/search?serviceCategory=${category.slug}`, icon: '🧰' });
    }
  }
  for (const row of services) {
    push({ type: 'service', id: row.id, label: row.service_extension?.headline || row.name, sublabel: row.price != null ? `${row.service_extension?.pricing_unit ?? 'PROJECT'} · ₦${Number(row.price).toLocaleString()}` : 'Professional service', url: `/services/listings/${row.id}`, icon: '🧰' });
  }
  for (const row of providers) {
    push({ type: 'provider', id: row.user_id, label: row.display_name, sublabel: `${row.headline}${row.is_verified ? ' · Verified' : ''}`, url: `/stores/${row.user_id}`, icon: '👤', verified: row.is_verified });
  }
  for (const row of products) {
    if (String(row.product_type) === 'SERVICE') continue;
    push({ type: 'product', id: row.id, label: row.name, sublabel: row.price != null ? `₦${Number(row.price).toLocaleString()}` : undefined, url: `/products/${row.id}`, icon: '🛍️' });
  }
  if (!suggestions.length && expanded.corrections.length) {
    push({ type: 'query', label: expanded.corrections[0].to, sublabel: 'Did you mean…', url: `/search?q=${encodeURIComponent(expanded.corrections[0].to)}`, icon: '🔎' });
  }
  return { suggestions: suggestions.slice(0, limit * 3), corrected: expanded.corrections[0]?.to ?? null };
}
