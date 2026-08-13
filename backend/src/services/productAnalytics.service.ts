/**
 * WMPC Product Analytics — aggregation writer.
 *
 * Completes the previously writer-less `product_analytics` table. The
 * authoritative commerce flows call `incrementProductAnalytics` inside their
 * existing tenant-scoped transactions:
 *   - storefront.recordProductView → { views: 1 }
 *   - order.service.createOrder  → { purchases: qty, revenue: lineTotal }
 * (add_to_cart increments plug in at the cart write path the same way.)
 *
 * Best-effort by design: analytics must never break a page render or an
 * order. The write happens on the caller's tx, so it inherits the caller's
 * GUC/tenant scope — no new context spans, no census changes.
 */
import { withTenantId } from '../config/database.js';

export interface ProductAnalyticsPatch {
  views?: number;
  addToCart?: number;
  purchases?: number;
  revenue?: number;
}

export async function incrementProductAnalytics(
  tx: { productAnalytics: { upsert: (args: any) => Promise<unknown> } },
  productId: number,
  patch: ProductAnalyticsPatch
): Promise<void> {
  try {
    await tx.productAnalytics.upsert({
      where: { product_id: productId },
      create: withTenantId({
        product_id: productId,
        views: patch.views ?? 0,
        add_to_cart: patch.addToCart ?? 0,
        purchases: patch.purchases ?? 0,
        revenue: patch.revenue ?? 0,
      }),
      update: {
        ...(patch.views ? { views: { increment: patch.views } } : {}),
        ...(patch.addToCart ? { add_to_cart: { increment: patch.addToCart } } : {}),
        ...(patch.purchases ? { purchases: { increment: patch.purchases } } : {}),
        ...(patch.revenue ? { revenue: { increment: patch.revenue } } : {}),
      },
    });
  } catch {
    // Analytics aggregation is best-effort; never break the commerce flow.
  }
}
