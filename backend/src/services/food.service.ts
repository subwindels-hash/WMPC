import { withTenantId, withTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { PrismaClient, Prisma, KitchenOrderStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 5 — Food vendor operational system (Steps 36–40)
// food_menus / menu_categories / dishes + kitchen workflow.
// A dish is a 1:1 food product (inherits pricing/media/search/escrow/wallet).
// Prep-time validation, delivery-radius config (read from vendor store
// settings), and a food-safety temperature placeholder are all here.
// ============================================================

// ---- Prep-time validation (pure, unit-tested) ----

export const PREP_TIME_MIN = 1;
export const PREP_TIME_MAX = 240; // 4 hours covers catering pre-orders

/** Validate a dish prep-time (minutes). Pure helper (unit-tested). */
export function validatePrepTime(minutes: unknown): number {
  const n = Number(minutes);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < PREP_TIME_MIN || n > PREP_TIME_MAX) {
    throw createError(
      400,
      'INVALID_PREP_TIME',
      `Prep time must be an integer between ${PREP_TIME_MIN} and ${PREP_TIME_MAX} minutes`
    );
  }
  return n;
}

export function validateSpicyLevel(level: unknown): number {
  const n = Number(level);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > 3) {
    throw createError(400, 'INVALID_SPICY_LEVEL', 'Spicy level must be 0–3');
  }
  return n;
}

// ---- Kitchen workflow state machine (pure, unit-tested) ----

export const KITCHEN_TRANSITIONS: Record<KitchenOrderStatus, KitchenOrderStatus[]> = {
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransition(from: KitchenOrderStatus, to: KitchenOrderStatus): boolean {
  return (KITCHEN_TRANSITIONS[from] ?? []).includes(to);
}

// ------------------------------------------------------------------
// Module 15 (2026-08-12) — Food/vendor-storefront read posture.
// The PUBLIC vendor menu page (`GET /food/vendors/:vendorId/menu`)
// shows a vendor's food_menus/menu_categories/dishes — tenant-owned
// rows served without any tenant header. Post-FORCE, an unscoped base
// read would return zero rows and every vendor menu page would empty.
// Public menu reads run under this explicit SUPER_ADMIN context
// (constructed directly — the ambient request context always wins
// inside getServiceContext). Vendor-authenticated reads (own menus,
// kitchen queue) stay tenant-ambient; vendor-guard identity lookups
// use authIdentityContext() (module 12).
// ------------------------------------------------------------------
export function foodPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'food.public',
    requestId: undefined,
  };
}

// ---- Vendor guard ----

async function assertFoodVendor(userId: number): Promise<{ id: number }> {
  // Module 15 — identity read is platform-level (module 12 doctrine).
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { id: userId },
      select: { id: true, role: { select: { name: true } }, vendor_profile: { select: { vendor_type: true } } },
    }),
  );
  if (!user || user.role.name !== 'VENDOR') {
    throw createError(403, 'NOT_VENDOR', 'Only vendors can manage food menus');
  }
  return { id: user.id };
}

// ---- Menus ----

export async function listMenus(vendorId: number) {
  // Module 15 — vendor's OWN menus (authenticated): tenant-ambient scope.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
    const prisma = dbtx;
    return prisma.foodMenu.findMany({
      where: { vendor_id: vendorId },
      include: { categories: { orderBy: { sort_order: 'asc' } } },
      orderBy: { created_at: 'asc' },
    });
  });
}

export async function createMenu(vendorId: number, input: { name: string; description?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertFoodVendor(vendorId);
  const slug = await uniqueMenuSlug(vendorId, input.name);
  return prisma.foodMenu.create({
    data: withTenantId({ vendor_id: vendorId, name: input.name, slug, description: input.description }),
  });
  });}

export async function createMenuCategory(vendorId: number, input: { menuId: number; name: string; sortOrder?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertFoodVendor(vendorId);
  const menu = await prisma.foodMenu.findUnique({ where: { id: input.menuId } });
  if (!menu || menu.vendor_id !== vendorId) {
    throw createError(404, 'MENU_NOT_FOUND', 'Menu not found for this vendor');
  }
  return prisma.menuCategory.create({
    data: withTenantId({ menu_id: input.menuId, name: input.name, sort_order: input.sortOrder ?? 0 }),
  });
  });}

// ---- Dishes (food products) ----

export interface DishInput {
  productId: number;
  menuCategoryId: number;
  prepTimeMinutes?: number;
  calories?: number;
  spicyLevel?: number;
  allergens?: string[];
  storageTempMinC?: number;
  storageTempMaxC?: number;
}

export async function createDish(vendorId: number, input: DishInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertFoodVendor(vendorId);

  // Ownership: the underlying product must belong to this vendor.
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only add dishes for your own products');
  }

  const category = await prisma.menuCategory.findUnique({
    where: { id: input.menuCategoryId },
    include: { menu: true },
  });
  if (!category || category.menu.vendor_id !== vendorId) {
    throw createError(404, 'CATEGORY_NOT_FOUND', 'Menu category not found for this vendor');
  }

  const prepTime = validatePrepTime(input.prepTimeMinutes ?? 15);
  const spicy = validateSpicyLevel(input.spicyLevel ?? 0);

  return prisma.dish.create({
    data: withTenantId({
      product_id: input.productId,
      menu_category_id: input.menuCategoryId,
      prep_time_minutes: prepTime,
      calories: input.calories,
      spicy_level: spicy,
      allergens: input.allergens ?? [],
      storage_temp_min_c: input.storageTempMinC as unknown as Prisma.Decimal | undefined,
      storage_temp_max_c: input.storageTempMaxC as unknown as Prisma.Decimal | undefined,
    }),
    include: { product: { select: { id: true, name: true, price: true, images: true } } },
  });
  });}

// ------------------------------------------------------------------
// Public food-vendor discovery (homepage "Food vendors near you" rail and
// the /food directory). Only vendors with an ACTIVE menu and at least one
// available dish are returned — an empty menu must never advertise a
// kitchen that cannot take an order.
// ------------------------------------------------------------------

export interface FoodVendorDishSource {
  vendor_id: number;
  product_id: number;
  product_name: string;
  price: number | string | Prisma.Decimal;
  images?: unknown;
  stock?: number;
  average_rating?: number | string | Prisma.Decimal;
  rating_count?: number;
  sales_count?: number;
  prep_time_minutes?: number;
  spicy_level?: number;
  category_name?: string | null;
}

export interface FoodVendorProfileSource {
  id: number;
  business_name: string;
  logo_url?: string | null;
  is_verified?: boolean;
  business_description?: string | null;
  what_are_you_selling?: string | null;
  vendor_type?: string;
  is_demo?: boolean;
}

export interface FoodVendorDish {
  productId: number;
  name: string;
  price: number;
  image: string | null;
  stock: number;
  prepTimeMinutes: number;
  spicyLevel: number;
}

export interface FoodVendorSummary {
  id: number;
  name: string;
  logo: string | null;
  isVerified: boolean;
  description: string | null;
  vendorType: string;
  cuisines: string[];
  rating: number;
  reviews: number;
  prepTimeMinutes: number;
  dishCount: number;
  isOpen: boolean;
  dishes: FoodVendorDish[];
  sample?: boolean;
}

/** First image from the Product.images JSON (`{ images: string[] }`, array or string). */
export function firstProductImage(images: unknown): string | null {
  if (!images) return null;
  if (typeof images === 'string') return images;
  if (Array.isArray(images)) return typeof images[0] === 'string' ? images[0] : null;
  if (typeof images === 'object') {
    const list = (images as { images?: unknown }).images;
    if (typeof list === 'string') return list;
    if (Array.isArray(list)) return typeof list[0] === 'string' ? list[0] : null;
  }
  return null;
}

/**
 * Group dish rows into one summary per vendor. Pure (unit-tested) so the
 * ranking rules are pinned without a database: vendors are ordered by
 * rating, then review volume, then name; every vendor keeps its 4
 * best-selling available dishes for quick add-to-cart.
 */
export function summariseFoodVendors(
  dishes: FoodVendorDishSource[],
  profiles: FoodVendorProfileSource[],
  limit = 8,
): FoodVendorSummary[] {
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const grouped = new Map<number, FoodVendorDishSource[]>();
  for (const dish of dishes) {
    if (!profileById.has(dish.vendor_id)) continue;
    const list = grouped.get(dish.vendor_id) ?? [];
    list.push(dish);
    grouped.set(dish.vendor_id, list);
  }

  const summaries: FoodVendorSummary[] = [];
  for (const [vendorId, rows] of grouped) {
    const profile = profileById.get(vendorId)!;
    const seen = new Set<number>();
    const ranked = [...rows]
      .sort((a, b) => Number(b.sales_count ?? 0) - Number(a.sales_count ?? 0) || a.product_id - b.product_id)
      .filter((row) => {
        if (seen.has(row.product_id)) return false;
        seen.add(row.product_id);
        return true;
      });

    let ratingWeight = 0;
    let reviewTotal = 0;
    let ratingSum = 0;
    for (const row of ranked) {
      const count = Number(row.rating_count ?? 0);
      if (count > 0) {
        ratingWeight += count;
        ratingSum += Number(row.average_rating ?? 0) * count;
        reviewTotal += count;
      }
    }

    const cuisines = [...new Set(ranked.map((row) => (row.category_name ?? '').trim()).filter(Boolean))].slice(0, 3);
    const prepTimes = ranked.map((row) => Number(row.prep_time_minutes ?? 15)).filter((value) => Number.isFinite(value) && value > 0);

    summaries.push({
      id: vendorId,
      name: profile.business_name,
      logo: profile.logo_url ?? null,
      isVerified: Boolean(profile.is_verified),
      description: profile.business_description ?? profile.what_are_you_selling ?? null,
      vendorType: profile.vendor_type ?? 'FOOD',
      cuisines: cuisines.length ? cuisines : ['Local dishes'],
      rating: ratingWeight > 0 ? Math.round((ratingSum / ratingWeight) * 10) / 10 : 0,
      reviews: reviewTotal,
      prepTimeMinutes: prepTimes.length ? Math.min(...prepTimes) : 15,
      dishCount: ranked.length,
      isOpen: true,
      sample: Boolean(profile.is_demo),
      dishes: ranked.slice(0, 4).map((row) => ({
        productId: row.product_id,
        name: row.product_name,
        price: Number(row.price),
        image: firstProductImage(row.images),
        stock: Number(row.stock ?? 0),
        prepTimeMinutes: Number(row.prep_time_minutes ?? 15),
        spicyLevel: Number(row.spicy_level ?? 0),
      })),
    });
  }

  return summaries
    .sort((a, b) => b.rating - a.rating || b.reviews - a.reviews || a.name.localeCompare(b.name))
    .slice(0, Math.max(1, limit));
}

/** Public: food vendors with an active menu, for the homepage + /food directory. */
export async function listFoodVendors(limit = 8) {
  // Public read: no tenant header on the storefront, so the platform context
  // is required for FORCE-RLS tables (same posture as getVendorMenu).
  return withTenantContext(foodPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const safeLimit = Math.max(1, Math.min(24, Number(limit) || 8));

    const dishes = await prisma.dish.findMany({
      where: {
        is_available: true,
        product: { status: 'ACTIVE' },
        menu_category: { menu: { is_active: true } },
      },
      select: {
        prep_time_minutes: true,
        spicy_level: true,
        product: {
          select: {
            id: true,
            vendor_id: true,
            name: true,
            price: true,
            images: true,
            stock: true,
            average_rating: true,
            rating_count: true,
            sales_count: true,
          },
        },
        menu_category: { select: { name: true } },
      },
      orderBy: [{ product: { sales_count: 'desc' } }, { id: 'asc' }],
      take: safeLimit * 40,
    });
    if (!dishes.length) return [];

    const vendorIds = [...new Set(dishes.map((dish) => dish.product.vendor_id))].slice(0, 48);
    const vendors = await prisma.user.findMany({
      where: { id: { in: vendorIds } },
      select: {
        id: true,
        vendor_profile: {
          select: {
            business_name: true,
            logo_url: true,
            is_verified: true,
            is_demo: true,
            business_description: true,
            what_are_you_selling: true,
            vendor_type: true,
          },
        },
      },
    });
    const profiles: FoodVendorProfileSource[] = vendors
      .filter((vendor) => vendor.vendor_profile !== null)
      .map((vendor) => ({ id: vendor.id, ...vendor.vendor_profile! }));

    const rows: FoodVendorDishSource[] = dishes.map((dish) => ({
      vendor_id: dish.product.vendor_id,
      product_id: dish.product.id,
      product_name: dish.product.name,
      price: dish.product.price,
      images: dish.product.images,
      stock: dish.product.stock,
      average_rating: dish.product.average_rating,
      rating_count: dish.product.rating_count,
      sales_count: dish.product.sales_count,
      prep_time_minutes: dish.prep_time_minutes,
      spicy_level: dish.spicy_level,
      category_name: dish.menu_category?.name ?? null,
    }));

    return summariseFoodVendors(rows, profiles, safeLimit);
  });
}

/** Public: a vendor's full menu (for the vendor store page). */
export async function getVendorMenu(vendorId: number) {
  // Module 15 — PUBLIC vendor menu page (no tenant header): platform scope.
  return withTenantContext(foodPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const menus = await prisma.foodMenu.findMany({
    where: { vendor_id: vendorId, is_active: true },
    include: {
      categories: {
        orderBy: { sort_order: 'asc' },
        include: {
          dishes: {
            where: { is_available: true },
            include: { product: { select: { id: true, name: true, price: true, images: true, food_attributes: true } } },
          },
        },
      },
    },
    orderBy: { created_at: 'asc' },
  });
  return menus;
  });
}

// ------------------------------------------------------------------
// Custom food requests — a shopper can ask a kitchen to cook something
// that is not on the menu, either from the vendor page (this service)
// or by calling the number the vendor publishes. Requests travel
// through the existing chat system (one conversation per
// shopper/vendor pair), so the vendor answers in the same inbox as
// every other customer message instead of a parallel request store.
// ------------------------------------------------------------------

export const FOOD_REQUEST_FOOD_MIN = 3;
export const FOOD_REQUEST_FOOD_MAX = 500;
export const FOOD_REQUEST_SERVINGS_MAX = 500;
export const FOOD_REQUEST_BUDGET_MAX = 10_000_000;
export const FOOD_REQUEST_NOTES_MAX = 300;

/** When the shopper wants the food. Labels are rendered in the chat message. */
export const FOOD_REQUEST_TIMES = ['ASAP', 'TODAY', 'TOMORROW', 'THIS_WEEK'] as const;
export type FoodRequestTime = (typeof FOOD_REQUEST_TIMES)[number];

export const FOOD_REQUEST_TIME_LABELS: Record<FoodRequestTime, string> = {
  ASAP: 'As soon as possible',
  TODAY: 'Later today',
  TOMORROW: 'Tomorrow',
  THIS_WEEK: 'Sometime this week',
};

export interface FoodRequestInput {
  food?: unknown;
  servings?: unknown;
  budget?: unknown;
  neededBy?: unknown;
  notes?: unknown;
}

export interface NormalisedFoodRequest {
  food: string;
  servings: number | null;
  budget: number | null;
  neededBy: FoodRequestTime;
  notes: string | null;
}

function optionalNumber(value: unknown, field: string, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw createError(400, 'INVALID_FOOD_REQUEST', `${field} must be between ${min} and ${max}`);
  }
  return n;
}

/**
 * Validate and normalise a custom food request. Pure (unit-tested): the route
 * never forwards raw request body values into a chat message.
 */
export function normaliseFoodRequest(input: FoodRequestInput): NormalisedFoodRequest {
  const food = String(input.food ?? '').trim().replace(/\s+/g, ' ');
  if (food.length < FOOD_REQUEST_FOOD_MIN || food.length > FOOD_REQUEST_FOOD_MAX) {
    throw createError(
      400,
      'INVALID_FOOD_REQUEST',
      `Tell the kitchen what you would like in ${FOOD_REQUEST_FOOD_MIN}–${FOOD_REQUEST_FOOD_MAX} characters`
    );
  }
  const servings = optionalNumber(input.servings, 'Servings', 1, FOOD_REQUEST_SERVINGS_MAX);
  const budget = optionalNumber(input.budget, 'Budget', 1, FOOD_REQUEST_BUDGET_MAX);
  const time = String(input.neededBy ?? 'ASAP').toUpperCase().replace(/[\s-]+/g, '_');
  if (!(FOOD_REQUEST_TIMES as readonly string[]).includes(time)) {
    throw createError(400, 'INVALID_FOOD_REQUEST', 'Choose when you need the food');
  }
  const notes = String(input.notes ?? '').trim();
  if (notes.length > FOOD_REQUEST_NOTES_MAX) {
    throw createError(400, 'INVALID_FOOD_REQUEST', `Notes must be ${FOOD_REQUEST_NOTES_MAX} characters or fewer`);
  }
  return {
    food,
    servings,
    budget,
    neededBy: time as FoodRequestTime,
    notes: notes || null,
  };
}

/** Build the chat message a vendor receives for a custom food request. Pure. */
export function composeFoodRequestMessage(
  request: NormalisedFoodRequest,
  options: { customerName?: string | null; vendorName?: string | null } = {}
): string {
  const customer = (options.customerName ?? '').trim() || 'A WMPC customer';
  const lines = [
    `🍲 Food request from ${customer}`,
    '',
    `What they would like: ${request.food}`,
    `Needed: ${FOOD_REQUEST_TIME_LABELS[request.neededBy]}`,
  ];
  if (request.servings !== null) lines.push(`Servings: ${request.servings}`);
  if (request.budget !== null) lines.push(`Budget: ₦${request.budget.toLocaleString('en-NG')}`);
  if (request.notes) lines.push(`Notes: ${request.notes}`);
  lines.push('', 'Reply here with what you can prepare, the price and the delivery time.');
  return lines.join('\n');
}

export interface FoodVendorContact {
  id: number;
  name: string;
  logo: string | null;
  isVerified: boolean;
  /** The number the vendor publishes for orders (store support number first). */
  phone: string | null;
  chatEnabled: boolean;
  isFoodVendor: boolean;
  /** GENERAL | FOOD | DIGITAL | SERVICE — drives the storefront layout. */
  vendorType: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  /** What the vendor sells, or the services they render. */
  whatAreYouSelling: string;
}

/** Read the vendor's public contact card (phone + chat availability). */
export async function getFoodVendorContact(vendorId: number): Promise<FoodVendorContact> {
  // Public read: no tenant header on the storefront → platform scope.
  return withTenantContext(foodPlatformContext(), async (dbtx) => {
    const vendor = await dbtx.user.findUnique({
      where: { id: vendorId },
      select: {
        id: true,
        phone: true,
        vendor_profile: {
          select: { business_name: true, logo_url: true, is_verified: true, vendor_type: true, what_are_you_selling: true },
        },
        vendor_store_setting: { select: { settings: true } },
      },
    });
    if (!vendor || !vendor.vendor_profile) {
      throw createError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
    }
    const settings = (vendor.vendor_store_setting?.settings ?? {}) as Record<string, unknown>;
    const support = (settings.SUPPORT_CHANNELS ?? settings.support_channels ?? {}) as Record<string, unknown>;
    const storePhone = typeof support.phone === 'string' ? support.phone.trim() : '';
    const profilePhone = (vendor.phone ?? '').trim();
    return {
      id: vendor.id,
      name: vendor.vendor_profile.business_name,
      logo: vendor.vendor_profile.logo_url,
      isVerified: vendor.vendor_profile.is_verified,
      phone: storePhone || profilePhone || null,
      chatEnabled: support.chat_enabled !== false,
      isFoodVendor: vendor.vendor_profile.vendor_type === 'FOOD',
      vendorType: vendor.vendor_profile.vendor_type,
      whatAreYouSelling: vendor.vendor_profile.what_are_you_selling ?? '',
    };
  });
}

/**
 * Send a custom food request through WMPC chat.
 *
 * The vendor must be a FOOD vendor. The request is posted into the existing
 * DIRECT conversation between the shopper and the vendor (created on demand),
 * so the vendor can answer with a price and delivery time in Messages.
 */
export async function createFoodRequest(
  requesterId: number,
  vendorId: number,
  input: FoodRequestInput
) {
  const request = normaliseFoodRequest(input);
  if (requesterId === vendorId) {
    throw createError(400, 'INVALID_FOOD_REQUEST', 'You cannot send a food request to yourself');
  }
  const vendor = await getFoodVendorContact(vendorId);
  if (!vendor.isFoodVendor) {
    throw createError(400, 'NOT_FOOD_VENDOR', 'This vendor does not take food requests');
  }
  if (!vendor.chatEnabled) {
    throw createError(400, 'CHAT_DISABLED', 'This vendor is not taking chat requests right now');
  }
  const customer = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: requesterId }, select: { first_name: true, last_name: true } })
  );
  const customerName = customer ? `${customer.first_name} ${customer.last_name}`.trim() : null;
  const body = composeFoodRequestMessage(request, { customerName, vendorName: vendor.name });

  // Imported here to keep the food module free of a static chat dependency.
  const chatService = await import('./chat.service.js');
  const conversation = await chatService.createDirectConversation(requesterId, vendorId);
  const message = await chatService.sendMessage({
    conversationId: conversation.id,
    senderId: requesterId,
    body,
  });

  return {
    request,
    message: body,
    messageId: message.id,
    conversationId: conversation.id,
    vendor,
  };
}

// ---- Kitchen workflow ----

/**
 * Create a KitchenOrder for a paid food order. Called by the order pipeline
 * when a food-vendor order is paid. Idempotent on order_id.
 */
export async function createKitchenOrder(orderId: number, vendorId: number, customerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.kitchenOrder.findUnique({ where: { order_id: orderId } });
  if (existing) return existing;
  return prisma.kitchenOrder.create({
    data: withTenantId({ order_id: orderId, vendor_id: vendorId, customer_id: customerId, status: 'PREPARING', prep_started_at: new Date() }),
  });
  });}

/**
 * Deep Batch 2 (Session 5) — the pipeline hook (this was previously dead
 * code: no paid path ever called createKitchenOrder, so vendor kitchen
 * queues could never receive a real order). Both paid paths call this
 * post-commit: wallet checkout (payOrderWithWallet) and gateway settlement
 * (settleSuccessfulPayment). Idempotent + best-effort: FOOD vendors only,
 * duplicate/race-safe, never blocks payment settlement.
 */
export async function ensureKitchenOrderForPaidOrder(orderId: number): Promise<{ created: boolean; reason?: string }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        customer_id: true,
        vendor_id: true,
        status: true,
        vendor: { select: { vendor_profile: { select: { vendor_type: true } } } },
      },
    });
    if (!order) return { created: false, reason: 'order_not_found' };
    if (order.status === 'PENDING' || order.status === 'CANCELLED' || order.status === 'REFUNDED') {
      return { created: false, reason: 'order_not_paid' };
    }
    if (order.vendor.vendor_profile?.vendor_type !== 'FOOD') {
      return { created: false, reason: 'not_food_vendor' };
    }
    const existing = await prisma.kitchenOrder.findUnique({ where: { order_id: orderId } });
    if (existing) return { created: false, reason: 'already_exists' };
    await prisma.kitchenOrder.create({
    data: withTenantId({
        order_id: order.id,
        vendor_id: order.vendor_id,
        customer_id: order.customer_id,
        status: 'PREPARING',
        prep_started_at: new Date(),
      }),
    });
    return { created: true };
  } catch (error) {
    // Race with another settlement path creating the same row (P2002) or any
    // transient failure — kitchen creation must never break settlement.
    const code = (error as { code?: string }).code;
    if (code !== 'P2002') {
      console.error(`[kitchen] ensureKitchenOrderForPaidOrder(${orderId}) failed:`, (error as Error).message);
    }
    return { created: false, reason: code === 'P2002' ? 'already_exists' : 'error' };
  }
  });}

export async function listKitchenQueue(vendorId: number, status?: KitchenOrderStatus) {
  // Module 15 — vendor's OWN kitchen queue (authenticated): tenant-ambient.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.kitchenOrder.findMany({
    where: { vendor_id: vendorId, ...(status ? { status } : { status: { notIn: ['DELIVERED', 'CANCELLED'] } }) },
    include: {
      order: { select: { id: true, order_number: true, items: true, notes: true, created_at: true } },
    },
    orderBy: [{ status: 'asc' }, { created_at: 'asc' }],
    take: 100,
  });
  });
}

export async function advanceKitchenOrder(orderId: number, vendorId: number, to: KitchenOrderStatus) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('food.service'), async (dbtx) => {
  const prisma = dbtx;

  const ko = await prisma.kitchenOrder.findUnique({ where: { order_id: orderId } });
  if (!ko) throw createError(404, 'KITCHEN_ORDER_NOT_FOUND', 'Kitchen order not found');
  if (ko.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your kitchen order');
  if (!canTransition(ko.status, to)) {
    throw createError(400, 'INVALID_KITCHEN_TRANSITION', `Cannot go from ${ko.status} to ${to}`);
  }
  const patch: Record<string, unknown> = { status: to };
  if (to === 'READY') patch.ready_at = new Date();
  if (to === 'OUT_FOR_DELIVERY') patch.dispatched_at = new Date();
  if (to === 'DELIVERED') patch.delivered_at = new Date();
  // Deep Batch 2 (Session 5) — conditional from-state claim: two concurrent
  // advances from the same observed state can no longer both write (double
  // taps and racing vendor/driver devices lose with a retryable 409).
  const claim = await prisma.kitchenOrder.updateMany({
    where: { order_id: orderId, status: ko.status },
    data: patch as any,
  });
  if (claim.count === 0) {
    throw createError(409, 'KITCHEN_STATE_CHANGED', 'Kitchen order state changed concurrently — refresh the queue');
  }
  // Session 38 — a verified kitchen DELIVERED event is part of the FOOD payout
  // trigger (delivery + completion). The sweep is still the durability net;
  // this fast path only removes the up-to-60s lag.
  if (to === 'DELIVERED') {
    onPostCommit(async () => {
      try {
        const { evaluateOrderPayout } = await import('./vendorPayout.service.js');
        await evaluateOrderPayout(orderId);
      } catch (err) {
        console.error('[vendor-payout] kitchen delivery hook failed:', (err as Error).message);
      }
    });
  }
  return prisma.kitchenOrder.findUniqueOrThrow({ where: { order_id: orderId } });
  });}

/**
 * Food delivery-radius check. Reads the vendor's LOCAL_ONLY radius from their
 * store settings (Session 4 DELIVERY category). The full shipping-zone engine
 * is Session 10; this is the food-specific local-delivery guard.
 */
export async function checkFoodDeliveryRadius(
  vendorId: number,
  distanceKm: number | null
): Promise<{ allowed: boolean; reason: string }> {
  const setting = await withTenantContext(foodPlatformContext(), (tx) =>
    tx.vendorStoreSetting.findUnique({ where: { vendor_id: vendorId } }),
  );
  const delivery = (setting?.settings as Record<string, unknown> | undefined)?.DELIVERY as
    | { shipping_mode?: string; local_radius_km?: number | null }
    | undefined;
  return radiusDecision(delivery?.shipping_mode, delivery?.local_radius_km ?? null, distanceKm);
}

/** Great-circle distance in kilometres. Pure (unit-tested). */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth radius, km
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1000) / 1000;
}

/**
 * Radius allow/deny decision. LOCAL_ONLY with a configured radius and a known
 * distance is the only combination that can deny; every unknown is
 * permissive (documented). Pure (unit-tested).
 */
export function radiusDecision(
  shippingMode: string | null | undefined,
  radiusKm: number | null | undefined,
  distanceKm: number | null | undefined
): { allowed: boolean; reason: string } {
  if (distanceKm === null || distanceKm === undefined) {
    return { allowed: true, reason: 'distance_unknown' };
  }
  if (shippingMode === 'LOCAL_ONLY' && radiusKm != null && Number(radiusKm) > 0) {
    if (distanceKm > Number(radiusKm)) return { allowed: false, reason: 'outside_local_radius' };
    return { allowed: true, reason: 'within_radius' };
  }
  return { allowed: true, reason: 'no_local_restriction' };
}

/**
 * Resolve the vendor's delivery origin coordinates from their Session-10
 * default shipping locations (first shipping city, else first shipping
 * state). Returns null when no geo point is configured.
 */
export async function resolveVendorOriginCoords(vendorId: number): Promise<{ lat: number; lng: number } | null> {
  const defaults = await withTenantContext(foodPlatformContext(), (tx) =>
    tx.vendorDefaultLocation.findUnique({ where: { vendor_id: vendorId } }),
  );
  const cityId = defaults?.shipping_cities?.[0];
  if (cityId) {
    const city = await prisma.city.findUnique({ where: { id: cityId }, select: { lat: true, lng: true } });
    if (city?.lat != null && city?.lng != null) return { lat: Number(city.lat), lng: Number(city.lng) };
  }
  const stateId = defaults?.shipping_states?.[0];
  if (stateId) {
    const state = await prisma.state.findUnique({ where: { id: stateId }, select: { lat: true, lng: true } });
    if (state?.lat != null && state?.lng != null) return { lat: Number(state.lat), lng: Number(state.lng) };
  }
  return null;
}

/**
 * Deep Batch 2 (Session 5) — the checkout hook (the guard previously existed
 * but was never called). Called from createOrder when a delivery address is
 * present; internally no-ops for non-FOOD vendors. Throws 400
 * FOOD_RADIUS_DENIED for LOCAL_ONLY vendors when the customer address is
 * demonstrably outside the configured radius.
 */
export async function assertFoodOrderWithinRadius(
  vendorId: number,
  address: { lat?: number | string; lng?: number | string }
): Promise<void> {
  const vendor = await withTenantContext(foodPlatformContext(), (tx) =>
    tx.user.findUnique({
      where: { id: vendorId },
      select: { vendor_profile: { select: { vendor_type: true } } },
    }),
  );
  if (vendor?.vendor_profile?.vendor_type !== 'FOOD') return;

  let distanceKm: number | null = null;
  const custLat = address.lat !== undefined ? Number(address.lat) : NaN;
  const custLng = address.lng !== undefined ? Number(address.lng) : NaN;
  if (Number.isFinite(custLat) && Number.isFinite(custLng)) {
    const origin = await resolveVendorOriginCoords(vendorId);
    if (origin) distanceKm = haversineKm(origin.lat, origin.lng, custLat, custLng);
  }

  const decision = await checkFoodDeliveryRadius(vendorId, distanceKm);
  if (!decision.allowed) {
    throw createError(400, 'FOOD_RADIUS_DENIED', 'This address is outside the vendor’s local delivery radius');
  }
}

// ---- helpers ----

async function uniqueMenuSlug(vendorId: number, name: string): Promise<string> {
  const base = (name || 'menu').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'menu';
  let slug = base;
  let i = 1;
  while (
    await withTenantContext(foodPlatformContext(), (tx) =>
      tx.foodMenu.findUnique({ where: { vendor_id_slug: { vendor_id: vendorId, slug } }, select: { id: true } }),
    )
  ) {
    slug = `${base}-${i++}`;
  }
  return slug;
}
