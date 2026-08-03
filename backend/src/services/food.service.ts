import { PrismaClient, Prisma, KitchenOrderStatus } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

// ---- Vendor guard ----

async function assertFoodVendor(userId: number): Promise<{ id: number }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: { select: { name: true } }, vendor_profile: { select: { vendor_type: true } } },
  });
  if (!user || user.role.name !== 'VENDOR') {
    throw createError(403, 'NOT_VENDOR', 'Only vendors can manage food menus');
  }
  return { id: user.id };
}

// ---- Menus ----

export async function listMenus(vendorId: number) {
  return prisma.foodMenu.findMany({
    where: { vendor_id: vendorId },
    include: { categories: { orderBy: { sort_order: 'asc' } } },
    orderBy: { created_at: 'asc' },
  });
}

export async function createMenu(vendorId: number, input: { name: string; description?: string }) {
  await assertFoodVendor(vendorId);
  const slug = await uniqueMenuSlug(vendorId, input.name);
  return prisma.foodMenu.create({
    data: { vendor_id: vendorId, name: input.name, slug, description: input.description },
  });
}

export async function createMenuCategory(vendorId: number, input: { menuId: number; name: string; sortOrder?: number }) {
  await assertFoodVendor(vendorId);
  const menu = await prisma.foodMenu.findUnique({ where: { id: input.menuId } });
  if (!menu || menu.vendor_id !== vendorId) {
    throw createError(404, 'MENU_NOT_FOUND', 'Menu not found for this vendor');
  }
  return prisma.menuCategory.create({
    data: { menu_id: input.menuId, name: input.name, sort_order: input.sortOrder ?? 0 },
  });
}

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
    data: {
      product_id: input.productId,
      menu_category_id: input.menuCategoryId,
      prep_time_minutes: prepTime,
      calories: input.calories,
      spicy_level: spicy,
      allergens: input.allergens ?? [],
      storage_temp_min_c: input.storageTempMinC as unknown as Prisma.Decimal | undefined,
      storage_temp_max_c: input.storageTempMaxC as unknown as Prisma.Decimal | undefined,
    },
    include: { product: { select: { id: true, name: true, price: true, images: true } } },
  });
}

/** Public: a vendor's full menu (for the vendor store page). */
export async function getVendorMenu(vendorId: number) {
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
}

// ---- Kitchen workflow ----

/**
 * Create a KitchenOrder for a paid food order. Called by the order pipeline
 * when a food-vendor order is paid. Idempotent on order_id.
 */
export async function createKitchenOrder(orderId: number, vendorId: number, customerId: number) {
  const existing = await prisma.kitchenOrder.findUnique({ where: { order_id: orderId } });
  if (existing) return existing;
  return prisma.kitchenOrder.create({
    data: { order_id: orderId, vendor_id: vendorId, customer_id: customerId, status: 'PREPARING', prep_started_at: new Date() },
  });
}

export async function listKitchenQueue(vendorId: number, status?: KitchenOrderStatus) {
  return prisma.kitchenOrder.findMany({
    where: { vendor_id: vendorId, ...(status ? { status } : { status: { notIn: ['DELIVERED', 'CANCELLED'] } }) },
    include: {
      order: { select: { id: true, order_number: true, items: true, notes: true, created_at: true } },
    },
    orderBy: [{ status: 'asc' }, { created_at: 'asc' }],
    take: 100,
  });
}

export async function advanceKitchenOrder(orderId: number, vendorId: number, to: KitchenOrderStatus) {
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
  return prisma.kitchenOrder.update({ where: { order_id: orderId }, data: patch as any });
}

/**
 * Food delivery-radius check. Reads the vendor's LOCAL_ONLY radius from their
 * store settings (Session 4 DELIVERY category). The full shipping-zone engine
 * is Session 10; this is the food-specific local-delivery guard.
 */
export async function checkFoodDeliveryRadius(
  vendorId: number,
  distanceKm: number | null
): Promise<{ allowed: boolean; reason: string }> {
  if (distanceKm === null || distanceKm === undefined) {
    return { allowed: true, reason: 'distance_unknown' };
  }
  const setting = await prisma.vendorStoreSetting.findUnique({ where: { vendor_id: vendorId } });
  const delivery = (setting?.settings as Record<string, unknown> | undefined)?.DELIVERY as
    | { shipping_mode?: string; local_radius_km?: number | null }
    | undefined;
  if (delivery?.shipping_mode === 'LOCAL_ONLY' && delivery.local_radius_km) {
    if (distanceKm > Number(delivery.local_radius_km)) {
      return { allowed: false, reason: 'outside_local_radius' };
    }
  }
  return { allowed: true, reason: 'within_radius' };
}

// ---- helpers ----

async function uniqueMenuSlug(vendorId: number, name: string): Promise<string> {
  const base = (name || 'menu').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'menu';
  let slug = base;
  let i = 1;
  while (await prisma.foodMenu.findUnique({ where: { vendor_id_slug: { vendor_id: vendorId, slug } } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}
