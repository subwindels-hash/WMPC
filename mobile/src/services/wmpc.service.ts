/**
 * Thin adapters over the authoritative WMPC REST API.
 * Mobile never invents catalog/pricing/order/payment facts.
 */
import api, { unwrap } from '../api/client';
import type {
  HomeAnnouncement,
  HomeLiveStream,
  HomeVendor,
  OrderSummary,
  Product,
  ProductCategory,
  WalletSummary,
  WalletTransaction,
} from '../types';
import { initials } from '../utils/format';
import { DEMO_MODE } from '../constants/config';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱',
  fashion: '👕',
  'home-kitchen': '🏠',
  beauty: '💄',
  sports: '⚽',
  books: '📚',
  automotive: '🚙',
  'baby-kids': '🧸',
  phones: '📱',
  computers: '💻',
  food: '🍲',
  digital: '🎧',
};

export const DEMO_CATEGORIES: ProductCategory[] = [
  ['Electronics', 'electronics', '📱'],
  ['Fashion', 'fashion', '👕'],
  ['Home & Kitchen', 'home-kitchen', '🏠'],
  ['Beauty', 'beauty', '💄'],
  ['Sports', 'sports', '⚽'],
  ['Books', 'books', '📚'],
  ['Automotive', 'automotive', '🚙'],
  ['Baby & Kids', 'baby-kids', '🧸'],
].map(([name, slug, icon], i) => ({ id: -(i + 1), name: String(name), slug: String(slug), icon: String(icon) }));

/**
 * Showcase catalogue. Invented products, prices, stock, ratings and
 * vendors — only ever surfaced when DEMO_MODE is explicitly enabled.
 * `demoOnly()` is the single gate; never return these directly.
 */
export const DEMO_PRODUCTS: Product[] = [
  ['Samsung Galaxy S24 Ultra', 1250000, 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=700', 4.8, 245],
  ['Sony WH-1000XM5', 450000, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700', 4.7, 189],
  ['MacBook Air M2', 1650000, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=700', 4.9, 312],
  ['JBL Charge 5 Speaker', 180000, 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=700', 4.6, 98],
  ["Men's Smart Watch", 95000, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700', 4.5, 76],
  ['Premium Leather Bag', 120000, 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700', 4.4, 54],
].map(([name, price, image, rating, count], index) => ({
  id: -(index + 1),
  vendor_id: 100 + index,
  name: String(name),
  slug: String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(price),
  currency: 'NGN',
  status: 'ACTIVE',
  stock: 20,
  images: { images: [String(image)] },
  average_rating: String(rating),
  rating_count: Number(count),
  product_type: 'PHYSICAL',
  vendor: {
    id: 100 + index,
    vendor_profile: {
      business_name: ['Gadget World', 'StyleHub Lagos', 'Gadget World', 'Sound City', 'FitNation', 'StyleHub Lagos'][index],
    },
  },
}));

export const DEMO_STREAMS: HomeLiveStream[] = [
  {
    id: -1,
    title: 'New Arrivals in Fashion',
    status: 'LIVE',
    viewer_count: 1200,
    thumbnail_url: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=700',
    vendor: { vendor_profile: { business_name: 'StyleHub Lagos' } },
  },
  {
    id: -2,
    title: 'Tech Reviews & Unboxing',
    status: 'LIVE',
    viewer_count: 850,
    thumbnail_url: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=700',
    vendor: { vendor_profile: { business_name: 'Gadget World' } },
  },
];

export const DEMO_ANNOUNCEMENTS: HomeAnnouncement[] = [
  {
    id: -1,
    icon: '🎉',
    title: 'Mega August Sale!',
    message: 'Up to 70% off on selected items. Limited time offer!',
    internal_url: '/products?deals=1',
  },
  {
    id: -2,
    icon: '🚚',
    title: 'Free Delivery Week',
    message: 'Free delivery on orders over ₦20,000.',
    internal_url: '/products',
  },
  {
    id: -3,
    icon: '🎁',
    title: 'Refer & Earn',
    message: 'Refer a friend and earn up to ₦5,000.',
    internal_url: '/affiliate',
  },
];

/**
 * Returns fabricated showcase data only in an explicit demo build,
 * otherwise the honest empty result. Pure given DEMO_MODE (unit-tested).
 */
export function demoOnly<T>(demoValue: T, realValue: T): T {
  return DEMO_MODE ? demoValue : realValue;
}

export async function fetchHomepageBar(): Promise<HomeAnnouncement | null> {
  try {
    const res = await api.get('/announcements/bar');
    const data = unwrap<any>(res);
    if (!data) return null;
    if (Array.isArray(data)) return data[0] ?? null;
    return data as HomeAnnouncement;
  } catch {
    return demoOnly(DEMO_ANNOUNCEMENTS[0], null);
  }
}

export async function fetchStorefrontFeed(limit = 12): Promise<Product[]> {
  try {
    const res = await api.get('/storefront/feed', { params: { limit, template: 'MARKETPLACE' } });
    const data = unwrap<any>(res);
    const items = Array.isArray(data) ? data : data?.items ?? data?.products ?? [];
    // An empty catalogue is a real answer — do not paper over it.
    return items.length ? items : demoOnly(DEMO_PRODUCTS, []);
  } catch {
    return demoOnly(DEMO_PRODUCTS, []);
  }
}

export async function fetchCategories(): Promise<ProductCategory[]> {
  try {
    const res = await api.get('/products/categories');
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? [];
    if (!list.length) return demoOnly(DEMO_CATEGORIES, []);
    return list.map((c: any) => ({
      ...c,
      icon: CATEGORY_ICONS[c.slug] ?? CATEGORY_ICONS[String(c.name).toLowerCase().split(/\s+/)[0]] ?? '◈',
    }));
  } catch {
    return demoOnly(DEMO_CATEGORIES, []);
  }
}

export async function fetchLiveStreams(limit = 8): Promise<HomeLiveStream[]> {
  try {
    const res = await api.get('/livestreams', { params: { limit } });
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? data?.streams ?? [];
    return list.length ? list : demoOnly(DEMO_STREAMS, []);
  } catch {
    return demoOnly(DEMO_STREAMS, []);
  }
}

export async function fetchAnnouncements(limit = 6): Promise<HomeAnnouncement[]> {
  try {
    const res = await api.get('/announcements', { params: { location: 'HOMEPAGE', limit } });
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? [];
    return list.length ? list : demoOnly(DEMO_ANNOUNCEMENTS, []);
  } catch {
    return demoOnly(DEMO_ANNOUNCEMENTS, []);
  }
}

export async function fetchWallet(): Promise<WalletSummary | null> {
  try {
    const res = await api.get('/wallet');
    return unwrap<WalletSummary>(res);
  } catch {
    return null;
  }
}

export async function fetchWalletTransactions(limit = 30): Promise<WalletTransaction[]> {
  try {
    const res = await api.get('/wallet/transactions', { params: { limit } });
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function searchProducts(q: string, opts: { limit?: number; maxPrice?: number } = {}): Promise<Product[]> {
  try {
    const res = await api.get('/search', { params: { q, limit: opts.limit ?? 20, maxPrice: opts.maxPrice } });
    const data = unwrap<any>(res);
    return data?.items ?? data?.products ?? (Array.isArray(data) ? data : []);
  } catch {
    const lower = q.toLowerCase();
    return demoOnly(
      DEMO_PRODUCTS.filter((p) => p.name.toLowerCase().includes(lower)),
      []
    );
  }
}

export async function imageSearch(imageBase64: string, mimeType = 'image/jpeg'): Promise<Product[]> {
  try {
    const res = await api.post('/search/image', { imageBase64, mimeType, limit: 12 });
    const data = unwrap<any>(res);
    return data?.matches ?? data?.results ?? data?.items ?? [];
  } catch {
    return demoOnly(DEMO_PRODUCTS.slice(0, 4), []);
  }
}

export async function voiceSearch(audioBase64: string, language = 'en'): Promise<{ transcript: string; products: Product[] }> {
  try {
    const res = await api.post('/search/voice', { audioBase64, language });
    const data = unwrap<any>(res);
    const transcript = data?.transcript ?? data?.text ?? '';
    const products = data?.items ?? data?.products ?? [];
    if (products.length) return { transcript, products };
    const found = await searchProducts(transcript || 'products');
    return { transcript, products: found };
  } catch {
    return { transcript: '', products: demoOnly(DEMO_PRODUCTS.slice(0, 3), []) };
  }
}

export async function getProduct(id: number): Promise<Product | null> {
  try {
    const res = await api.get(`/products/${id}`);
    return unwrap<Product>(res);
  } catch {
    // Never hand back a fabricated product for a real id.
    return demoOnly(DEMO_PRODUCTS.find((p) => p.id === id) ?? null, null);
  }
}

export async function fetchOrders(params: { status?: string; page?: number; limit?: number } = {}): Promise<OrderSummary[]> {
  try {
    const res = await api.get('/orders', { params: { page: params.page ?? 1, limit: params.limit ?? 20, status: params.status } });
    const data = unwrap<any>(res);
    return data?.orders ?? data?.items ?? (Array.isArray(data) ? data : []);
  } catch {
    return [];
  }
}

export async function getOrder(id: number): Promise<any | null> {
  try {
    const res = await api.get(`/orders/${id}`);
    return unwrap(res);
  } catch {
    return null;
  }
}

export async function createCheckout(input: {
  items: { productId: number; quantity: number; unitPrice: number; productName: string; vendorId: number }[];
  shippingAddress?: any;
  paymentMethod?: string;
  notes?: string;
  currency?: string;
}): Promise<any> {
  // Multi-vendor: create one order per vendor via existing order API
  const groups = new Map<number, typeof input.items>();
  for (const it of input.items) {
    const list = groups.get(it.vendorId) ?? [];
    list.push(it);
    groups.set(it.vendorId, list);
  }
  const orders = [];
  for (const [vendorId, items] of groups) {
    const res = await api.post('/orders', {
      vendorId,
      items: items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
      paymentMethod: input.paymentMethod ?? 'CARD',
      shippingAddress: input.shippingAddress,
      notes: input.notes ? `[Mobile] ${input.notes}` : '[Mobile channel]',
      currency: input.currency ?? 'NGN',
      idempotencyKey: `mobile:checkout:${vendorId}:${Date.now()}`,
    });
    orders.push(unwrap(res));
  }
  return { orders };
}

export async function initiatePayment(orderId: number): Promise<{ link?: string; intent?: any }> {
  try {
    const res = await api.post(`/orders/${orderId}/payment-intent`);
    return unwrap(res);
  } catch {
    const base = process.env.EXPO_PUBLIC_WEB_BASE_URL || 'http://localhost:3000';
    return { link: `${base}/checkout?order=${orderId}` };
  }
}

/**
 * Vendor discovery (§8). Comes from GET /vendors — the same ranked,
 * location-scoped query the web uses — so the app does not re-derive
 * vendors from whatever products happen to be in the feed (§39, one
 * backend of record).
 *
 * The previous client-side derivation inferred a vendor's rating from a
 * single product and defaulted it to 4.5, i.e. it showed customers review
 * scores that did not exist. Ratings now come from the server and stay
 * null when a vendor has no reviews.
 */
export async function fetchVendors(
  params: { q?: string; sort?: string; limit?: number } = {}
): Promise<HomeVendor[]> {
  try {
    const data = await unwrap<any>(
      await api.get('/vendors', { params: { limit: params.limit ?? 12, ...params } })
    );
    const vendors = data?.vendors ?? [];
    return vendors.map((v: any) => ({
      id: v.vendorId,
      name: v.name,
      rating: v.rating ?? null,
      reviews: Number(v.reviewCount ?? 0),
      logo: v.logoUrl ?? null,
      initials: initials(v.name ?? 'WMPC Store'),
      isVerified: Boolean(v.isVerified),
    }));
  } catch {
    return [];
  }
}

export interface PaymentTransaction {
  id: number;
  order_id: number | null;
  gateway: string;
  gateway_reference: string | null;
  amount: string | number;
  currency: string;
  status: string;
  created_at: string;
}

/**
 * §31 payment history — money charged through a provider. Deliberately a
 * different list from the wallet ledger (§32): a wallet top-up appears in
 * both, but as two different events, and merging them would misstate what
 * the customer actually paid.
 */
export async function fetchPaymentTransactions(limit = 30): Promise<PaymentTransaction[]> {
  try {
    const data = await unwrap<any>(await api.get('/payments/transactions', { params: { limit } }));
    return Array.isArray(data) ? data : (data?.transactions ?? []);
  } catch {
    return [];
  }
}

export async function trackAnalytics(eventType: string, metadata: Record<string, unknown> = {}) {
  try {
    // `/analytics/events` does not exist — the tracking endpoint is
    // POST /analytics/track (optionalAuthenticate, so it works signed-out).
    // Every mobile analytics event was 404ing into the catch below, so the
    // app has been reporting nothing at all.
    //
    // The backend resolves the owning vendor from entityType+entityId, but
    // this always sent the literal 'mobile_app', which resolves to null. Call
    // sites pass the real entity in metadata (e.g. ProductScreen sends
    // entityType 'product' + entityId), so lift those to the top level when
    // present and let attribution work; channel stays in metadata.
    const { entityType, entityId, ...rest } = metadata as {
      entityType?: unknown;
      entityId?: unknown;
      [k: string]: unknown;
    };
    await api.post('/analytics/track', {
      eventType,
      ...(typeof entityType === 'string' ? { entityType } : {}),
      ...(typeof entityId === 'number' ? { entityId } : {}),
      metadata: { ...rest, channel: 'mobile' },
    });
  } catch {
    /* non-fatal */
  }
}

// ============================================================
// Customer Marketplace Experience §28 (wishlist), §35 (settings).
// Thin transport over the EXISTING WMPC endpoints — no business logic
// lives in the app (§40).
// ============================================================

export interface WishlistEntry {
  id: number;
  product_id: number;
  product?: {
    id: number;
    name: string;
    price: number | string;
    vendor_id?: number;
    vendor?: { business_name?: string } | null;
    images?: { url: string }[];
  } | null;
  created_at?: string;
}

export async function fetchWishlist(): Promise<WishlistEntry[]> {
  try {
    const res = await api.get('/wishlist');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function removeFromWishlist(productId: number): Promise<boolean> {
  try {
    await api.delete(`/wishlist/${productId}`);
    return true;
  } catch {
    return false;
  }
}

export interface CustomerPreferences {
  currency: string;
  language: string;
  wallet_auto_deduct: boolean;
  location_sharing: boolean;
  marketing_opt_in: boolean;
}

export interface PreferenceOptions {
  currencies: { code: string; symbol: string; label: string }[];
  languages: string[];
}

export async function fetchPreferences(): Promise<CustomerPreferences | null> {
  try {
    return unwrap<CustomerPreferences>(await api.get('/customer/preferences'));
  } catch {
    return null;
  }
}

export async function fetchPreferenceOptions(): Promise<PreferenceOptions> {
  try {
    return unwrap<PreferenceOptions>(await api.get('/customer/preferences/options'));
  } catch {
    return { currencies: [], languages: ['en'] };
  }
}

export async function updatePreferences(patch: Record<string, unknown>): Promise<CustomerPreferences | null> {
  try {
    return unwrap<CustomerPreferences>(await api.put('/customer/preferences', patch));
  } catch {
    return null;
  }
}

/**
 * §18/§19/§20 — ask the backend what the order will actually cost and which
 * instruments cover it. The app never computes the split itself.
 */
export async function quoteCheckout(input: {
  orderTotal: number;
  giftCardCode?: string;
  useWallet?: boolean;
}): Promise<any | null> {
  try {
    return unwrap<any>(await api.post('/checkout/quote', input));
  } catch {
    return null;
  }
}
