'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import type { AppDispatch } from '@/store';
import { addToCart } from '@/store/cartSlice';
import { UNAVAILABLE_LABEL } from '@/lib/money';
import { useMoney, useMoneySnapshot } from '@/lib/money/client';
import { formatLocalizedAmount, useLocalizedPrice } from '@/components/localization/LocalizationProvider';
import styles from '@/components/marketplace/marketplace.module.css';
import type { Product } from '@/types/product.types';
import type { SelectedOptions } from '@/types/store.types';
import {
  hasVariantOptions,
  optionsComplete,
  weightPremium,
  type VariantOptionsDef,
} from '@/lib/variantOptions';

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
  licenseRevisionId?: number;
  id: number;
  name: string;
  price: string | number;
  slug?: string;
  vendor_id?: number;
  currency?: string;
  product_type?: string;
  category?: { name?: string | null } | null;
  sale_price?: string | number | null;
  stock?: number | null;
  images?: unknown;
  flash_sale?: { price: number; ends_at: string; stock_remaining: number | null } | null;
  display_price?: number | null;
  /** Colour / size / weight options the vendor offers. */
  variant_options?: VariantOptionsDef | null;
  variations?: import('@/types/product.types').ProductVariation[];
  is_demo?: boolean;
  min_order_qty?: number;
  wholesale_price?: string | number | null;
  vendor?: { vendor_profile?: { business_name?: string | null; is_verified?: boolean } | null } | null;
}

export type ProductActionsLayout = 'card' | 'inline' | 'detail' | 'buybox';

type CartPayload = Parameters<typeof addToCart>[0];

/** Effective unit price: the flash-sale display price when one is live, otherwise
 *  the listing price. This is exactly what checkout charges for a base listing.
 *  A vendor `sale_price` is deliberately NOT used here: checkout never reads it
 *  for a base listing (variation sale prices are honoured), so showing it would
 *  quote a price the customer is not charged. */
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
/**
 * The unit price checkout will charge for a line. Mirrors order.service:
 * the bulk (wholesale) price applies only to a base listing with no variant
 * chosen, and only once the quantity reaches the minimum order quantity.
 * Variant prices and the chosen option's weight premium are added on top.
 */
export function lineUnitPrice(product: PurchasableProduct, quantity: number, options?: SelectedOptions): number {
  const variation = product.variations?.find(v => v.id === options?.variationId);
  const premium = weightPremium(product.variant_options, options);
  if (variation) return Number(variation.sale_price ?? variation.regular_price ?? (productUnitPrice(product) + Number(variation.price_adjustment)));
  const min = product.min_order_qty ?? 1;
  if (product.wholesale_price && Math.max(1, Math.floor(Number(quantity) || 1)) >= min) return Number(product.wholesale_price) + premium;
  return productUnitPrice(product) + premium;
}

export function toCartPayload(
  product: PurchasableProduct,
  quantity = 1,
  options?: SelectedOptions,
): CartPayload {
  const images = (product.images as { images?: string[] } | null)?.images ?? [];
  const chosen = options && Object.keys(options).length > 0 ? options : undefined;
  const variation = product.variations?.find(v => v.id === chosen?.variationId);
  return {
    productId: product.id,
    licenseRevisionId: product.licenseRevisionId,
    vendorId: Number(product.vendor_id) || 0,
    vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor',
    name: product.name,
    slug: product.slug,
    price: lineUnitPrice(product, quantity, options),
    image: variation?.image_url || images[0],
    maxStock: variation?.stock ?? productStock(product) ?? undefined,
    quantity: Math.max(product.min_order_qty ?? 1, Math.floor(Number(quantity) || 1)),
    isDemo: product.is_demo, minOrderQty: product.min_order_qty,
    currency: typeof product.currency === 'string' ? product.currency.toUpperCase() : undefined,
    category: product.category?.name || product.product_type,
    productType: product.product_type,
    ...(chosen ? { options: chosen } : {}),
  };
}

interface ProductActionsProps {
  product: PurchasableProduct;
  /** Quantity to add. Buy now totals use this too. Defaults to 1. */
  quantity?: number;
  /** `card` = stacked compact buttons (grids), `inline` = side-by-side row,
   *  `detail` = the full-size product page pair, `buybox` = the stacked
   *  full-width pair used by the product page buy box. */
  layout?: ProductActionsLayout;
  showAddToCart?: boolean;
  showBuyNow?: boolean;
  /** Override the Buy now label without its price suffix. */
  buyNowLabel?: string;
  className?: string;
  /** Called after the item lands in the cart (analytics hooks). */
  onAdded?: () => void;
  /** Colour / size / weight the buyer chose. Required when the product offers options. */
  selectedOptions?: SelectedOptions;
  /** Blocks both actions (e.g. a variant has to be chosen first). */
  disabled?: boolean;
}

const buttonBase =
  'inline-flex items-center justify-center rounded-lg font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const layoutClasses: Record<ProductActionsLayout, { wrapper: string; button: string }> = {
  card: {
    wrapper: 'grid w-full grid-cols-2 gap-1.5',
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
  buybox: {
    wrapper: 'grid w-full gap-2.5',
    button: `${buttonBase} w-full rounded-full border px-4 py-2.5 text-sm shadow-sm`,
  },
};

// `buybox` mirrors the familiar marketplace buy-box pair: yellow Add to cart,
// orange Buy now. Every other surface keeps the shared brand buttons.
const variantClasses: Record<ProductActionsLayout, { add: string; buy: string }> = {
  card: { add: styles.secondary, buy: styles.button },
  inline: { add: styles.secondary, buy: styles.button },
  detail: { add: styles.secondary, buy: styles.button },
  buybox: {
    add: 'border-[#FCD200] bg-[#FFD814] text-[#0F1111] hover:bg-[#F7CA00]',
    buy: 'border-[#FF8F00] bg-[#FFA41C] text-[#0F1111] hover:bg-[#FF8F00]',
  },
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
  selectedOptions,
  disabled = false,
}: ProductActionsProps) {
  const dispatch = useDispatch<AppDispatch>();
  const router = useRouter();
  const money = useMoney();
  const moneySnapshot = useMoneySnapshot();

  const selectedVariation = product.variations?.find(v => v.id === selectedOptions?.variationId);
  const stock = selectedVariation?.stock ?? productStock(product);
  const outOfStock = stock !== null && stock <= 0;
  const blocked = disabled || outOfStock;
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const premium = weightPremium(product.variant_options, selectedOptions);
  const unit = lineUnitPrice(product, qty, selectedOptions);
  const total = unit * qty;
  const needsOptions = Boolean(product.variations?.length && !selectedVariation) || (hasVariantOptions(product.variant_options) && !optionsComplete(product.variant_options, selectedOptions));
  const sourceCurrency = (product.currency ?? 'NGN').toUpperCase();
  const needsPairConversion = sourceCurrency !== moneySnapshot.from && sourceCurrency !== moneySnapshot.to;
  const pairPrice = useLocalizedPrice(total, sourceCurrency, needsPairConversion);
  // `display_price` is the server-computed visitor display money: it is already
  // in the display currency, so it is rendered as-is (2 decimal places) and
  // never reconverted — reconverting it would either fail closed or double
  // convert. Without it, a third-currency listing fails closed until the
  // server pair conversion exists (never labels a foreign amount as naira).
  const unitIsDisplayMoney = selectedVariation == null
    && product.display_price != null
    && Number.isFinite(Number(product.display_price));
  const localizedTotal = unitIsDisplayMoney
    ? formatLocalizedAmount(String(total), moneySnapshot.to, moneySnapshot.locale, 2)
    : needsPairConversion
      ? (pairPrice.converted ?? UNAVAILABLE_LABEL)
      : money(total, sourceCurrency);

  const add = useCallback(
    (goToCheckout: boolean) => {
      if (disabled) return;
      if (outOfStock) {
        toast.error('This product is out of stock');
        return;
      }
      if (needsOptions) {
        // Options are chosen on the product page, so send the buyer there.
        toast.error('Choose an available product variation first');
        if (layout !== 'detail') router.push(`/products/${product.id}`);
        return;
      }
      dispatch(addToCart(toCartPayload(product, quantity, selectedOptions)));
      onAdded?.();
      if (goToCheckout) {
        toast.success('Added to cart — opening checkout');
        router.push('/checkout');
      } else {
        toast.success('Added to cart');
      }
    },
    [dispatch, disabled, layout, needsOptions, onAdded, outOfStock, product, quantity, router, selectedOptions]
  );

  if (!showAddToCart && !showBuyNow) return null;

  const { wrapper, button } = layoutClasses[layout];
  const tones = variantClasses[layout];
  // Product discovery and purchase-entry labels use the same visitor-currency
  // engine as every product card. Checkout still charges the authoritative
  // listing amount; this converted suffix is display-only.
  const buyLabel = `${buyNowLabel ?? 'Buy now'}${layout === 'card' ? '' : ` · ${localizedTotal}`}`;
  // Grids repeat these controls once per card, so their accessible names carry
  // the product name. The product page (both its detail row and its buy box)
  // keeps plain labels: there is exactly one buy box there, and the visible
  // copy is the label.
  const scoped = layout === 'card' || layout === 'inline';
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
          disabled={blocked}
          aria-label={addAria}
          className={`${button} ${tones.add}`}
        >
          {outOfStock ? 'Out of stock' : 'Add to cart'}
        </button>
      )}
      {showBuyNow && (
        <button
          type="button"
          onClick={() => add(true)}
          disabled={blocked}
          aria-label={buyAria}
          className={`${button} ${tones.buy}`}
        >
          {buyLabel}
        </button>
      )}
    </div>
  );
}
