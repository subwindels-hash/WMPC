/**
 * Marketplace-wide product management for Super Admin (Product Management
 * Engine §8/§11). Runs in the established platform (SUPER_ADMIN) catalogue
 * context — route-level RBAC (`requireRoles`) is the gate, every decision is
 * written to product_status_history + the admin audit log, and the vendor is
 * notified through the existing notification service.
 */
import { Prisma } from '@prisma/client';
import { withFreshTenantContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { catalogPlatformContext } from './storefront.service.js';
import { canTransitionStatus } from './productApproval.service.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { notify } from './notification.service.js';
import { invalidateCatalogCaches } from './product.service.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';
import { getCurrentTenantId } from '../config/database.js';
import { getPostingLimits, DEFAULT_POSTING_LIMITS, type PostingLimits } from './vendorProduct.service.js';

export interface AdminListQuery {
  page?: number; limit?: number; search?: string; status?: string;
  vendorId?: number; categoryId?: number; productType?: string;
}

export async function listAdminProducts(query: AdminListQuery) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const where: Record<string, unknown> = {};
    if (query.status && query.status !== 'ALL') where.status = query.status.toUpperCase();
    if (query.vendorId) where.vendor_id = query.vendorId;
    if (query.categoryId) where.category_id = query.categoryId;
    if (query.productType) where.product_type = query.productType.toUpperCase();
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      tx.product.findMany({
        where, orderBy: { updated_at: 'desc' }, skip: (page - 1) * limit, take: limit,
        include: {
          category: { select: { id: true, name: true } },
          vendor: { select: { id: true, first_name: true, last_name: true, email: true, vendor_profile: { select: { business_name: true } } } },
          inventory: { select: { available: true } },
        },
      }),
      tx.product.count({ where }),
    ]);
    return {
      items: items.map((p) => ({
        id: p.id, name: p.name, sku: p.sku, slug: p.slug,
        image: ((p.images as { images?: string[] } | null)?.images ?? [])[0] ?? null,
        price: p.price, salePrice: p.sale_price, currency: p.currency,
        stock: p.inventory?.available ?? p.stock, status: p.status,
        productType: p.product_type, isFeatured: p.is_featured, isDemo: p.is_demo, qualityScore: p.quality_score,
        sales: p.sales_count,
        category: p.category ? { id: p.category.id, name: p.category.name } : null,
        vendor: {
          id: p.vendor.id,
          name: p.vendor.vendor_profile?.business_name || `${p.vendor.first_name ?? ''} ${p.vendor.last_name ?? ''}`.trim(),
          email: p.vendor.email,
        },
        updatedAt: p.updated_at, createdAt: p.created_at,
      })),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });
}

export async function moderationStats() {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const grouped = await tx.product.groupBy({ by: ['status'], _count: { _all: true } });
    const byStatus: Record<string, number> = {};
    for (const g of grouped) byStatus[g.status] = g._count._all;
    const pendingPromotions = await tx.productPromotionRequest.count({ where: { status: 'PENDING' } });
    return { byStatus, pendingApproval: byStatus.PENDING_REVIEW ?? 0, pendingPromotions, total: Object.values(byStatus).reduce((a, b) => a + b, 0) };
  });
}

export type ModerationAction = 'approve' | 'publish' | 'reject' | 'request_corrections' | 'suspend' | 'restore' | 'feature' | 'unfeature' | 'remove';

const ACTION_TARGET: Partial<Record<ModerationAction, string>> = {
  approve: 'APPROVED', publish: 'ACTIVE', reject: 'REJECTED',
  request_corrections: 'DRAFT', suspend: 'SUSPENDED', remove: 'ARCHIVED',
};

export async function moderateProduct(adminId: number, productId: number, action: ModerationAction, note?: string) {
  if ((action === 'reject' || action === 'request_corrections' || action === 'suspend' || action === 'remove') && !note?.trim()) {
    throw createError(400, 'REASON_REQUIRED', 'A reason is required so the vendor knows what to fix.');
  }
  const result = await withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
    const from = product.status;

    if (action === 'feature' || action === 'unfeature') {
      const updated = await tx.product.update({ where: { id: productId }, data: { is_featured: action === 'feature' } });
      await tx.productStatusHistory.create({
        data: withTenantId({ product_id: productId, from_status: from as never, to_status: from as never, changed_by: adminId, note: `${action === 'feature' ? 'Featured' : 'Unfeatured'} by admin${note ? `: ${note}` : ''}` }),
      });
      return { product: updated, from, to: from };
    }

    let to = ACTION_TARGET[action];
    if (action === 'restore') {
      const lastLive = await tx.productStatusHistory.findFirst({
        where: { product_id: productId, to_status: { in: ['ACTIVE', 'PUBLISHED', 'APPROVED'] as never[] } },
        orderBy: { created_at: 'desc' },
      });
      to = (lastLive?.to_status as string | undefined) ?? 'DRAFT';
    }
    if (!to) throw createError(400, 'INVALID_ACTION', `Unknown moderation action ${action}`);
    if (from !== to && !canTransitionStatus(from, to)) {
      throw createError(400, 'INVALID_TRANSITION', `A product in state ${from} cannot move to ${to}.`);
    }
    const updated = await tx.product.update({
      where: { id: productId },
      data: { status: to as never, ...(to === 'ACTIVE' ? { published_at: new Date() } : {}) },
    });
    await tx.productStatusHistory.create({
      data: withTenantId({ product_id: productId, from_status: from as never, to_status: to as never, changed_by: adminId, note: note ?? `Admin action: ${action}` }),
    });
    return { product: updated, from, to };
  });

  invalidateCatalogCaches(productId);
  // Moderation decides whether a listing is publicly visible at all, so the
  // website AI's knowledge must follow immediately: approving publishes it,
  // suspending/rejecting withdraws it from every answer.
  void notifyWebsiteContentChanged({
    entityType: 'PRODUCT',
    entityId: productId,
    action: ['approve', 'publish'].includes(action) ? 'UPSERT' : 'UNPUBLISH',
    tenantId: getCurrentTenantId(),
  }).catch(() => undefined);
  await recordAdminAudit(adminId, `product_moderation_${action}`, 'product', productId, { from: result.from, to: result.to, note });
  const titles: Record<ModerationAction, string> = {
    approve: 'Product approved', publish: 'Product published', reject: 'Product rejected',
    request_corrections: 'Corrections requested for your product', suspend: 'Product suspended',
    restore: 'Product restored', feature: 'Product featured ⭐', unfeature: 'Product unfeatured', remove: 'Product removed',
  };
  void notify(result.product.vendor_id, {
    type: 'SYSTEM' as never,
    title: titles[action],
    body: `"${result.product.name}" — ${note ?? titles[action]}`,
    data: { productId, action, eventKey: `product-moderation:${productId}:${action}:${Date.now()}` },
  }).catch(() => undefined);
  return result;
}

export async function vendorListingHistory(adminId: number, vendorId: number) {
  await recordAdminAudit(adminId, 'product_vendor_history_view', 'user', vendorId, {});
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const products = await tx.product.findMany({
      where: { vendor_id: vendorId }, orderBy: { created_at: 'desc' }, take: 100,
      select: { id: true, name: true, status: true, created_at: true },
    });
    const history = products.length ? await tx.productStatusHistory.findMany({
      where: { product_id: { in: products.map((p) => p.id) } }, orderBy: { created_at: 'desc' }, take: 200,
    }) : [];
    return { products, history };
  });
}

// --- Category attribute definitions (Super Admin) ---
export async function upsertCategoryAttribute(adminId: number, input: {
  id?: number; categoryId: number; name: string; fieldType?: string; unit?: string;
  options?: string[]; isRequired?: boolean; isSearchable?: boolean; isFilterable?: boolean;
  sortOrder?: number; helpText?: string;
}) {
  const result = await withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const category = await tx.productCategory.findUnique({ where: { id: input.categoryId } });
    if (!category) throw createError(400, 'INVALID_CATEGORY', 'Category does not exist');
    const data = {
      category_id: input.categoryId, name: input.name.trim(), field_type: input.fieldType ?? 'text',
      unit: input.unit ?? null, options: (input.options ?? null) as Prisma.InputJsonValue,
      is_required: input.isRequired ?? false, is_searchable: input.isSearchable ?? true,
      is_filterable: input.isFilterable ?? true, sort_order: input.sortOrder ?? 0, help_text: input.helpText ?? null,
    };
    if (input.id) return tx.categoryAttributeDefinition.update({ where: { id: input.id }, data });
    return tx.categoryAttributeDefinition.upsert({
      where: { category_id_name: { category_id: input.categoryId, name: input.name.trim() } },
      update: data, create: withTenantId(data),
    });
  });
  await recordAdminAudit(adminId, 'category_attribute_upsert', 'category_attribute_definition', result.id, { categoryId: input.categoryId, name: input.name });
  return result;
}

export async function deleteCategoryAttribute(adminId: number, id: number) {
  await withFreshTenantContext(catalogPlatformContext(), (tx) => tx.categoryAttributeDefinition.delete({ where: { id } }));
  await recordAdminAudit(adminId, 'category_attribute_delete', 'category_attribute_definition', id, {});
  return { deleted: true };
}

// --- Posting limits (PlatformSetting) ---
export async function updatePostingLimits(adminId: number, patch: Partial<PostingLimits>) {
  const current = await getPostingLimits();
  const next: PostingLimits = { ...DEFAULT_POSTING_LIMITS, ...current, ...patch };
  await withFreshTenantContext(catalogPlatformContext(), (tx) =>
    tx.platformSetting.upsert({
      where: { key: 'product_posting_limits' },
      update: { value: next as unknown as Prisma.InputJsonValue, updated_by: adminId },
      create: { key: 'product_posting_limits', value: next as unknown as Prisma.InputJsonValue, category: 'products', updated_by: adminId },
    }));
  await recordAdminAudit(adminId, 'product_posting_limits_update', 'platform_setting', null, { patch });
  return next;
}

// --- Promotion request decisions ---
export async function listAdminPromotionRequests(status?: string) {
  return withFreshTenantContext(catalogPlatformContext(), (tx) =>
    tx.productPromotionRequest.findMany({
      where: status ? { status } : {}, orderBy: { created_at: 'asc' }, take: 100,
      include: { product: { select: { id: true, name: true, status: true } } },
    }));
}

export async function decidePromotionRequest(adminId: number, requestId: number, approve: boolean, note?: string) {
  const result = await withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const request = await tx.productPromotionRequest.findUnique({ where: { id: requestId } });
    if (!request) throw createError(404, 'NOT_FOUND', 'Promotion request not found');
    if (request.status !== 'PENDING') throw createError(400, 'ALREADY_DECIDED', 'This request has already been decided.');
    const updated = await tx.productPromotionRequest.update({
      where: { id: requestId },
      data: { status: approve ? 'APPROVED' : 'REJECTED', decision_note: note ?? null, reviewed_by: adminId, reviewed_at: new Date() },
    });
    // Approved FEATURED requests take effect immediately. FLASH_SALE and
    // SPONSORED approvals are fulfilled in the existing flash-sale /
    // monetization systems (linked from the admin UI) — no parallel system.
    if (approve && request.kind === 'FEATURED') {
      await tx.product.update({ where: { id: request.product_id }, data: { is_featured: true } });
    }
    return updated;
  });
  invalidateCatalogCaches(result.product_id);
  await recordAdminAudit(adminId, `product_promotion_${approve ? 'approve' : 'reject'}`, 'product_promotion_request', requestId, { note });
  void notify(result.vendor_id, {
    type: 'SYSTEM' as never,
    title: approve ? 'Promotion request approved' : 'Promotion request declined',
    body: note ?? `Your ${result.kind} request was ${approve ? 'approved' : 'declined'}.`,
    data: { productId: result.product_id, eventKey: `promotion-decision:${requestId}` },
  }).catch(() => undefined);
  return result;
}

/** Replace the sample owner without rebuilding the product or its stable ID.
 * Promotion is an explicit admin decision; demo provenance remains auditable.
 * The target must be a real, verified vendor in the product's tenant.
 */
export async function replaceDemoVendor(adminId: number, productId: number, vendorId: number, note: string) {
  if (!note?.trim()) throw createError(400, 'REASON_REQUIRED', 'Record the vendor verification and replacement reason');
  const result = await withFreshTenantContext(catalogPlatformContext(), async tx => {
    const product = await tx.product.findUnique({ where: { id: productId }, include: { demo_metadata: true } });
    if (!product?.is_demo || !product.demo_metadata) throw createError(404, 'DEMO_PRODUCT_NOT_FOUND', 'Imported demo product not found');
    if (product.demo_metadata.promoted_at) throw createError(409, 'ALREADY_PROMOTED', 'This demo product already has a replacement vendor');
    const vendor = await tx.user.findUnique({ where: { id: vendorId }, include: { vendor_profile: true, role: true } });
    if (!vendor || vendor.role.name !== 'VENDOR' || vendor.is_demo || !vendor.vendor_profile || !vendor.vendor_profile.is_verified || vendor.vendor_profile.is_demo || vendor.tenant_id !== product.tenant_id || vendor.account_status !== 'ACTIVE') {
      throw createError(422, 'REAL_VERIFIED_VENDOR_REQUIRED', 'Choose an active, verified, non-demo vendor in this marketplace tenant');
    }
    const updated = await tx.product.update({ where: { id: productId }, data: { vendor_id: vendorId, status: 'PENDING_REVIEW' } });
    await tx.productDemo.update({ where: { product_id: productId }, data: { promoted_at: new Date(), promoted_by: adminId } });
    await tx.productStatusHistory.create({ data: withTenantId({ product_id: productId, from_status: product.status, to_status: 'PENDING_REVIEW', changed_by: adminId, note: `Demo vendor ${product.vendor_id} replaced by ${vendorId}: ${note}` }) });
    return { product: updated, previousVendorId: product.vendor_id, vendorId };
  });
  await recordAdminAudit(adminId, 'demo_vendor_replaced', 'product', productId, { previousVendorId: result.previousVendorId, vendorId, note });
  invalidateCatalogCaches(productId);
  return result;
}
