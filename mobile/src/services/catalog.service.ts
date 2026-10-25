/**
 * Catalogue, discovery and storefront reads.
 *
 * Every function hits the authoritative WMPC backend. Failures are surfaced to
 * the screen (never replaced with invented catalogue data), because the mobile
 * storefront must show exactly what the web storefront sells.
 */
import api, { getData, postData } from "../api/client";
import { getAccessToken, rememberProductView } from "../api/storage";
import type {
  CatalogQuery,
  DiscoveryGroups,
  DiscoveryItem,
  RelatedBooking,
  CatalogVendorMatch,
  HomeAnnouncement,
  HomeLiveStream,
  Paginated,
  Product,
  ProductCategory,
  ProductType,
} from "../types";

export const CATALOG_SORTS = [
  { value: "relevance", label: "Recommended" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
  { value: "newest", label: "Newest listings" },
] as const;

export const PRODUCT_TYPE_FILTERS: {
  value: ProductType | "ALL";
  label: string;
  icon: string;
}[] = [
  { value: "ALL", label: "All products", icon: "grid-outline" },
  { value: "PHYSICAL", label: "Physical goods", icon: "cube-outline" },
  {
    value: "DIGITAL",
    label: "Digital downloads",
    icon: "cloud-download-outline",
  },
  { value: "SERVICE", label: "Services", icon: "construct-outline" },
  { value: "COURSE", label: "Courses", icon: "school-outline" },
  { value: "EVENT_TICKET", label: "Tickets", icon: "ticket-outline" },
  { value: "SUBSCRIPTION", label: "Subscriptions", icon: "repeat-outline" },
  { value: "BOOKING", label: "Bookings", icon: "calendar-outline" },
  { value: "ANIMAL", label: "Animals & livestock", icon: "paw-outline" },
];

export type { CatalogVendorMatch } from "../types";

export interface CatalogResult {
  products: Product[];
  /** Labelled mixed groups from the SAME /search response (never a second call). */
  services: DiscoveryItem[];
  providers: DiscoveryItem[];
  servicesTotal: number;
  providersTotal: number;
  relatedBookings: RelatedBooking[];
  correctedQuery: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  vendors: CatalogVendorMatch[];
  searchTrackingToken: string | null;
}

/** Categories (active, with children) — the same tree the web catalogue uses. */
export async function listCategories(): Promise<ProductCategory[]> {
  try {
    const data = await getData<ProductCategory[] | { items?: ProductCategory[] }>(
      "/products/categories",
    );
    if (Array.isArray(data)) return data;
    return data?.items ?? [];
  } catch {
    return [];
  }
}

/** Server-filtered catalogue search (`GET /search`). */
export async function searchCatalog(
  query: CatalogQuery,
): Promise<CatalogResult> {
  const params: Record<string, string | number> = {
    page: query.page ?? 1,
    limit: query.limit ?? 20,
  };
  if (query.q?.trim()) params.q = query.q.trim();
  if (query.categoryId) params.categoryId = query.categoryId;
  if (query.vendorId) params.vendorId = query.vendorId;
  if (query.minPrice != null) params.minPrice = query.minPrice;
  if (query.maxPrice != null) params.maxPrice = query.maxPrice;
  if (query.sort) params.sort = query.sort;
  if (query.productType) params.productType = query.productType;
  if (query.country) params.country = query.country;
  if (query.state) params.state = query.state;
  if (query.city) params.city = query.city;

  const res = await api.get("/search", { params });
  const payload = res.data?.data;
  const products = Array.isArray(payload)
    ? (payload as Product[])
    : ((payload?.items ?? []) as Product[]);
  const pagination = res.data?.meta?.pagination ?? {
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    total: products.length,
    totalPages: 1,
  };
  const vendors = Array.isArray(res.data?.meta?.vendors)
    ? (res.data.meta.vendors as CatalogVendorMatch[]).map((v) => ({
        ...v,
        label: v.label ?? v.name ?? "WMPC vendor",
      }))
    : [];
  const groups = res.data?.meta?.groups as DiscoveryGroups | undefined;
  const rows = (value: unknown): DiscoveryItem[] =>
    Array.isArray((value as { items?: unknown })?.items)
      ? ((value as { items: DiscoveryItem[] }).items)
      : [];
  return {
    products,
    services: rows(groups?.services),
    providers: rows(groups?.providers),
    servicesTotal: Number(groups?.services?.total ?? 0),
    providersTotal: Number(groups?.providers?.total ?? 0),
    relatedBookings: Array.isArray(res.data?.meta?.relatedBookings)
      ? (res.data.meta.relatedBookings as RelatedBooking[])
      : [],
    correctedQuery:
      typeof res.data?.meta?.correctedQuery === "string"
        ? res.data.meta.correctedQuery
        : null,
    pagination,
    vendors,
    searchTrackingToken: res.data?.meta?.searchTrackingToken ?? null,
  };
}

export interface UnifiedCatalogResult {
  products: Product[];
  services: Product[];
  vendors: CatalogVendorMatch[];
  meta: {
    products: { page: number; limit: number; total: number; totalPages: number };
    services: { page: number; limit: number; total: number; totalPages: number };
    total: number;
  };
}

/** Mixed product/service/vendor search using the same backend catalog API as web. */
export async function searchUnifiedCatalog(query: CatalogQuery & { entityType?: 'all' | 'product' | 'service' | 'vendor'; minRating?: number; vendorType?: string; availableOnly?: boolean }): Promise<UnifiedCatalogResult> {
  const response = await api.get('/search/unified', { params: query });
  return response.data?.data as UnifiedCatalogResult;
}

/** Vendor-owned product list (`GET /products?vendorId=…`). */
export async function listVendorProducts(
  vendorId: number,
  page = 1,
  limit = 24,
): Promise<Paginated<Product>> {
  const res = await api.get("/products", { params: { vendorId, page, limit } });
  const items = Array.isArray(res.data?.data)
    ? (res.data.data as Product[])
    : [];
  const meta = res.data?.meta?.pagination;
  return {
    items,
    pagination: meta ?? { page, limit, total: items.length, totalPages: 1 },
  };
}

export async function getProduct(id: number): Promise<Product> {
  return getData<Product>(`/products/${id}`);
}

/** Account history is server-backed; guest history stays on the consented device. */
export async function recordProductView(productId: number): Promise<void> {
  try {
    if (await getAccessToken()) {
      await postData(`/storefront/products/${productId}/view`, {});
    } else {
      await rememberProductView(productId);
    }
  } catch {
    /* analytics is best-effort; never blocks a product page */
  }
}

export interface BrowsingHistoryRecommendationResult {
  items: Product[];
  source: "browsing_history" | "preferences" | "popular" | string;
  personalized: boolean;
}

/** The same homepage recommendation contract used by the web client. */
export async function getBrowsingHistoryRecommendations(input: {
  viewedProductIds?: number[];
  consent?: boolean;
  limit?: number;
  excludeProductId?: number;
}): Promise<BrowsingHistoryRecommendationResult> {
  const response = await api.post("/storefront/recommendations/browsing-history", input);
  const items = Array.isArray(response.data?.data) ? (response.data.data as Product[]) : [];
  const meta = response.data?.meta ?? {};
  return {
    items,
    source: String(meta.source ?? "popular"),
    personalized: meta.personalized === true,
  };
}

export async function clearAccountBrowsingHistory(): Promise<void> {
  await api.delete("/storefront/browsing-history");
}

export async function getServerRecentlyViewed(limit = 12): Promise<Product[]> {
  try {
    const data = await getData<Product[] | { items?: Product[] }>(
      "/storefront/recently-viewed",
      {
        params: { limit },
      },
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function getPersonalizedRecommendations(
  limit = 12,
): Promise<Product[]> {
  try {
    const data = await getData<Product[] | { items?: Product[] }>(
      "/storefront/recommendations/personalized",
      {
        params: { limit },
      },
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function getRelatedProducts(
  productId: number,
  limit = 8,
): Promise<Product[]> {
  try {
    const data = await getData<Product[] | { items?: Product[] }>(
      `/storefront/products/${productId}/recommendations`,
      { params: { limit } },
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function autocomplete(
  q: string,
  config?: { signal?: AbortSignal },
): Promise<{ vendors: CatalogVendorMatch[]; suggestions: string[] }> {
  const data = await getData<{
    vendors?: CatalogVendorMatch[];
    suggestions?: { label?: string }[];
    tags?: { label?: string }[];
  }>("/search/autocomplete", { params: { q }, signal: config?.signal });
  const suggestions = [...(data?.suggestions ?? []), ...(data?.tags ?? [])]
    .map((item) => item?.label)
    .filter((label): label is string => Boolean(label));
  return {
    vendors: (data?.vendors ?? []).map((v) => ({
      ...v,
      label: v.label ?? v.name ?? "Vendor",
    })),
    suggestions: suggestions.slice(0, 8),
  };
}

export async function trendingSearches(): Promise<string[]> {
  try {
    const data = await getData<
      | { term?: string; query?: string; count?: number }[]
      | { items?: { term?: string }[] }
    >("/search/trending");
    const list = Array.isArray(data) ? data : (data?.items ?? []);
    return list
      .map(
        (item) =>
          ("term" in item ? item.term : undefined) ??
          ("query" in item ? item.query : undefined),
      )
      .filter((term): term is string => Boolean(term))
      .slice(0, 10);
  } catch {
    return [];
  }
}

export async function searchHistory(): Promise<string[]> {
  try {
    const data = await getData<
      { query?: string; term?: string }[] | { items?: { query?: string }[] }
    >("/search/history");
    const list = Array.isArray(data) ? data : (data?.items ?? []);
    return list
      .map(
        (item) =>
          ("query" in item ? item.query : undefined) ??
          ("term" in item ? item.term : undefined),
      )
      .filter((term): term is string => Boolean(term))
      .slice(0, 10);
  } catch {
    return [];
  }
}

export async function clearSearchHistory(): Promise<void> {
  await api.delete("/search/history");
}

/** Image search — uploads a photo and returns visually similar products. */
export async function searchByImage(
  uri: string,
  fileName = "search.jpg",
  mimeType = "image/jpeg",
): Promise<Product[]> {
  const form = new FormData();
  form.append("image", {
    uri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);
  const res = await api.post("/search/image", form);
  const payload = res.data?.data;
  const matches = Array.isArray(payload)
    ? payload
    : (payload?.matches ?? payload?.results ?? []);
  return (matches as { product?: Product }[])
    .map((match) => match?.product)
    .filter((product): product is Product => Boolean(product));
}

/** Voice search — sends recorded audio; the backend transcribes + searches. */
export async function searchByVoice(
  audioBase64: string,
  language = "en",
): Promise<{ text: string; products: Product[] }> {
  const data = await postData<{
    transcript?: { text?: string };
    results?: UnifiedCatalogResult | Product[];
    items?: Product[];
  }>("/search/voice", {
    audioBase64,
    language,
  });
  // The unified search API returns `results` as the grouped payload
  // ({ products, services, vendors, meta }) and `items` as the flat list kept
  // for older builds. Accept both so a transcript always produces real results
  // — and an empty list when the backend genuinely found nothing.
  const results = data?.results;
  const products = Array.isArray(results)
    ? results
    : [...(results?.products ?? []), ...(results?.services ?? [])];
  return {
    text: data?.transcript?.text ?? "",
    products: products.length ? products : (data?.items ?? []),
  };
}

/* ---------------- Unified search, mode 4: barcode / QR ---------------- */

/** One listing as the barcode lookup returns it (narrower than `Product`). */
export interface BarcodeProductMatch {
  id: number;
  name: string;
  slug?: string | null;
  price: number | string;
  currency: string;
  product_type?: string;
  stock?: number;
  status?: string;
  image?: string | null;
  average_rating?: number | string;
  rating_count?: number;
  vendor?: { id: number; name: string; is_verified?: boolean } | null;
  category?: { id: number; name: string } | null;
  /** Relative storefront link: `/products/:id`, or `/services/:id` for services. */
  url: string;
}

/** Server-side QR classification. `action` decides what the app may do. */
export interface BarcodeQrInfo {
  kind: string;
  action: "SEARCH_CATALOG" | "COPY" | "OPEN_INTERNAL" | "NONE";
  warning?: string;
  path?: string;
  label?: string;
  text?: string;
}

export interface BarcodeLookupResult {
  code: string;
  scannedValue: string;
  format: string;
  matchedBy: "barcode" | "sku" | "serial" | "qr-listing" | "qr-text" | null;
  found: boolean;
  product: BarcodeProductMatch | null;
  additionalMatches: BarcodeProductMatch[];
  alternatives: BarcodeProductMatch[];
  qr: BarcodeQrInfo | null;
  message: string;
}

export interface DecodedBarcode {
  text: string;
  format: string;
  symbology?: string;
  valid?: boolean;
}

export interface BarcodeDecodeResult {
  codes: DecodedBarcode[];
  decoded: boolean;
  message?: string;
  engine: string;
  lookup: BarcodeLookupResult | null;
}

/** Resolve a scanned or typed identifier to a real listing. */
export async function searchByBarcode(
  code: string,
  options: { format?: string; alternativeQuery?: string } = {},
): Promise<BarcodeLookupResult> {
  const data = await postData<BarcodeLookupResult>("/search/barcode", {
    code,
    ...(options.format ? { format: options.format } : {}),
    ...(options.alternativeQuery ? { alternativeQuery: options.alternativeQuery } : {}),
  });
  if (!data) throw new Error("The barcode lookup returned no result");
  return data;
}

/**
 * Server-side decode of a photo containing a symbol — the fallback for devices
 * where the on-device scanner is unavailable, and the path for gallery images.
 */
export async function decodeBarcodeImage(
  uri: string,
  fileName = "barcode.jpg",
  mimeType = "image/jpeg",
): Promise<BarcodeDecodeResult> {
  const form = new FormData();
  form.append("image", { uri, name: fileName, type: mimeType } as unknown as Blob);
  const res = await api.post("/search/barcode/decode", form);
  const data = res.data?.data as BarcodeDecodeResult | undefined;
  if (!data) throw new Error("WMPC could not read that photo");
  return data;
}

/**
 * Which search modes this deployment can actually serve. The app renders a
 * mode's real state from this instead of showing a control that cannot work.
 */
export interface SearchModeCapability {
  id: "text" | "voice" | "image" | "barcode" | "ai";
  label: string;
  engine: string;
  available: boolean;
  status: string;
  reason?: string;
  configuration?: string;
  privacy: string;
  languages?: string[];
  formats?: string[];
  maxUploadBytes?: number;
  accepts?: string[];
}

export interface SearchCapabilities {
  modes: SearchModeCapability[];
  relevance: { provider: string; ok: boolean; detail?: string };
  index: {
    visual: { indexedProducts: number; activeProducts: number; coverage: number };
    indexingDelaySeconds: number;
  };
  ai: { runtimeAvailable: boolean; provider: string; model: string; grounded: boolean };
  retention: {
    uploadedImages: string;
    voiceAudio: string;
    searchQueries: string;
    assistantHistoryDays: number;
  };
}

export async function getSearchCapabilities(): Promise<SearchCapabilities | null> {
  try {
    return await getData<SearchCapabilities>("/search/capabilities");
  } catch {
    // Offline or older backend: the caller falls back to its own defaults and
    // never claims a mode works because the probe failed.
    return null;
  }
}

export async function recordSearchClick(
  query: string,
  productId: number,
): Promise<void> {
  try {
    await postData("/search/click", { q: query, productId });
  } catch {
    /* best-effort */
  }
}

/* ---------------- Storefront home ---------------- */

export interface HomepageConfigSection {
  key: string;
  enabled?: boolean;
  order?: number;
}

export interface Homepage {
  id: number;
  name: string;
  template: string;
  config?: {
    hero?: {
      eyebrow?: string;
      heading?: string;
      description?: string;
      ctaText?: string;
      ctaUrl?: string;
      image?: string;
      slides?: {
        eyebrow?: string;
        heading?: string;
        description?: string;
        ctaText?: string;
        ctaUrl?: string;
        image?: string;
        active?: boolean;
        startAt?: string;
        endAt?: string;
      }[];
    };
    sections?: HomepageConfigSection[];
  } | null;
  is_active?: boolean;
  is_default?: boolean;
}

export async function getActiveHomepage(): Promise<Homepage | null> {
  try {
    const data = await getData<Homepage | null>("/storefront/homepage");
    return data && data.template ? data : null;
  } catch {
    return null;
  }
}

export async function getStorefrontFeed(
  limit = 20,
  categoryId?: number,
): Promise<Product[]> {
  try {
    const res = await api.get("/storefront/feed", {
      params: { limit, ...(categoryId ? { categoryId } : {}) },
    });
    const data = res.data?.data;
    return Array.isArray(data)
      ? (data as Product[])
      : ((data?.items ?? []) as Product[]);
  } catch {
    return [];
  }
}

/** Every live banner for the homepage, in server priority order. */
export async function listAnnouncementBar(): Promise<HomeAnnouncement[]> {
  try {
    const data = await getData<HomeAnnouncement | HomeAnnouncement[]>(
      "/announcements/bar",
      { params: { location: "HOMEPAGE" } },
    );
    if (Array.isArray(data)) return data;
    return data ? [data] : [];
  } catch {
    return [];
  }
}

export async function getAnnouncementBar(): Promise<HomeAnnouncement | null> {
  try {
    const data = await getData<HomeAnnouncement | HomeAnnouncement[]>(
      "/announcements/bar",
    );
    if (Array.isArray(data)) return data[0] ?? null;
    return data ?? null;
  } catch {
    return null;
  }
}

export async function listAnnouncements(
  limit = 5,
): Promise<HomeAnnouncement[]> {
  try {
    const res = await api.get("/announcements", {
      params: { location: "HOMEPAGE", limit },
    });
    const data = res.data?.data;
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

export async function listLiveStreams(limit = 10): Promise<HomeLiveStream[]> {
  try {
    const data = await getData<HomeLiveStream[] | { items?: HomeLiveStream[] }>(
      "/livestreams",
      {
        params: { limit },
      },
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Vendor storefront ---------------- */

export interface VendorPublicProfile {
  id?: number;
  name?: string;
  business_name?: string;
  description?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  is_verified?: boolean;
  isFoodVendor?: boolean;
  vendorType?: string;
  whatAreYouSelling?: string;
  rating?: number | null;
  product_count?: number | null;
}

/**
 * Public vendor profile. Food vendors expose a richer profile; every other
 * vendor is described from the products they publish, so the store screen
 * never invents a business name.
 */
export async function getVendorPublicProfile(
  vendorId: number,
): Promise<VendorPublicProfile | null> {
  try {
    const profile = await getData<VendorPublicProfile>(
      `/food/vendors/${vendorId}/profile`,
    );
    if (profile) return { ...profile, isFoodVendor: true };
  } catch {
    /* not a food vendor — fall through to the catalogue */
  }
  try {
    const result = await listVendorProducts(vendorId, 1, 1);
    const first = result.items[0];
    const vendor = first?.vendor;
    if (!vendor && !result.items.length) return null;
    return {
      id: vendorId,
      business_name: vendor?.vendor_profile?.business_name ?? undefined,
      name:
        [vendor?.first_name, vendor?.last_name].filter(Boolean).join(" ") ||
        undefined,
      logo_url: vendor?.vendor_profile?.logo_url ?? undefined,
      is_verified: Boolean(vendor?.vendor_profile?.is_verified),
      isFoodVendor: false,
    };
  } catch {
    return null;
  }
}

/** Directory feed for /store — the same published products web lists. */
export async function getVendorDirectory(): Promise<
  { id: number; name: string; productCount: number }[]
> {
  const products = await getStorefrontFeed(48);
  const map = new Map<
    number,
    { id: number; name: string; productCount: number }
  >();
  for (const product of products) {
    if (!product.vendor_id) continue;
    const name = product.vendor?.vendor_profile?.business_name ?? "WMPC vendor";
    const entry = map.get(product.vendor_id) ?? {
      id: product.vendor_id,
      name,
      productCount: 0,
    };
    entry.productCount += 1;
    map.set(product.vendor_id, entry);
  }
  return Array.from(map.values());
}
