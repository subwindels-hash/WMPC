import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient();

// ------------------------------------------------------------------
// Module 29 (2026-08-12) — Wishlist read posture.
// Wishlist items are the USER's OWN data served to header-less
// clients (mobile, API): reads resolve the caller's OWN tenant
// (record-derived via authIdentityContext, module-12 doctrine) —
// a NULL GUC would return zero rows post-FORCE and the wishlist
// would silently empty.
// ------------------------------------------------------------------
export function wishlistUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'wishlist.user',
    requestId: undefined,
  };
}

export async function resolveWishlistUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Step 13 — Wishlist ----

export async function addToWishlist(userId: number, productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const existing = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  if (existing) throw createError(409, 'ALREADY_IN_WISHLIST', 'Product is already in your wishlist');

  return prisma.wishlistItem.create({
    data: { user_id: userId, product_id: productId },
    include: { product: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } } },
  });
  });}

export async function removeFromWishlist(userId: number, productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  if (!existing) throw createError(404, 'NOT_IN_WISHLIST', 'Product is not in your wishlist');
  await prisma.wishlistItem.delete({ where: { id: existing.id } });
  return { removed: true };
  });}

export async function getMyWishlist(userId: number, query: { page?: number; limit?: number }) {
  const { page, limit, skip } = getPagination(query);
  // Module 29 — the user's OWN wishlist under the user's OWN tenant.
  return withTenantContext(wishlistUserContext(await resolveWishlistUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const where = { user_id: userId };
    const [items, total] = await Promise.all([
      prisma.wishlistItem.findMany({
        where,
        include: {
          product: {
            include: {
              category: { select: { id: true, name: true } },
              vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
            },
          },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.wishlistItem.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function isInWishlist(userId: number, productId: number) {
  // Module 29 — the user's OWN membership check under the user's OWN tenant.
  return withTenantContext(wishlistUserContext(await resolveWishlistUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const item = await prisma.wishlistItem.findUnique({
      where: { user_id_product_id: { user_id: userId, product_id: productId } },
    });
    return Boolean(item);
  });
}
