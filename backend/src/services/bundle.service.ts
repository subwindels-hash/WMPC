import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordListingPrice, normalizeCurrency, getPricingConfig } from './listingPricing.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Session 8 — Product bundles / groups (Step 94). The documented home for
// bundles (Step 129 v4.9 references this as the existing bundle system).

function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}


// ------------------------------------------------------------------
// Module 24 — product bundles are PUBLIC product-facing data (shown on
// the storefront/search/product pages across the whole mall): the
// listing runs under the explicit SUPER_ADMIN context (constructed
// directly — the ambient request context always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function bundlePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'bundle.public',
    requestId: undefined,
  };
}

export async function listBundles(opts: { vendorId?: number; activeOnly?: boolean } = {}) {
  // Module 24 — public cross-tenant bundle listing (storefront surface).
  return withTenantContext(bundlePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const where: Record<string, unknown> = {};
    if (opts.vendorId) where.vendor_id = opts.vendorId;
    if (opts.activeOnly) where.is_active = true;
    return prisma.productBundle.findMany({
      where,
      include: { items: { include: { product: { select: { id: true, name: true, price: true, images: true } } } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

export async function createBundle(
  vendorId: number,
  input: { name: string; description?: string; bundlePrice: number; currency?: string; items: Array<{ productId: number; quantity?: number }> }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('bundle.service'), async (dbtx) => {
  const prisma = dbtx;

  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const vendor = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: vendorId, role: { name: 'VENDOR' } } }),
  );
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can create bundles');
  if (!input.items?.length) throw createError(400, 'INVALID_INPUT', 'A bundle needs at least one item');
  if (!Number.isFinite(input.bundlePrice) || input.bundlePrice <= 0) throw createError(400, 'INVALID_PRICE', 'Bundle price must be positive');

  // Verify ownership of every product.
  for (const it of input.items) {
    const p = await prisma.product.findUnique({ where: { id: it.productId } });
    if (!p || p.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only bundle your own products');
  }

  const slug = `${slugify(input.name) || 'bundle'}-${Date.now().toString(36)}`;
  const bundle = await prisma.productBundle.create({
    data: withTenantId({
      vendor_id: vendorId,
      name: input.name,
      slug,
      description: input.description,
      bundle_price: input.bundlePrice,
      currency: input.currency ? normalizeCurrency(input.currency) : (await getPricingConfig()).defaultCurrency,
      items: {
        create: input.items.map((it) => withTenantId({ product_id: it.productId, quantity: Math.max(1, it.quantity ?? 1) }) as any),
      },
    }),
    include: { items: true },
  });
  await recordListingPrice(prisma, {
    entityType: 'BUNDLE',
    entityId: bundle.id,
    amount: bundle.bundle_price,
    currency: bundle.currency,
    actorId: vendorId,
    reason: 'bundle.created',
  });
  return bundle;
  });}

/** Bundle savings vs buying items individually. Pure (unit-tested). */
export function bundleSavings(itemsTotal: number, bundlePrice: number): number {
  return Math.max(0, Math.round((itemsTotal - bundlePrice) * 100) / 100);
}

/** Sum item prices from a bundle (with quantities). */
export function itemsTotal(items: Array<{ quantity: number; product: { price: unknown } }>): number {
  return items.reduce((sum, it) => sum + Number(it.product.price) * it.quantity, 0);
}
