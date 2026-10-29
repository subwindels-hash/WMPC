import type { Prisma } from '@prisma/client';
import { withFreshTenantContext, type RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

// Server-owned, bounded authorization lookup. Never return another member's
// data or pass a caller-provided role/tenant into this public marketplace scope.
const lookupContext: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'community.access.lookup', requestId: undefined };
const paidStatuses = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] as const;

export async function checkCommunityAccess(db: Prisma.TransactionClient, productId: number, userId?: number, requireMember = false, joining = false, fulfillingPaidOrder = false) {
  if (!Number.isSafeInteger(productId) || productId < 1 || productId > 2147483647) throw createError(400, 'VALIDATION_ERROR', 'A valid community product ID is required');
  const product = await db.product.findFirst({ where: { id: productId, product_type: 'COMMUNITY', ...(fulfillingPaidOrder ? {} : { status: 'ACTIVE' as const }) }, select: { id: true, tenant_id: true, vendor_id: true, community_extension: { select: { access_type: true } } } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Community not found');
  const access = product.community_extension?.access_type;
  if (!access || !['FREE', 'PAID', 'INVITE'].includes(access)) throw createError(403, 'COMMUNITY_UNAVAILABLE', 'Community access is not configured');
  const member = userId ? await db.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: userId } } }) : null;
  if (member?.is_banned) throw createError(403, 'BANNED', 'Community access is suspended');
  if (userId === product.vendor_id) return { product, member };
  if (access === 'FREE' && !requireMember) return { product, member };
  if (!userId) throw createError(401, 'UNAUTHORIZED', 'Sign in to access this community');
  if (!member && (access === 'INVITE' || (!joining && requireMember) || (!joining && access === 'PAID'))) throw createError(403, 'NOT_MEMBER', 'An active community membership is required');
  if (access === 'PAID') {
    const bundles = await db.bundleItem.findMany({ where: { product_id: productId, bundle: { product_id: { not: null } } }, select: { bundle: { select: { product_id: true } } } });
    const entitledProductIds = [productId, ...bundles.map(row => row.bundle.product_id).filter((id): id is number => id != null)];
    const paidItem = await db.orderItem.findFirst({ where: { product_id: { in: entitledProductIds }, order: { customer_id: userId, vendor_id: product.vendor_id, status: { in: [...paidStatuses] } } }, select: { id: true } });
    if (!paidItem) throw createError(403, 'PURCHASE_REQUIRED', 'A paid order for this community is required');
  }
  return { product, member };
}

export function authorizeCommunity(productId: number, userId?: number, requireMember = false, joining = false) {
  return withFreshTenantContext(lookupContext, db => checkCommunityAccess(db, productId, userId, requireMember, joining));
}

export function communityRecordContext(tenantId: number | null, userId?: number): RequestContext {
  return { tenantId, userId: userId ?? null, platformRole: tenantId === null ? 'SUPER_ADMIN' : null, tenantRole: null, serviceIdentity: 'community.authorized', requestId: undefined };
}
