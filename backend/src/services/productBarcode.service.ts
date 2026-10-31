/**
 * Barcode lookup (Product Management Engine §13). Local catalogue first —
 * product_barcodes, product SKU, variation SKU/barcode (the same sources as
 * unified barcode search). An external provider is consulted ONLY when an
 * operator configures BARCODE_LOOKUP_API_URL/KEY; otherwise the response
 * says so plainly. Nothing is ever inferred or invented from the digits.
 */
import { withFreshTenantContext } from '../config/database.js';
import { catalogPlatformContext } from './storefront.service.js';
import { env } from '../config/env.js';

export function normalizeBarcode(code: string): string {
  return code.trim();
}

/** GS1 check-digit validation for EAN-13/EAN-8/UPC-A style codes. */
export function hasValidGs1CheckDigit(code: string): boolean {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  let sum = 0;
  digits.reverse().forEach((d, i) => { sum += d * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}

export async function lookupBarcode(rawCode: string) {
  const code = normalizeBarcode(rawCode);
  const local = await withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const [byBarcode, bySku, byVariation] = await Promise.all([
      tx.productBarcode.findFirst({
        where: { code },
        include: { product: { select: { id: true, name: true, vendor_id: true, status: true, price: true, currency: true, images: true } } },
      }),
      tx.product.findFirst({
        where: { sku: code },
        select: { id: true, name: true, vendor_id: true, status: true, price: true, currency: true, images: true },
      }),
      tx.productVariation.findFirst({
        where: { OR: [{ sku: code }, { barcode: code }] },
        include: { product: { select: { id: true, name: true, vendor_id: true, status: true, price: true, currency: true, images: true } } },
      }),
    ]);
    const product = byBarcode?.product ?? bySku ?? byVariation?.product ?? null;
    return product ? {
      productId: product.id, name: product.name, vendorId: product.vendor_id, status: product.status,
      price: product.price, currency: product.currency,
      image: ((product.images as { images?: string[] } | null)?.images ?? [])[0] ?? null,
      matchedVia: byBarcode ? 'barcode' : bySku ? 'sku' : 'variation',
      variation: byVariation ? { id: byVariation.id, name: byVariation.name } : null,
    } : null;
  });

  let external: unknown = null;
  const providerConfigured = Boolean(env.BARCODE_LOOKUP_API_URL);
  if (!local && providerConfigured) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL(env.BARCODE_LOOKUP_API_URL!);
      url.searchParams.set('barcode', code);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: env.BARCODE_LOOKUP_API_KEY ? { Authorization: `Bearer ${env.BARCODE_LOOKUP_API_KEY}` } : {},
      });
      if (res.ok) external = await res.json();
    } catch { external = null; } finally { clearTimeout(timer); }
  }

  return {
    code,
    validCheckDigit: /^\d+$/.test(code) ? hasValidGs1CheckDigit(code) : null,
    local,
    external,
    externalProviderConfigured: providerConfigured,
  };
}
