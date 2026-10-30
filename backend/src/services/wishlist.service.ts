import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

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
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

/** Friendly display names for known seasonal occasions. */
const LIST_NAMES: Record<string, string> = {
  christmas: '\u{1F381} My Christmas Wishlist',
  birthday: '\u{1F382} Birthday Wishlist',
  wedding: '\u{1F48D} Wedding Registry',
};

// ---- Step 13 — Wishlist ----

export async function addToWishlist(
  userId: number,
  productId: number,
  opts: { list?: string; listId?: number } = {},
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  // Seasonal wishlists (§47): `list` is a friendly occasion key sent by the
  // storefront (e.g. "christmas") — resolve-or-create the named list so the
  // Christmas heart icon works without a separate list-management step.
  let listId: number | null = opts.listId ?? null;
  if (listId !== null) {
    await ownedList(prisma as never, listId, userId);
  } else if (opts.list?.trim()) {
    const occasion = opts.list.trim().toLowerCase();
    const name = LIST_NAMES[occasion] ?? `${occasion.charAt(0).toUpperCase()}${occasion.slice(1)} Wishlist`;
    const existingList = await prisma.wishlist.findFirst({ where: { user_id: userId, occasion } });
    listId = existingList
      ? existingList.id
      : (await prisma.wishlist.create({ data: withTenantId({ user_id: userId, name, occasion }) })).id;
  }

  const existing = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  // Already saved: move it into the requested list rather than erroring, so
  // saving to a Christmas list from the storefront is idempotent.
  if (existing) {
    if (listId !== null && existing.list_id !== listId) {
      return prisma.wishlistItem.update({
        where: { id: existing.id },
        data: { list_id: listId },
        include: { product: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } } },
      });
    }
    throw createError(409, 'ALREADY_IN_WISHLIST', 'Product is already in your wishlist');
  }

  return prisma.wishlistItem.create({
    // Capture the price at save time so price-drop tracking has a baseline.
    // `withTenantId` is required: `wishlist_items` carries a `tenant_isolation`
    // RLS policy, so an unstamped insert leaves tenant_id NULL and the WITH
    // CHECK evaluates to NULL (not TRUE) — PostgreSQL then rejects the row with
    // "new row violates row-level security policy". The sibling
    // `prisma.wishlist.create` above already stamps it; this call was missed.
    data: withTenantId({ user_id: userId, product_id: productId, list_id: listId, saved_price: product.price }),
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

// ==================================================================
// Seasonal / named wishlists (Christmas homepage §47).
//
// A "list" is an additive grouping over the SAME `wishlist_items` rows the
// default wishlist already uses — `list_id IS NULL` remains the default
// wishlist, so every existing caller and row is unaffected. Lists add:
// naming, occasion tagging (e.g. "christmas"), public sharing via an
// unguessable token, and price-drop tracking against the saved price.
// ==================================================================

/**
 * Platform context for reading a PUBLICLY SHARED list by token.
 * The share token is the credential (same doctrine as gift-card-by-code in
 * module 27): the reader is usually a guest in another tenant — or no tenant
 * at all — so a tenant-ambient read would return zero rows post-FORCE.
 */
export function wishlistSharePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'wishlist.share',
    requestId: undefined,
  };
}

function shareToken(): string {
  // Unguessable, URL-safe. Node crypto is already a backend dependency.
  return randomBytes(16).toString('hex');
}

export async function createList(
  userId: number,
  input: { name: string; occasion?: string; isPublic?: boolean },
) {
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
    const prisma = dbtx;
    const name = input.name.trim();
    if (!name) throw createError(400, 'INVALID_NAME', 'A wishlist name is required');

    const existing = await prisma.wishlist.findFirst({ where: { user_id: userId, name } });
    if (existing) throw createError(409, 'LIST_EXISTS', 'You already have a wishlist with that name');

    return prisma.wishlist.create({
      data: withTenantId({
        user_id: userId,
        name,
        occasion: input.occasion?.trim() || null,
        is_public: input.isPublic ?? false,
        share_token: input.isPublic ? shareToken() : null,
      }),
    });
  });
}

export async function myLists(userId: number, occasion?: string) {
  return withTenantContext(wishlistUserContext(await resolveWishlistUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.wishlist.findMany({
      where: { user_id: userId, ...(occasion ? { occasion } : {}) },
      include: { _count: { select: { items: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

async function ownedList(dbtx: { wishlist: { findUnique: (args: never) => Promise<unknown> } }, listId: number, userId: number) {
  const list = (await (dbtx.wishlist.findUnique as unknown as (a: unknown) => Promise<{ id: number; user_id: number } | null>)({
    where: { id: listId },
  })) as { id: number; user_id: number } | null;
  if (!list) throw createError(404, 'LIST_NOT_FOUND', 'Wishlist not found');
  if (list.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your wishlist');
  return list;
}

export async function renameList(userId: number, listId: number, name: string, occasion?: string) {
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
    const prisma = dbtx;
    await ownedList(prisma as never, listId, userId);
    return prisma.wishlist.update({
      where: { id: listId },
      data: { name: name.trim(), ...(occasion !== undefined ? { occasion: occasion.trim() || null } : {}) },
    });
  });
}

export async function deleteList(userId: number, listId: number) {
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
    const prisma = dbtx;
    await ownedList(prisma as never, listId, userId);
    // Items are NOT deleted — they fall back to the default wishlist so a
    // shopper never silently loses saved products when tidying up lists.
    await prisma.wishlistItem.updateMany({ where: { list_id: listId, user_id: userId }, data: { list_id: null } });
    await prisma.wishlist.delete({ where: { id: listId } });
    return { deleted: true };
  });
}

/** Share / unshare a list. Sharing mints a token; unsharing revokes it. */
export async function setListSharing(userId: number, listId: number, isPublic: boolean) {
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
    const prisma = dbtx;
    const list = await ownedList(prisma as never, listId, userId) as { id: number };
    const updated = await prisma.wishlist.update({
      where: { id: list.id },
      data: { is_public: isPublic, share_token: isPublic ? shareToken() : null },
    });
    return {
      ...updated,
      shareUrl: updated.share_token ? `/wishlist/shared/${updated.share_token}` : null,
    };
  });
}

/** Public read of a shared list — the token is the credential. */
export async function getSharedList(token: string) {
  return withTenantContext(wishlistSharePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const list = await prisma.wishlist.findUnique({
      where: { share_token: token },
      include: {
        user: { select: { first_name: true } },
        items: {
          include: {
            product: {
              include: {
                category: { select: { id: true, name: true } },
                vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
              },
            },
          },
          orderBy: { created_at: 'desc' },
        },
      },
    });
    if (!list || !list.is_public) throw createError(404, 'LIST_NOT_FOUND', 'This wishlist is not shared');
    return list;
  });
}

/** Move an existing saved item into (or out of) a named list. */
export async function moveItemToList(userId: number, productId: number, listId: number | null) {
  return withTenantContext(getServiceContext('wishlist.service'), async (dbtx) => {
    const prisma = dbtx;
    if (listId !== null) await ownedList(prisma as never, listId, userId);
    const item = await prisma.wishlistItem.findUnique({
      where: { user_id_product_id: { user_id: userId, product_id: productId } },
    });
    if (!item) throw createError(404, 'NOT_IN_WISHLIST', 'Product is not in your wishlist');
    return prisma.wishlistItem.update({ where: { id: item.id }, data: { list_id: listId } });
  });
}

/**
 * Price-drop tracking (§47). Compares each saved item's current effective
 * price against the price captured when it was saved and notifies the owner
 * once per new low, reusing the existing notification system.
 */
export async function checkPriceDrops(userId: number) {
  const tenantId = await resolveWishlistUserTenant(userId);
  const drops = await withTenantContext(wishlistUserContext(tenantId), async (dbtx) => {
    const prisma = dbtx;
    const items = await prisma.wishlistItem.findMany({
      where: { user_id: userId, saved_price: { not: null } },
      include: { product: { select: { id: true, name: true, price: true } } },
    });
    return items
      .map((item) => {
        const saved = Number(item.saved_price);
        const current = Number(item.product.price);
        const alreadyNotified = item.notified_price != null ? Number(item.notified_price) : null;
        const isNewLow = current < saved && (alreadyNotified === null || current < alreadyNotified);
        return {
          itemId: item.id,
          productId: item.product.id,
          name: item.product.name,
          savedPrice: saved,
          currentPrice: current,
          dropPct: saved > 0 ? Math.round(((saved - current) / saved) * 100) : 0,
          isNewLow,
        };
      })
      .filter((d) => d.isNewLow);
  });

  if (drops.length) {
    await withTenantContext(wishlistUserContext(tenantId), async (dbtx) => {
      for (const drop of drops) {
        await dbtx.wishlistItem.update({ where: { id: drop.itemId }, data: { notified_price: drop.currentPrice } });
      }
    });
    const { notify } = await import('./notification.service.js');
    for (const drop of drops) {
      await notify(userId, {
        type: 'PROMOTION',
        title: 'Price drop on your wishlist',
        body: `${drop.name} is now ${drop.dropPct}% off.`,
        data: { productId: drop.productId, savedPrice: drop.savedPrice, currentPrice: drop.currentPrice },
        channels: ['IN_APP'],
      }).catch(() => undefined);
    }
  }
  return { drops, count: drops.length };
}
