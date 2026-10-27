import { Prisma, type ProductReaction } from '@prisma/client';
import {
  getTenantContext, withFreshTenantContext, withTenantId,
  type RequestContext,
} from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

export interface ProductReactionSummary {
  product_id: number;
  like_count: number;
  unlike_count: number;
  user_reaction: ProductReaction | null;
  viewer_id: number | null;
}

/** Public mall totals span tenants. Only aggregates and the verified viewer's
 * own selection leave this explicitly privileged read scope; never user lists. */
function reactionReadContext(): RequestContext {
  return {
    tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
    serviceIdentity: 'productReactions.public',
  };
}

function validId(id: number): boolean {
  return Number.isInteger(id) && id > 0 && id <= 2147483647;
}

/** One SQL snapshot for BOTH totals and the caller's selection, for the entire
 * listing. Counts are derived, not incremented, so concurrent writes cannot
 * lose counts. Kept OUTSIDE all shared product/search/feed caches. */
export async function getProductReactions(productIds: number[], viewerId: number | null = null): Promise<ProductReactionSummary[]> {
  const ids = [...new Set(productIds)];
  if (!ids.length) return [];
  if (ids.length > 100 || ids.some((id) => !validId(id)) || (viewerId !== null && !validId(viewerId))) {
    throw createError(400, 'INVALID_INPUT', 'Provide between 1 and 100 valid product IDs');
  }
  return withFreshTenantContext(reactionReadContext(), async (tx) => {
    const rows = await tx.$queryRaw<Array<Omit<ProductReactionSummary, 'viewer_id'>>>(Prisma.sql`
      SELECT p.id AS product_id,
        (COUNT(r.id) FILTER (WHERE r.reaction = 'LIKE'))::int AS like_count,
        (COUNT(r.id) FILTER (WHERE r.reaction = 'UNLIKE'))::int AS unlike_count,
        MAX(r.reaction::text) FILTER (WHERE r.user_id = ${viewerId ?? 0}) AS user_reaction
      FROM products p
      LEFT JOIN product_likes r ON r.product_id = p.id
      WHERE p.id IN (${Prisma.join(ids)}) AND p.status = 'ACTIVE'
      GROUP BY p.id
      ORDER BY p.id
    `);
    return rows.map((row) => ({ ...row, viewer_id: viewerId }));
  });
}

/** Response-boundary enrichment, AFTER cached catalog reads. A failed optional
 * enrichment never takes pricing/listings down: the UI can retry the batched
 * endpoint and must show an unavailable state, not invented zero totals. */
export async function enrichProductReactions<T>(products: T[], viewerId: number | null = null): Promise<T[]> {
  if (!products.length) return products;
  try {
    const ids = products.map((product) => Number((product as { id?: unknown }).id)).filter(validId);
    const summaries = new Map<number, ProductReactionSummary>();
    // Some feeds return more than 100 products. Still batch, never N+1.
    for (let offset = 0; offset < ids.length; offset += 100) {
      for (const summary of await getProductReactions(ids.slice(offset, offset + 100), viewerId)) {
        summaries.set(summary.product_id, summary);
      }
    }
    return products.map((product) => {
      const reactions = summaries.get(Number((product as { id?: unknown }).id));
      return reactions ? { ...product, reactions } : product;
    });
  } catch {
    return products;
  }
}

/** Absolute, idempotent setter (not a server-side toggle). The client maps a
 * repeated click to null. An advisory transaction lock serializes the pair
 * even when no row exists, including concurrent deletes/legacy like requests.
 * The existing database unique index is the final duplicate-reaction guard. */
export async function setProductReaction(
  userId: number,
  productId: number,
  reaction: ProductReaction | null,
  removeOnly?: ProductReaction,
): Promise<ProductReactionSummary> {
  if (!validId(userId) || !validId(productId) || (reaction !== null && reaction !== 'LIKE' && reaction !== 'UNLIKE')) {
    throw createError(400, 'INVALID_INPUT', 'Invalid product reaction');
  }
  const ambient = getTenantContext();
  if (ambient?.userId != null && ambient.userId !== userId) {
    throw createError(403, 'FORBIDDEN', 'You can only change your own reactions');
  }
  // Record-derived scope supports header-less authenticated clients and cannot
  // be changed by a body/header tenant_id. Public products can span tenants.
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, account_status: true } }),
  );
  if (!user || user.account_status !== 'ACTIVE') {
    throw createError(401, 'UNAUTHORIZED', 'An active account is required');
  }
  const product = await withFreshTenantContext(reactionReadContext(), (tx) =>
    tx.product.findFirst({ where: { id: productId, status: 'ACTIVE' }, select: { id: true } }),
  );
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

  const context: RequestContext = {
    tenantId: user.tenant_id, userId,
    platformRole: user.tenant_id === null ? 'SUPER_ADMIN' : null,
    tenantRole: null, serviceIdentity: 'productReactions.user',
  };
  await withFreshTenantContext(context, async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1::int, $2::int)', userId, productId);
    if (reaction === null) {
      await tx.productLike.deleteMany({
        where: { user_id: userId, product_id: productId, ...(removeOnly ? { reaction: removeOnly } : {}) },
      });
    } else {
      await tx.productLike.upsert({
        where: { user_id_product_id: { user_id: userId, product_id: productId } },
        create: withTenantId({ user_id: userId, product_id: productId, reaction }),
        update: { reaction },
      });
    }
  });
  // Read after commit, in the public aggregate scope, not the user's tenant
  // scope (which would omit other tenants' reactions under FORCE RLS).
  const [summary] = await getProductReactions([productId], userId);
  if (!summary) throw createError(404, 'NOT_FOUND', 'Product not found');
  return summary;
}
