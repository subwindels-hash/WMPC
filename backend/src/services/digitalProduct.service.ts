import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 35 (2026-08-12) — Digital products / creator read posture.
// verifyLicense is a by-key lookup (the license key is the credential,
// unique across the mall). listMyDigitalProducts is the vendor's OWN
// catalog; myLibrary is the buyer's OWN access rows — both served to
// header-less clients via record-derived tenant (module-12 doctrine).
// grantAccessForOrder stays unwrapped (fulfillment writer called from
// payment/order settlement; grantAccess is already ambient-wrapped).
// ------------------------------------------------------------------
export function digitalProductPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'digitalProduct.public',
    requestId: undefined,
  };
}

export function digitalProductUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'digitalProduct.user',
    requestId: undefined,
  };
}

export async function resolveDigitalProductUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 9 — Digital creator product module (Step 101)
// A digital product is a 1:1 extension of Product (inherits pricing/media/
// search/orders/wallet). Secure downloads + license keys + access grants.
// ============================================================

/** Generate a license key (XXXX-XXXX-XXXX-XXXX). Pure (unit-tested shape). */
export function generateLicenseKey(prefix = 'WMPC'): string {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${seg()}-${seg()}-${seg()}-${seg()}`;
}

/**
 * A license key may be claimed for assignment only while AVAILABLE.
 * Pure (unit-tested) — the guard behind the conditional assignment claim.
 */
export function licenseClaimable(status: string): boolean {
  return status === 'AVAILABLE';
}

/**
 * A download is allowed while under the per-access cap.
 * Pure (unit-tested) — null max = unlimited.
 */
export function downloadAllowed(used: number, max: number | null): boolean {
  if (max === null) return true;
  return used < max;
}

/** Verify a license key format + DB assignment. */
export async function verifyLicense(userId: number, key: string) {
  // Module 35 — by-key lookup (the license key is the credential).
  return withTenantContext(digitalProductPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const license = await prisma.licenseKey.findUnique({ where: { key: key.trim().toUpperCase() } });
    if (!license) throw createError(404, 'LICENSE_NOT_FOUND', 'License key not found');
    if (license.status === 'REVOKED') throw createError(400, 'LICENSE_REVOKED', 'License has been revoked');
    if (license.assigned_to_user_id && license.assigned_to_user_id !== userId) {
      throw createError(403, 'LICENSE_NOT_YOURS', 'License assigned to another user');
    }
    return license;
  });
}

// ---- Vendor: create / manage digital products ----

export async function createDigitalProduct(
  vendorId: number,
  input: { productId: number; fileUrl: string; fileSizeBytes?: number; contentType?: string; version?: string; licenseEnabled?: boolean; expiryDays?: number; maxDownloads?: number }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only add digital content to your own products');
  }
  const existing = await prisma.digitalProduct.findUnique({ where: { product_id: input.productId } });
  if (existing) throw createError(409, 'DIGITAL_EXISTS', 'This product already has digital content');
  return prisma.digitalProduct.create({
    data: withTenantId({
      product_id: input.productId,
      file_url: input.fileUrl,
      file_size_bytes: input.fileSizeBytes,
      content_type: input.contentType,
      version: input.version,
      license_enabled: input.licenseEnabled ?? false,
      expiry_days: input.expiryDays,
      max_downloads: input.maxDownloads,
    }),
  });
  });}

export async function listMyDigitalProducts(vendorId: number) {
  // Module 35 — the vendor's OWN digital catalog under the vendor's OWN tenant.
  return withTenantContext(digitalProductUserContext(await resolveDigitalProductUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.digitalProduct.findMany({
      where: { product: { vendor_id: vendorId } },
      include: { product: { select: { id: true, name: true, price: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

/** Mint a batch of license keys for a digital product (vendor). */
export async function mintLicenseKeys(vendorId: number, productId: number, count: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const dp = await prisma.digitalProduct.findUnique({ where: { product_id: productId }, include: { product: true } });
  if (!dp || dp.product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your digital product');
  if (dp.managed_licensing) throw createError(409, 'MANAGED_LICENSE', 'Issued at settlement only');
  if (!dp.license_enabled) throw createError(400, 'LICENSES_DISABLED', 'License keys are disabled for this product');
  const n = Math.min(500, Math.max(1, Math.floor(count)));
  const keys: string[] = [];
  for (let i = 0; i < n; i++) {
    let key = generateLicenseKey();
    // ensure uniqueness
    while (await prisma.licenseKey.findUnique({ where: { key } })) key = generateLicenseKey();
    keys.push(key);
  }
  await prisma.licenseKey.createMany({ data: keys.map((key) => ({ tenant_id: dp.tenant_id, digital_product_id: dp.id, key })) });
  return { minted: keys.length, keys };
  });}

// ---- Access grants + secure download ----

/**
 * Grant a user access to a digital product (called on digital order payment).
 * Idempotent per (user, product). Assigns a license key if enabled.
 */
export async function grantAccess(userId: number, digitalProductId: number, orderId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const dp = await prisma.digitalProduct.findUnique({ where: { id: digitalProductId } });
  if (!dp) throw createError(404, 'NOT_FOUND', 'Digital product not found');

  if (dp.managed_licensing) throw createError(409, 'MANAGED_LICENSE', 'Issued at settlement only');
  const existing = await prisma.digitalAccess.findUnique({ where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } } });
  if (existing) return existing;

  let licenseKey: string | undefined;
  if (dp.license_enabled) {
    // Deep Batch 2 (Session 9): claim an AVAILABLE key with a conditional
    // updateMany — the previous findFirst-then-update could assign the SAME
    // key to two users under concurrent grants (license double-assignment).
    // On a lost claim, try the next available key; if none remain, mint one
    // on demand. Each key is assigned to exactly one user.
    for (let attempt = 0; attempt < 5; attempt++) {
      const available = await prisma.licenseKey.findFirst({ where: { digital_product_id: digitalProductId, status: 'AVAILABLE' } });
      if (!available) break;
      const claimed = await prisma.licenseKey.updateMany({
        where: { id: available.id, status: 'AVAILABLE' },
        data: { status: 'ASSIGNED', assigned_to_user_id: userId },
      });
      if (claimed.count > 0) {
        licenseKey = available.key ?? undefined;
        break;
      }
    }
    if (!licenseKey) {
      licenseKey = generateLicenseKey();
      await prisma.licenseKey.create({ data: withTenantId({ digital_product_id: digitalProductId, key: licenseKey, status: 'ASSIGNED', assigned_to_user_id: userId }) });
    }
  }

  const expiresAt = dp.expiry_days ? new Date(Date.now() + dp.expiry_days * 24 * 60 * 60 * 1000) : null;
  try {
    return await prisma.digitalAccess.create({
    data: withTenantId({ user_id: userId, digital_product_id: digitalProductId, granted_by_order_id: orderId, expires_at: expiresAt, license_key: licenseKey }),
    });
  } catch (err) {
    // Deep Batch 2: concurrent grants race the unique (user, product) row —
    // P2002 means a parallel grant won; return the winner's access instead of
    // surfacing a 500.
    if ((err as { code?: string }).code === 'P2002') {
      return prisma.digitalAccess.findUniqueOrThrow({
        where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
      });
    }
    throw err;
  }
  });}

/** Grant digital access for every digital item in a paid order. Best-effort. */
export async function grantAccessForOrder(orderId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. Previously the ORDER read used the base client — under FORCE
  // RLS a NULL-GUC read returns zero rows, so digital access was silently
  // never granted after wallet checkout (spec §31 matrix regression test).
  // Per-item grantAccess reuses the outer tx (ALS-scoped) — no nested tx.
  return withTenantContext(getServiceContext('digitalProduct.service'), async (dbtx) => {
  const prisma = dbtx;
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { granted: 0 };
  // Accepted contracts remain managed even if a seller later changes the catalog.
  const managed = new Set<number>();
  if (order.managed_units) {
    const lines = await prisma.licenseLine.findMany({ where: { order_id: order.id } });
    if (lines.reduce((sum, l) => sum + l.units, 0) !== order.managed_units) {
      throw createError(409, 'LICENSE_SCOPE', 'Incomplete license contract');
    }
    for (const line of lines) managed.add(line.order_item_id);
  }
  let granted = 0;
  for (const item of order.items) {
    if (managed.has(item.id)) continue;
    const dp = await prisma.digitalProduct.findUnique({ where: { product_id: item.product_id } });
    if (!dp || dp.managed_licensing) continue;
    try {
      await grantAccess(order.customer_id, dp.id, orderId);
      granted++;
      // Notify the buyer with their download link.
      const { notify } = await import('./notification.service.js');
      await notify(order.customer_id, {
        type: 'ORDER',
        title: 'Your digital purchase is ready 📥',
        body: `Access granted. Download from your library.`,
        data: { digitalProductId: dp.id },
      });
    } catch { /* best-effort */ }
  }
  return { granted };
  });}

/** List a user's digital library (access rows). */
export async function myLibrary(userId: number) {
  // Module 35 — the buyer's OWN library under the buyer's OWN tenant.
  return withTenantContext(digitalProductUserContext(await resolveDigitalProductUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.digitalAccess.findMany({
      where: { user_id: userId, revoked: false, digital_product: { managed_licensing: false } },
      include: { digital_product: { select: { id:true, content_type:true, max_downloads:true, product: { select: { id: true, name: true, images: true } } } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

/**
 * Resolve a secure download for a user's access. Enforces expiry + download cap,
 * increments counters, and returns the file URL (signed/expiring in prod; here
 * the stored URL). Throws if access is revoked/expired/exhausted.
 */
export async function resolveDownload(userId: number, digitalProductId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const access = await prisma.digitalAccess.findUnique({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
    include: { digital_product: true },
  });
  if (!access) throw createError(403, 'NO_ACCESS', 'You do not have access to this product');
  if (access.digital_product.managed_licensing) throw createError(409,'MANAGED_LICENSE','Download this product from My Licenses');
  if (access.revoked) throw createError(403, 'ACCESS_REVOKED', 'Access revoked');
  if (access.expires_at && access.expires_at < new Date()) throw createError(403, 'ACCESS_EXPIRED', 'Access expired');
  const maxDownloads = access.digital_product.max_downloads;

  // Deep Batch 2 (Session 9): claim the download slot with a guarded
  // conditional updateMany — the previous check-then-unconditional-increment
  // let concurrent downloads exceed max_downloads. A lost race (count 0)
  // means the cap was reached; the download is rejected with the coded error.
  if (maxDownloads !== null) {
    const claimed = await prisma.digitalAccess.updateMany({
      where: { id: access.id, downloads_used: { lt: maxDownloads } },
      data: { downloads_used: { increment: 1 } },
    });
    if (claimed.count === 0) throw createError(403, 'DOWNLOAD_LIMIT', 'Download limit reached');
  } else {
    await prisma.digitalAccess.update({ where: { id: access.id }, data: { downloads_used: { increment: 1 } } });
  }
  await prisma.digitalProduct.update({ where: { id: digitalProductId }, data: { download_count: { increment: 1 } } });

  const refreshed = await prisma.digitalAccess.findUniqueOrThrow({ where: { id: access.id } });
  return {
    fileUrl: access.digital_product.file_url,
    contentType: access.digital_product.content_type,
    licenseKey: access.license_key,
    downloadsRemaining: maxDownloads !== null ? Math.max(0, maxDownloads - refreshed.downloads_used) : null,
  };
  });}
