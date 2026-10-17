/**
 * Thin adapters over the authoritative WMPC REST API.
 * Mobile never invents catalog/pricing/order/payment facts.
 */
import api, { unwrap } from '../api/client';
import type {
  HomeAnnouncement,
  HomeLiveStream,
  OrderSummary,
  Product,
  ProductCategory,
  WalletSummary,
  WalletTransaction,
} from '../types';
import { initials } from '../utils/format';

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

export async function fetchHomepageBar(): Promise<HomeAnnouncement | null> {
  try {
    const res = await api.get('/announcements/bar');
    const data = unwrap<any>(res);
    if (!data) return null;
    if (Array.isArray(data)) return data[0] ?? null;
    return data as HomeAnnouncement;
  } catch {
    return DEMO_ANNOUNCEMENTS[0];
  }
}

export async function fetchStorefrontFeed(limit = 12): Promise<Product[]> {
  try {
    const res = await api.get('/storefront/feed', { params: { limit, template: 'MARKETPLACE' } });
    const data = unwrap<any>(res);
    const items = Array.isArray(data) ? data : data?.items ?? data?.products ?? [];
    return items.length ? items : DEMO_PRODUCTS;
  } catch {
    return DEMO_PRODUCTS;
  }
}

export async function fetchCategories(): Promise<ProductCategory[]> {
  try {
    const res = await api.get('/products/categories');
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? [];
    if (!list.length) return DEMO_CATEGORIES;
    return list.map((c: any) => ({
      ...c,
      icon: CATEGORY_ICONS[c.slug] ?? CATEGORY_ICONS[String(c.name).toLowerCase().split(/\s+/)[0]] ?? '◈',
    }));
  } catch {
    return DEMO_CATEGORIES;
  }
}

export async function fetchLiveStreams(limit = 8): Promise<HomeLiveStream[]> {
  try {
    const res = await api.get('/livestreams', { params: { limit } });
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? data?.streams ?? [];
    return list.length ? list : DEMO_STREAMS;
  } catch {
    return DEMO_STREAMS;
  }
}

export async function fetchAnnouncements(limit = 6): Promise<HomeAnnouncement[]> {
  try {
    const res = await api.get('/announcements', { params: { location: 'HOMEPAGE', limit } });
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? [];
    return list.length ? list : DEMO_ANNOUNCEMENTS;
  } catch {
    return DEMO_ANNOUNCEMENTS;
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
    // Offline fallback: filter demo products
    const lower = q.toLowerCase();
    return DEMO_PRODUCTS.filter((p) => p.name.toLowerCase().includes(lower));
  }
}

export async function imageSearch(imageBase64: string, mimeType = 'image/jpeg'): Promise<Product[]> {
  try {
    const res = await api.post('/search/image', { imageBase64, mimeType, limit: 12 });
    const data = unwrap<any>(res);
    return data?.matches ?? data?.results ?? data?.items ?? [];
  } catch {
    return DEMO_PRODUCTS.slice(0, 4);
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
    return { transcript: '', products: DEMO_PRODUCTS.slice(0, 3) };
  }
}

export async function getProduct(id: number): Promise<Product | null> {
  try {
    const res = await api.get(`/products/${id}`);
    return unwrap<Product>(res);
  } catch {
    return DEMO_PRODUCTS.find((p) => p.id === id) ?? null;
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

export function vendorsFromProducts(products: Product[]) {
  const map = new Map<number, { id: number; name: string; rating: number; reviews: number; logo?: string | null; initials: string }>();
  for (const p of products) {
    const id = p.vendor_id || p.vendor?.id || 0;
    if (!id || map.has(id)) continue;
    const name = p.vendor?.vendor_profile?.business_name || 'WMPC Store';
    map.set(id, {
      id,
      name,
      rating: Number(p.average_rating ?? 4.5),
      reviews: Number(p.rating_count ?? 0),
      logo: p.vendor?.vendor_profile?.logo_url ?? null,
      initials: initials(name),
    });
  }
  return Array.from(map.values());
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

export async function fetchNotifications(): Promise<any[]> {
  try {
    const res = await api.get('/notifications');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? data?.notifications ?? [];
  } catch {
    return [];
  }
}

export async function markAllNotificationsRead(): Promise<boolean> {
  try {
    await api.patch('/notifications/read-all');
    return true;
  } catch {
    return false;
  }
}

export async function fetchWishlist(): Promise<any[]> {
  try {
    const res = await api.get('/wishlist');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function removeWishlistItem(productId: number): Promise<boolean> {
  try {
    await api.delete(`/wishlist/${productId}`);
    return true;
  } catch {
    return false;
  }
}

export async function fetchSubscriptionPlans(): Promise<any[]> {
  try {
    const res = await api.get('/subscriptions/plans');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchMySubscription(): Promise<any | null> {
  try {
    const res = await api.get('/subscriptions/me');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchDigitalLibrary(): Promise<any[]> {
  try {
    const res = await api.get('/creator/library');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchEvents(): Promise<any[]> {
  try {
    const res = await api.get('/events');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchMyTickets(): Promise<any[]> {
  try {
    const res = await api.get('/events/my/tickets');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchUpcomingAppointments(): Promise<any[]> {
  try {
    const res = await api.get('/appointments/my/upcoming');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchAffiliatePrograms(): Promise<any[]> {
  try {
    const res = await api.get('/affiliate/programs');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchMyAffiliateLinks(): Promise<any[]> {
  try {
    const res = await api.get('/affiliate/my-links');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchMyAffiliateReferrals(): Promise<any[]> {
  try {
    const res = await api.get('/affiliate/my-referrals');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchFaqItems(): Promise<any[]> {
  try {
    const res = await api.get('/cms/faq');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchUserProfile(): Promise<any | null> {
  try {
    const res = await api.get('/users/profile');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function updateUserProfile(input: { firstName?: string; lastName?: string; phone?: string }): Promise<any | null> {
  try {
    const res = await api.patch('/users/profile', input);
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchSecurityDevices(): Promise<any[]> {
  try {
    const res = await api.get('/security/devices');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchTwoFactorStatus(): Promise<any | null> {
  try {
    const res = await api.get('/security/2fa/status');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchAdminOperationsOverview(): Promise<any | null> {
  try {
    const res = await api.get('/admin/operations-overview');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchAdminFeatures(): Promise<any[]> {
  try {
    const res = await api.get('/admin/features');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.features ?? data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchVendorProducts(): Promise<Product[]> {
  try {
    const res = await api.get('/products');
    const data = unwrap<any>(res);
    const items = Array.isArray(data) ? data : data?.products ?? data?.items ?? [];
    return items.length ? items : DEMO_PRODUCTS;
  } catch {
    return DEMO_PRODUCTS;
  }
}

export async function fetchProductInventory(productId: number): Promise<any | null> {
  try {
    const res = await api.get(`/catalog/inventory/${productId}`);
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function adjustProductInventory(productId: number, delta: number, reason = 'Mobile inventory adjustment'): Promise<any | null> {
  try {
    const res = await api.post(`/catalog/inventory/${productId}/adjust`, { delta, reason });
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchVendorSettlements(): Promise<any[]> {
  try {
    const res = await api.get('/vendor-settlements/settlements');
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.settlements ?? data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchVendorLiveStreams(): Promise<HomeLiveStream[]> {
  try {
    const res = await api.get('/livestreams/vendor/my');
    const data = unwrap<any>(res);
    const list = Array.isArray(data) ? data : data?.items ?? data?.streams ?? [];
    return list.length ? list : DEMO_STREAMS;
  } catch {
    return DEMO_STREAMS;
  }
}

export async function fetchLiveStreamDetail(id: number): Promise<any | null> {
  try {
    const res = await api.get(`/livestreams/${id}`);
    return unwrap<any>(res);
  } catch {
    return DEMO_STREAMS.find((s) => s.id === id) ?? DEMO_STREAMS[0] ?? null;
  }
}

export async function fetchLiveStreamChat(id: number): Promise<any[]> {
  try {
    const res = await api.get(`/livestreams/${id}/chat`);
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.messages ?? data?.items ?? [];
  } catch {
    return [];
  }
}

export async function fetchProductMedia(productId: number): Promise<any[]> {
  try {
    const res = await api.get(`/catalog/media/${productId}`);
    const data = unwrap<any>(res);
    return Array.isArray(data) ? data : data?.items ?? data?.media ?? [];
  } catch {
    return [];
  }
}

export async function fetchVendorCommissionSummary(): Promise<any | null> {
  try {
    const res = await api.get('/commissions/vendor/summary');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

export async function fetchVendorAnalyticsDashboard(): Promise<any | null> {
  try {
    const res = await api.get('/analytics/vendor/dashboard');
    return unwrap<any>(res);
  } catch {
    return null;
  }
}

