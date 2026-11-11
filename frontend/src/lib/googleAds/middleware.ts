import type { Middleware } from '@reduxjs/toolkit';
import { trackGoogleAdsEvent } from './tag';

/** Redux middleware (not a reducer side effect) for genuine cart additions. */
export const googleAdsMiddleware: Middleware = () => (next) => (action) => {
  const result = next(action);
  if (action && typeof action === 'object' && 'type' in action && action.type === 'cart/addToCart' && 'payload' in action) {
    const item = action.payload as {
      productId: number; name: string; vendorId: number; price: number; quantity?: number;
      currency?: string; category?: string; productType?: string;
    };
    const quantity = Math.max(1, Math.trunc(item.quantity || 1));
    const currency = typeof item.currency === 'string' && /^[A-Z]{3}$/.test(item.currency) ? item.currency : undefined;
    trackGoogleAdsEvent('add_to_cart', {
      ...(currency ? { value: item.price * quantity, currency } : {}),
      items: [{ item_id: String(item.productId), item_name: item.name, item_category: item.category,
        price: item.price, quantity, vendor_id: String(item.vendorId), purchase_type: item.productType }],
    });
  }
  return result;
};
