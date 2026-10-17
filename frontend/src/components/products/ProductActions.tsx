'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import type { AppDispatch } from '@/store';
import { addToCart } from '@/store/cartSlice';
import { formatNaira } from '@/lib/constants';
import type { Product } from '@/types/product.types';

// ============================================================
// Product purchase actions — the ONE place "Add to cart" and "Buy now"
// are implemented.
//
// Every product surface (catalogue grid, search results, storefront, vendor
// store, animal listings, wishlist, product recommendations, the product
// detail page and store-builder product tiles) renders these controls from
// this component so buying behaviour cannot drift between pages:
//
//   • Add to cart dispatches the SAME Redux cart action the cart page reads.
//   • Buy now adds the item and hands over to the existing /checkout flow —
//     it never creates an order directly (server-authoritative pricing,
//     idempotency keys, address + shipping-zone validation all stay intact).
//   • Both actions respect stock: an out-of-stock product is never carted.
//   • Accessible names are unique per product, so a grid of cards exposes
//     "Add to cart — <product>" instead of dozens of identical buttons.
// ============================================================

/** The subset of a product these actions need. Accepts a full `Product`, the
 *  slimmer shapes returned by discovery/recommendation endpoints and the
 *  public shared-wishlist projection. */
export interface PurchasableProduct {
  id: number;
  name: string;
  price: string | number;
  slug?: string;
  vendor_id?: number;
  currency?: string;
  stock?: number | null;
  images?: unknown;
  flash_sale?: { price: number; ends_at: string; stock_remaining: number | null } | null;
  display_price?: number | null;
  vendor?: { vendor_profile?: { business_name?: string | null; is_verified?: boolean } | null } | null;
}

export type ProductActionsLayout = 'card' | 'inline' | 'detail';

type CartPayload = Parameters<typeof addToCart>[0];

/** Effective unit price: flash-sale display price when present (exactly what
 *  checkout charges), otherwise the regular price. */
export function productUnitPrice(product: PurchasableProduct): number {
  const raw = Number(product.display_price ?? product.price);
  return Number.isFinite(raw) ? raw : 0;
}

/** Number|null stock reading. `null` = unknown (treated as available). */
export function productStock(product: PurchasableProduct): number | null {
  if (product.stock === undefined || product.stock === null) return null;
  const stock = Number(product.stock);
  return Number.isFinite(stock) ? stock : null;
}

/**
 * The exact cart line for a product. Exported so deep-link flows (a builder
 * tile's "Buy now" landing on /products/:id?buy=1) add the same payload the
 * buttons do. Quantities are clamped to [1, stock] by the cart reducer too.
 */
export function toCartPayload(product: PurchasableProduct, quantity = 1): CartPayload {
  const images = (product.images as { images?: string[] } | null)?.images ?? [];
  return {
    productId: product.id,
    vendorId: Number(product.vendor_id) || 0,
    vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor',
    name: product.name,
    slug: product.slug,
    price: productUnitPrice(product),
    image: images[0],
    maxStock: productStock(product) ?? undefined,
    quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
  };
}

interface ProductActionsProps {
  product: PurchasableProduct;
  /** Quantity to add. Buy now totals use this too. Defaults to 1. */
  quantity?: number;
  /** `card` = stacked compact buttons (grids), `inline` = side-by-side row,
   *  `detail` = the full-size product page pair. */
  layout?: ProductActionsLayout;
  showAddToCart?: boolean;
  showBuyNow?: boolean;
  /** Override the Buy now label without its price suffix. */
  buyNowLabel?: string;
  className?: string;
  /** Called after the item lands in the cart (analytics hooks). */
  onAdded?: () => void;
}

const buttonBase =
  'inline-flex items-center justify-center rounded-lg font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const layoutClasses: Record<ProductActionsLayout, { wrapper: string; button: string }> = {
  card: {
    wrapper: 'flex w-full flex-col gap-1.5',
    button: `${buttonBase} w-full px-2.5 py-2 text-[11px] leading-4`,
  },
  inline: {
    wrapper: 'flex w-full flex-wrap items-center gap-2',
    button: `${buttonBase} flex-1 whitespace-nowrap px-3 py-2 text-xs`,
  },
  detail: {
    wrapper: 'flex flex-wrap items-center gap-3',
    button: `${buttonBase} px-5 py-2.5 text-sm`,
  },
};

const variantClasses = {
  add: 'border border-slate-300 bg-white text-slate-700 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700',
  buy: 'bg-primary-700 text-white hover:bg-primary-700',
};

export default function ProductActions({
  product,
  quantity = 1,
  layout = 'card',
  showAddToCart = true,
  showBuyNow = true,
  buyNowLabel,
  className = '',
  onAdded,
}: ProductActionsProps) {
  const dispatch = useDispatch<AppDispatch>();
  const router = useRouter();

  const stock = productStock(product);
  const outOfStock = stock !== null && stock <= 0;
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const total = productUnitPrice(product) * qty;

  const add = useCallback(
    (goToCheckout: boolean) => {
      if (outOfStock) {
        toast.error('This product is out of stock');
        return;
      }
      dispatch(addToCart(toCartPayload(product, quantity)));
      onAdded?.();
      if (goToCheckout) {
        toast.success('Added to cart — opening checkout');
        router.push('/checkout');
      } else {
        toast.success('Added to cart');
      }
    },
    [dispatch, onAdded, outOfStock, product, quantity, router]
  );

  if (!showAddToCart && !showBuyNow) return null;

  const { wrapper, button } = layoutClasses[layout];
  const buyLabel = `${buyNowLabel ?? 'Buy now'}${layout === 'card' ? '' : ` · ${formatNaira(total)}`}`;
  // Grids repeat these controls once per card, so their accessible names carry
  // the product name. The product page keeps plain labels: there is exactly
  // one buy box there, and the visible copy is the label.
  const scoped = layout !== 'detail';
  const addAria = scoped
    ? outOfStock
      ? `Out of stock — ${product.name}`
      : `Add to cart — ${product.name}`
    : undefined;
  // The accessible name must start with the visible label (WCAG 2.5.3).
  const buyAria = scoped ? `${buyNowLabel ?? 'Buy now'} — ${product.name}` : undefined;

  return (
    <div className={`${wrapper} ${className}`.trim()}>
      {showAddToCart && (
        <button
          type="button"
          onClick={() => add(false)}
          disabled={outOfStock}
          aria-label={addAria}
          className={`${button} ${variantClasses.add}`}
        >
          {outOfStock ? 'Out of stock' : 'Add to cart'}
        </button>
      )}
      {showBuyNow && (
        <button
          type="button"
          onClick={() => add(true)}
          disabled={outOfStock}
          aria-label={buyAria}
          className={`${button} ${variantClasses.buy}`}
        >
          {buyLabel}
        </button>
      )}
    </div>
  );
}
