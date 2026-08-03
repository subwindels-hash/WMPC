import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

/** Verify a license key format + DB assignment. */
export async function verifyLicense(userId: number, key: string) {
  const license = await prisma.licenseKey.findUnique({ where: { key: key.trim().toUpperCase() } });
  if (!license) throw createError(404, 'LICENSE_NOT_FOUND', 'License key not found');
  if (license.status === 'REVOKED') throw createError(400, 'LICENSE_REVOKED', 'License has been revoked');
  if (license.assigned_to_user_id && license.assigned_to_user_id !== userId) {
    throw createError(403, 'LICENSE_NOT_YOURS', 'License assigned to another user');
  }
  return license;
}

// ---- Vendor: create / manage digital products ----

export async function createDigitalProduct(
  vendorId: number,
  input: { productId: number; fileUrl: string; fileSizeBytes?: number; contentType?: string; version?: string; licenseEnabled?: boolean; expiryDays?: number; maxDownloads?: number }
) {
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only add digital content to your own products');
  }
  const existing = await prisma.digitalProduct.findUnique({ where: { product_id: input.productId } });
  if (existing) throw createError(409, 'DIGITAL_EXISTS', 'This product already has digital content');
  return prisma.digitalProduct.create({
    data: {
      product_id: input.productId,
      file_url: input.fileUrl,
      file_size_bytes: input.fileSizeBytes,
      content_type: input.contentType,
      version: input.version,
      license_enabled: input.licenseEnabled ?? false,
      expiry_days: input.expiryDays,
      max_downloads: input.maxDownloads,
    },
  });
}

export async function listMyDigitalProducts(vendorId: number) {
  return prisma.digitalProduct.findMany({
    where: { product: { vendor_id: vendorId } },
    include: { product: { select: { id: true, name: true, price: true } } },
    orderBy: { created_at: 'desc' },
  });
}

/** Mint a batch of license keys for a digital product (vendor). */
export async function mintLicenseKeys(vendorId: number, productId: number, count: number) {
  const dp = await prisma.digitalProduct.findUnique({ where: { product_id: productId }, include: { product: true } });
  if (!dp || dp.product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your digital product');
  if (!dp.license_enabled) throw createError(400, 'LICENSES_DISABLED', 'License keys are disabled for this product');
  const n = Math.min(500, Math.max(1, Math.floor(count)));
  const keys: string[] = [];
  for (let i = 0; i < n; i++) {
    let key = generateLicenseKey();
    // ensure uniqueness
    while (await prisma.licenseKey.findUnique({ where: { key } })) key = generateLicenseKey();
    keys.push(key);
  }
  await prisma.licenseKey.createMany({ data: keys.map((key) => ({ digital_product_id: dp.id, key })) });
  return { minted: keys.length, keys };
}

// ---- Access grants + secure download ----

/**
 * Grant a user access to a digital product (called on digital order payment).
 * Idempotent per (user, product). Assigns a license key if enabled.
 */
export async function grantAccess(userId: number, digitalProductId: number, orderId?: number) {
  const dp = await prisma.digitalProduct.findUnique({ where: { id: digitalProductId } });
  if (!dp) throw createError(404, 'NOT_FOUND', 'Digital product not found');

  const existing = await prisma.digitalAccess.findUnique({ where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } } });
  if (existing) return existing;

  let licenseKey: string | undefined;
  if (dp.license_enabled) {
    // Assign the next available key, or generate one on demand.
    const available = await prisma.licenseKey.findFirst({ where: { digital_product_id: digitalProductId, status: 'AVAILABLE' } });
    if (available) {
      licenseKey = available.key;
      await prisma.licenseKey.update({ where: { id: available.id }, data: { status: 'ASSIGNED', assigned_to_user_id: userId } });
    } else {
      licenseKey = generateLicenseKey();
      await prisma.licenseKey.create({ data: { digital_product_id: digitalProductId, key: licenseKey, status: 'ASSIGNED', assigned_to_user_id: userId } });
    }
  }

  const expiresAt = dp.expiry_days ? new Date(Date.now() + dp.expiry_days * 24 * 60 * 60 * 1000) : null;
  return prisma.digitalAccess.create({
    data: { user_id: userId, digital_product_id: digitalProductId, granted_by_order_id: orderId, expires_at: expiresAt, license_key: licenseKey },
  });
}

/** Grant digital access for every digital item in a paid order. Best-effort. */
export async function grantAccessForOrder(orderId: number) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { granted: 0 };
  let granted = 0;
  for (const item of order.items) {
    const dp = await prisma.digitalProduct.findUnique({ where: { product_id: item.product_id } });
    if (!dp) continue;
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
}

/** List a user's digital library (access rows). */
export async function myLibrary(userId: number) {
  return prisma.digitalAccess.findMany({
    where: { user_id: userId, revoked: false },
    include: { digital_product: { include: { product: { select: { id: true, name: true, images: true } } } } },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * Resolve a secure download for a user's access. Enforces expiry + download cap,
 * increments counters, and returns the file URL (signed/expiring in prod; here
 * the stored URL). Throws if access is revoked/expired/exhausted.
 */
export async function resolveDownload(userId: number, digitalProductId: number) {
  const access = await prisma.digitalAccess.findUnique({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
    include: { digital_product: true },
  });
  if (!access) throw createError(403, 'NO_ACCESS', 'You do not have access to this product');
  if (access.revoked) throw createError(403, 'ACCESS_REVOKED', 'Access revoked');
  if (access.expires_at && access.expires_at < new Date()) throw createError(403, 'ACCESS_EXPIRED', 'Access expired');
  if (access.digital_product.max_downloads !== null && access.downloads_used >= access.digital_product.max_downloads) {
    throw createError(403, 'DOWNLOAD_LIMIT', 'Download limit reached');
  }

  await prisma.$transaction([
    prisma.digitalAccess.update({ where: { id: access.id }, data: { downloads_used: { increment: 1 } } }),
    prisma.digitalProduct.update({ where: { id: digitalProductId }, data: { download_count: { increment: 1 } } }),
  ]);

  return {
    fileUrl: access.digital_product.file_url,
    contentType: access.digital_product.content_type,
    licenseKey: access.license_key,
    downloadsRemaining: access.digital_product.max_downloads !== null
      ? Math.max(0, access.digital_product.max_downloads - (access.downloads_used + 1))
      : null,
  };
}
