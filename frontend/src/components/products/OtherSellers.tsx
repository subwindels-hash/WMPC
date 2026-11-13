'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { formatPrice } from '@/lib/money';
import { conditionLabel, shippingRuleFacts } from '@/lib/productDetail';
import type { ProductOffer } from '@/types/product.types';

// ============================================================
// Other sellers — other WMPC vendors selling the same product. An offer only
// appears when the server finds a verified identity match (same GS1 barcode,
// or same brand and model number); similar titles never count. Each row is a
// separate listing with its own vendor, price, stock and delivery terms, and
// "View offer" opens that vendor's listing so the shopper chooses the seller.
// ============================================================

const MATCH_LABEL: Record<ProductOffer['match'], string> = {
  GTIN: 'Same barcode (GTIN)',
  BRAND_MODEL: 'Same brand & model number',
};

export interface OtherSellersProps {
  productId: number;
  /** The currently viewed listing's price, for the "cheaper / dearer" comparison. */
  currentPrice: number | null;
}

type OffersState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; offers: ProductOffer[] };

export default function OtherSellers({ productId, currentPrice }: OtherSellersProps) {
  const [state, setState] = useState<OffersState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    api.get(`/products/${productId}/offers`)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        if (!Array.isArray(data)) throw new Error('Invalid offers response');
        setState({ status: 'ready', offers: data as ProductOffer[] });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => { cancelled = true; };
  }, [productId, attempt]);

  return (
    <section id="other-sellers" aria-labelledby="other-sellers-heading" className="scroll-mt-24 rounded-lg border border-[#D5D9D9] bg-white p-5">
      <h2 id="other-sellers-heading" className="text-base font-bold text-[#0F1111]">Other sellers on WMPC</h2>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        Offers are listed only when the product is identified as the same item (matching barcode, or brand and model number). Prices, stock and delivery terms belong to each seller.
      </p>

      {state.status === 'loading' && (
        <div role="status" aria-live="polite" className="mt-4 space-y-2">
          <span className="sr-only">Loading other sellers…</span>
          {[0, 1].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />)}
        </div>
      )}

      {state.status === 'error' && (
        <div role="alert" className="mt-4 rounded border border-[#D5D9D9] p-3 text-sm">
          <p>Other sellers could not be loaded right now.</p>
          <button type="button" onClick={retry} className="mt-2 text-sm font-semibold text-[#007185] underline hover:text-[#C7511F]">
            Retry other sellers
          </button>
        </div>
      )}

      {state.status === 'ready' && state.offers.length === 0 && (
        <p className="mt-4 text-sm text-slate-700" data-testid="no-other-sellers">
          No other WMPC seller currently lists an identical product. Only this listing is shown.
        </p>
      )}

      {state.status === 'ready' && state.offers.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">Offers from other sellers for this product, cheapest verified match first</caption>
            <thead>
              <tr className="border-b border-[#D5D9D9] text-left text-xs font-semibold text-slate-600">
                <th scope="col" className="py-2 pr-3">Seller</th>
                <th scope="col" className="py-2 pr-3">Condition</th>
                <th scope="col" className="py-2 pr-3">Price</th>
                <th scope="col" className="py-2 pr-3">Delivery</th>
                <th scope="col" className="py-2 pr-3">Stock</th>
                <th scope="col" className="py-2"><span className="sr-only">Offer</span></th>
              </tr>
            </thead>
            <tbody>
              {state.offers.map((offer) => {
                const cheaper = currentPrice != null && offer.price < currentPrice;
                const dearer = currentPrice != null && offer.price > currentPrice;
                const firstRule = offer.shipping_options[0] ? shippingRuleFacts({
                  zone: offer.shipping_options[0].zone,
                  base_rate: offer.shipping_options[0].base_rate,
                  per_kg_rate: offer.shipping_options[0].per_kg_rate,
                  free_threshold: offer.shipping_options[0].free_threshold,
                  delivery_min: offer.shipping_options[0].delivery_min,
                  delivery_max: offer.shipping_options[0].delivery_max,
                }) : null;
                return (
                  <tr key={offer.id} className="border-b border-[#EDEDED] align-top" data-testid="other-seller-row">
                    <td className="py-3 pr-3">
                      <Link href={`/stores/${offer.vendor.id}`} className="font-semibold text-[#007185] hover:text-[#C7511F] hover:underline">
                        {offer.vendor.business_name}
                      </Link>
                      {offer.vendor.is_verified && <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#007600]">Verified seller</span>}
                      <span className="mt-0.5 block text-[11px] text-slate-500">{MATCH_LABEL[offer.match]}</span>
                      {offer.rating_count > 0 && (
                        <span className="block text-[11px] text-slate-600">{offer.average_rating.toFixed(1)} ★ ({offer.rating_count})</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{conditionLabel(offer.condition) ?? 'Not stated'}</td>
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-[#0F1111]">{formatPrice(offer.price, offer.currency)}</span>
                      {offer.list_price > offer.price && (
                        <span className="block text-[11px] text-slate-500 line-through">{formatPrice(offer.list_price, offer.currency)}</span>
                      )}
                      {cheaper && <span className="block text-[11px] font-semibold text-[#007600]">Lower than this listing</span>}
                      {dearer && <span className="block text-[11px] text-slate-600">Higher than this listing</span>}
                      {offer.has_variations && <span className="block text-[11px] text-slate-600">Price varies by option</span>}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-700">
                      {firstRule ? (
                        <>
                          <span className="block">{firstRule.zone}: {formatPrice(firstRule.baseRate, offer.currency)}{firstRule.perKgRate > 0 ? ` + ${formatPrice(firstRule.perKgRate, offer.currency)}/kg` : ''}</span>
                          {firstRule.delivery && <span className="block text-slate-500">{firstRule.delivery}</span>}
                          {firstRule.freeThreshold != null && <span className="block text-slate-500">Free over {formatPrice(firstRule.freeThreshold, offer.currency)}</span>}
                        </>
                      ) : (
                        <span>Confirmed at checkout</span>
                      )}
                    </td>
                    <td className={`py-3 pr-3 text-xs font-semibold ${offer.in_stock ? 'text-[#007600]' : 'text-[#B12704]'}`}>
                      {offer.in_stock ? (offer.stock <= 5 ? `Only ${offer.stock} left` : 'In stock') : 'Out of stock'}
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/products/${offer.id}`}
                        aria-label={`View offer from ${offer.vendor.business_name} — ${offer.name}`}
                        className="inline-flex whitespace-nowrap rounded-full border border-[#FCD200] bg-[#FFD814] px-3 py-1.5 text-xs font-bold text-[#0F1111] hover:bg-[#F7CA00]"
                      >
                        View offer
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
