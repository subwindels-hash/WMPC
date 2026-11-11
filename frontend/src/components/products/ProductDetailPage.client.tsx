'use client';

import { formatPrice } from '@/lib/money';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { fetchProductDetail, fetchProductReviews } from '@/store/session3Slices';
import { addToCart } from '@/store/cartSlice';
import ProductActions, { toCartPayload } from '@/components/products/ProductActions';
import ProductImageGallery from '@/components/products/ProductImageGallery';
import VariantOptionsPicker from '@/components/products/VariantOptionsPicker';
import { hasVariantOptions, weightPremium } from '@/lib/variantOptions';
import type { SelectedOptions } from '@/types/store.types';
import WishlistButton from '@/components/wishlist/WishlistButton';
import ShowLoveButton from '@/components/showLove/ShowLoveButton';
import ApplauseButton from '@/components/applause/ApplauseButton';
import ReviewList from '@/components/reviews/ReviewList';
import Recommendations from '@/components/storefront/Recommendations';
import AdvancedRecommendations from '@/components/recommendations/AdvancedRecommendations';
import DiscoveryRail from '@/components/products/DiscoveryRail';
import InfiniteProductFeed from '@/components/products/InfiniteProductFeed';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import JsonLd from '@/components/seo/JsonLd';
import api, { getAccessToken } from '@/lib/api';
import { rememberLocalProductView } from '@/lib/browsingHistory';
import toast from 'react-hot-toast';
import SupplierCard from '@/components/marketplace/SupplierCard';
import AuctionProductBanner from '@/components/auctions/AuctionProductBanner';
import ShareProduct from '@/components/marketplace/ShareProduct';
import { formatMoney } from '@/components/marketplace/formatMoney';
import { trackGoogleAdsEvent } from '@/lib/googleAds/tag';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import styles from '@/components/marketplace/marketplace.module.css';

/**
 * Amazon-style "About this item" bullets. Vendors write descriptions as plain
 * text, so each non-empty line becomes a bullet; a single-paragraph
 * description falls back to its sentences. Nothing is invented: when there is
 * no description the section is not rendered at all.
 */
function aboutBullets(description?: string | null): string[] {
  const text = (description || '').trim();
  if (!text) return [];
  const lines = text
    .split(/\r?\n+/)
    .map((line) => line.replace(/^(?:[-•*]|\d{1,2}[.)])\s+/, '').trim())
    .filter(Boolean);
  const source = lines.length > 1 ? lines : text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  return source.slice(0, 6).map((line) => (line.length > 220 ? `${line.slice(0, 217).trimEnd()}…` : line));
}

/** Five-star read-out of the listing's average rating. */
function RatingStars({ rating }: { rating: number }) {
  const clamped = Math.max(0, Math.min(5, rating));
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`Rated ${clamped.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} aria-hidden="true" className={star <= Math.round(clamped) ? 'text-[#FFA41C]' : 'text-[#D5D9D9]'}>★</span>
      ))}
    </span>
  );
}

export default function ProductDetailPageClient() {
  const params = useParams();
  const router = useRouter();
  const productId = Number(params.id);
  const dispatch = useDispatch<AppDispatch>();
  const { detail } = useSelector((state: RootState) => state.products);
  const reviewState = useSelector((state: RootState) => state.reviews);
  const [qty, setQty] = useState(1);
  const [options, setOptions] = useState<SelectedOptions>({});
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(true);
  const [loadedProductId, setLoadedProductId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.');
  // Store-builder product tiles deep-link here with ?add=1 / ?buy=1. The
  // intent is captured once on arrival and consumed after the product loads.
  const pendingAction = useRef<{ productId: number; intent: 'add' | 'buy' } | null>(null);
  const capturedIntentFor = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQty(1);
    setDetailError(null); setLoadedProductId(null);
    if (!Number.isSafeInteger(productId) || productId <= 0) {
      setDetailError('This product link is not valid.');
      setIsFetching(false);
      return;
    }
    setIsFetching(true);
    const detailRequest = dispatch(fetchProductDetail(productId));
    detailRequest.then((result) => {
      if (cancelled) return;
      if (result.meta.requestStatus !== 'fulfilled' || result.payload?.id !== productId) {
        setDetailError('This product is unavailable. It may have been removed or is temporarily offline.');
      } else setLoadedProductId(productId);
      setIsFetching(false);
    });
    const reviewsRequest = dispatch(fetchProductReviews(productId));
    if (getAccessToken()) {
      api.post(`/storefront/products/${productId}/view`).catch(() => undefined);
    } else {
      // No-op until the guest explicitly opts in on the recommendations rail.
      rememberLocalProductView(productId);
    }
    return () => { cancelled = true; detailRequest.abort(); reviewsRequest.abort(); };
  }, [dispatch, productId, revision, realtimeRevision]);

  useEffect(() => {
    if (isFetching || detailError || loadedProductId !== productId || !detail || detail.id !== productId) return;
    const price = Number(detail.display_price ?? detail.sale_price ?? detail.price);
    const currency = typeof detail.currency === 'string' && /^[A-Z]{3}$/.test(detail.currency) ? detail.currency : undefined;
    trackGoogleAdsEvent('view_item', {
      ...(currency && Number.isFinite(price) ? { value: price, currency } : {}),
      items: [{ item_id: String(detail.id), item_name: detail.name,
        item_category: detail.category?.name || detail.product_type, price,
        quantity: 1, vendor_id: String(detail.vendor_id), purchase_type: detail.product_type }],
    });
  }, [detail, isFetching, detailError, loadedProductId, productId]);

  // Deep-link purchase intents: /products/:id?add=1 (add to cart) and
  // /products/:id?buy=1 (add + open checkout). Used by store-builder product
  // tiles and campaign links so those buttons reach the real cart flow.
  useEffect(() => {
    if (!Number.isSafeInteger(productId) || productId <= 0) { pendingAction.current = null; capturedIntentFor.current = null; return; }
    if (capturedIntentFor.current === productId) return;
    capturedIntentFor.current = productId; pendingAction.current = null;
    const params = new URLSearchParams(window.location.search);
    const intent = params.get('buy') === '1' ? 'buy' : params.get('add') === '1' ? 'add' : null;
    if (!intent) return;
    pendingAction.current = { productId, intent };
    // Strip the intent from the URL so a refresh or a shared link never
    // silently adds the same item twice.
    router.replace(`/products/${productId}`, { scroll: false });
  }, [productId, router]);

  // Consume the captured intent once the real product row has loaded.
  useEffect(() => {
    const pending = pendingAction.current;
    if (!pending || pending.productId !== productId || isFetching || detailError || loadedProductId !== productId || !detail || detail.id !== productId) return;
    const { intent } = pending;
    pendingAction.current = null;
    if (Number(detail.stock) <= 0) {
      toast.error('This product is out of stock');
      return;
    }
    if (hasVariantOptions(detail.variant_options)) {
      // Options must be chosen on the page; never add a product with no colour/size/weight.
      toast('Choose a colour, size or weight, then add to cart');
      return;
    }
    dispatch(addToCart(toCartPayload(detail, 1)));
    if (intent === 'buy') {
      toast.success('Added to cart — opening checkout');
      router.push('/checkout');
    } else {
      toast.success('Added to cart');
    }
  }, [detail, productId, dispatch, router, isFetching, loadedProductId, detailError]);

  if (detailError) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <div role="alert">
        <h1 className="text-2xl font-black text-slate-900">Product unavailable</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{detailError}</p></div>
        {Number.isSafeInteger(productId) && productId > 0 && <button type="button" className={`${styles.button} mt-6 mr-3`} onClick={() => setRevision(value => value + 1)}>Retry product</button>}
        <Link href="/products" className="mt-6 inline-flex rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700">Browse products</Link>
      </main>
    );
  }

  if (isFetching || !detail || detail.id !== productId) {
    return (
      <main className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading product">
        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)_340px]">
          <div className="flex gap-3">
            <div className="hidden w-14 shrink-0 flex-col gap-2 sm:flex">{[0, 1, 2].map((i) => <div key={i} className="h-12 w-14 animate-pulse rounded border border-slate-200 bg-slate-100" />)}</div>
            <div className="aspect-square min-w-0 flex-1 animate-pulse rounded-lg bg-slate-200" />
          </div>
          <div className="space-y-4">
            <div className="h-3 w-1/4 animate-pulse rounded bg-slate-200" />
            <div className="h-7 w-4/5 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-slate-200" />
            <div className="h-9 w-1/3 animate-pulse rounded bg-slate-200" />
            <div className="h-32 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
          </div>
          <div className="hidden h-80 animate-pulse rounded-lg bg-slate-100 xl:block" />
        </div>
        <p className="sr-only">Loading product…</p>
      </main>
    );
  }
  const product = detail;

  const foodAttrs = product.food_attributes as Record<string, unknown> | null;
  const animal = product.animal_extension as Record<string, any> | null;
  const vendorName = detail.vendor?.vendor_profile?.business_name || 'WMPC Vendor';
  // Session 6 Deep Batch 2 — flash-sale display. display_price is the exact
  // price checkout charges server-side; cart carries it for price coherence.
  const flash = product.flash_sale ?? null;
  const selectedVariation = product.variations?.find(v => v.id === options.variationId);
  const unitPrice = selectedVariation ? Number(selectedVariation.sale_price ?? selectedVariation.regular_price ?? Number(product.price) + Number(selectedVariation.price_adjustment)) : Number(product.display_price ?? product.sale_price ?? product.price);

  // Buy Now (ProductActions) routes through the checkout flow — inherits
  // server-authoritative pricing, idempotency keys, shipping address capture
  // and shipping-zone validation (a direct POST /orders would create
  // addressless, keyless orders that could duplicate).

  // ---- Marketplace product page layout -----------------------------------
  // Modelled on the familiar marketplace product page: a gallery rail on the
  // left, the listing detail column in the middle (title, ratings, price,
  // "About this item", product details) and a sticky buy box on the right
  // holding quantity and the Add to cart / Buy now pair, followed by the
  // description, ratings & reviews and discovery rails.
  const listPrice = Number(product.price);
  const hasDiscount = Number.isFinite(listPrice) && listPrice > unitPrice;
  const discountPercent = hasDiscount ? Math.round(((listPrice - unitPrice) / listPrice) * 100) : 0;
  const ratingValue = Number(product.average_rating) || 0;
  const ratingCount = Number(product.rating_count) || 0;
  const availableStock = selectedVariation?.stock ?? product.stock;
  const inStock = availableStock > 0;
  const lowStock = inStock && product.stock <= 5;
  const bullets = aboutBullets(product.description);
  const specifications: Array<{ label: string; value: string }> = [
    ...(product.attributes ?? []).map(a => ({ label: a.name, value: a.value })),
    { label: 'Vendor', value: vendorName },
    { label: 'Department', value: product.category?.name || product.product_type || 'Marketplace' },
    ...(product.product_type && product.category?.name ? [{ label: 'Product type', value: product.product_type }] : []),
    { label: 'Listing', value: `#${product.id}` },
    { label: 'Availability', value: inStock ? `In stock (${product.stock})` : 'Out of stock' },
    { label: 'Currency', value: product.currency || 'NGN' },
    ...((product.tags ?? []).length > 0 ? [{ label: 'Tags', value: (product.tags ?? []).join(', ') }] : []),
  ];

  return (
    <main className={`${styles.container} text-[#0F1111]`}>
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <Link href="/" className="hover:text-[#C7511F] hover:underline">Home</Link>
        <span aria-hidden="true">›</span>
        <Link href="/products" className="hover:text-[#C7511F] hover:underline">Shop</Link>
        {product.category?.name && <>
          <span aria-hidden="true">›</span>
          <Link href={`/products?categoryId=${product.category_id ?? ''}`} className="hover:text-[#C7511F] hover:underline">{product.category.name}</Link>
        </>}
        <span aria-hidden="true">›</span>
        <span className="truncate text-slate-900">{product.name}</span>
      </nav>
      {/* Session 5 — SEO structured data (Step 46) */}
      <JsonLd
        data={{
          '@context': 'https://schema.org/',
          '@type': 'Product',
          name: product.name,
          description: product.description || undefined,
          offers: {
            '@type': 'Offer',
            priceCurrency: product.currency || 'NGN',
            price: unitPrice,
            availability: product.stock > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          },
          ...(ratingCount > 0
            ? {
                aggregateRating: {
                  '@type': 'AggregateRating',
                  ratingValue,
                  reviewCount: ratingCount,
                },
              }
            : {}),
        }}
      />

      <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)_340px]">
        {/* Gallery — thumbnail rail beside the main image, like the reference page */}
        <div className="min-w-0 lg:sticky lg:top-4 lg:col-start-1 lg:row-span-3 lg:row-start-1 xl:row-span-2">
          {/* One shared gallery for every product: thumbnail rail, hover to
              zoom inside the frame, and click/tap for the full-size viewer with
              magnification, panning and previous/next. The zoom surface stays
              inside the frame, so the price and the buy box beside it are never
              covered and the layout never shifts. */}
          <ProductImageGallery
            images={product.media?.length ? product.media.map(m => m.url) : ((product.images as { images?: string[] } | null)?.images ?? [])}
            alt={product.name}
            priority
            sizes="(max-width: 1024px) 100vw, 360px"
            overlay={<ApplauseButton targetType="PRODUCT" targetId={product.id} />}
          />
        </div>

        {/* Listing detail column — buying facts first, so the buy box follows
            the price on mobile and in single-column reading order. */}
        <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
          <div>
            <Link href={`/stores/${product.vendor_id}`} className="text-xs font-semibold text-[#007185] hover:text-[#C7511F] hover:underline">
              Visit the {vendorName} store
            </Link>
            <h1 className="mt-1 text-xl font-medium leading-snug text-[#0F1111] sm:text-2xl">{product.name}</h1>
            {/* Session 37 — auction callout when this product is also auctioned */}
            <AuctionProductBanner productId={Number(product.id)} />
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <RatingStars rating={ratingValue} />
              <Link href="#reviews" className="font-semibold text-[#007185] hover:text-[#C7511F] hover:underline">
                {ratingValue.toFixed(1)} out of 5
              </Link>
              <Link href="#reviews" className="text-[#007185] hover:text-[#C7511F] hover:underline">
                ({ratingCount.toLocaleString()} {ratingCount === 1 ? 'rating' : 'ratings'})
              </Link>
              {Number(product.sales_count) > 0 && (
                <span className="text-slate-600">· {Number(product.sales_count).toLocaleString()} sold</span>
              )}
            </div>
          </div>

          <div className="border-b border-[#E7E7E7]" />

          {/* Price block */}
          <div className="space-y-1">
            {flash && product.display_price != null ? (
              <>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#CC0C39] px-1.5 py-0.5 text-xs font-bold text-white">⚡ Flash sale</span>
                  <span className="text-xs font-semibold text-[#CC0C39]">Ends {new Date(flash.ends_at).toLocaleString()}</span>
                </p>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl font-medium text-[#CC0C39]"><LocalizedPrice amount={unitPrice} currency={product.currency} secondaryClassName="text-[11px] font-normal text-slate-500" /></span>
                  <span className="text-xs text-slate-500 line-through">{formatPrice(listPrice, product.currency)}</span>
                  {discountPercent > 0 && <span className="text-xs font-bold text-[#CC0C39]">-{discountPercent}%</span>}
                </p>
                {flash.stock_remaining !== null && (
                  <p className="text-xs font-semibold text-[#CC0C39]">Only {flash.stock_remaining} left at this price</p>
                )}
              </>
            ) : (
              <p className="flex flex-wrap items-baseline gap-2">
                {hasDiscount && <span className="text-2xl font-light text-[#CC0C39]">-{discountPercent}%</span>}
                <span className={`text-3xl font-medium ${hasDiscount ? 'text-[#CC0C39]' : 'text-[#0F1111]'}`}><LocalizedPrice amount={unitPrice} currency={product.currency} secondaryClassName="text-[11px] font-normal text-slate-500" /></span>
                {hasDiscount && (
                  <span className="text-xs text-slate-500">
                    List Price: <span className="line-through">{formatPrice(listPrice, product.currency)}</span>
                  </span>
                )}
              </p>
            )}
            <p className="text-[11px] leading-5 text-slate-600">
              Price shown for one {product.product_type ? product.product_type.toLowerCase().replace(/_/g, ' ') : 'unit'}. Delivery and any applicable adjustments are confirmed at checkout.
            </p>
          </div>

          <p className={`text-sm font-semibold ${inStock ? 'text-[#007600]' : 'text-[#B12704]'}`}>
            {inStock ? (lowStock ? `Only ${product.stock} left in stock — order soon.` : 'In Stock') : 'Currently unavailable'}
          </p>

          <LocationIndicator vendorName={vendorName} />

          {/* Colour / size / weight the buyer must choose before adding to cart */}
          {Boolean(product.variations?.length) && <fieldset className="my-4"><legend className="mb-2 font-semibold">Choose a variation</legend><div className="flex flex-wrap gap-2">{product.variations!.map(v => <button key={v.id} type="button" aria-pressed={options.variationId === v.id} disabled={v.stock <= 0} onClick={() => setOptions({ variationId: v.id })} className={`rounded border px-3 py-2 text-sm ${options.variationId === v.id ? 'border-orange-600 bg-orange-50' : 'border-gray-300'} disabled:opacity-40`}>{v.name} · {v.stock > 0 ? `${v.stock} available` : 'Out of stock'}</button>)}</div></fieldset>}
          <VariantOptionsPicker definition={product.variant_options} value={options} onChange={setOptions} currency={product.currency} />
          {product.is_demo && <aside role="note" className="my-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm"><strong>Demo listing.</strong> Prices, inventory and sample reviews illustrate the marketplace; this is not a verified vendor offer. Confirm with the seller before purchase.{product.demo?.sample_rating != null && <span className="mt-1 block text-xs">Sample rating: {product.demo.sample_rating}/5 · {product.demo.sample_rating_count} sample reviews · excluded from verified customer ratings.</span>}</aside>}

        </div>

        {/* Listing detail column (continued) — description, extensions and
            the specifications table sit beside the buy box on wide screens. */}
        <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-3 xl:row-start-2">
          {bullets.length > 0 && (
            <div className="border-t border-[#E7E7E7] pt-4">
              <h2 className="text-base font-bold text-[#0F1111]">About this item</h2>
              {product.demo?.shipping && <div className="mt-3 rounded border border-slate-200 p-3 text-xs"><strong>Shipping & returns</strong><p>Fulfilment: {product.demo.shipping.mode.replace(/_/g, ' ').toLowerCase()} · handling: {product.demo.shipping.handlingDays} day(s).</p><p className="mt-1">{product.demo.shipping.returns}</p><p className="mt-1 text-slate-500">Final delivery availability and fees are confirmed at checkout.</p></div>}
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-[#0F1111]">
                {bullets.map((line, index) => <li key={`${index}-${line.slice(0, 24)}`}>{line}</li>)}
              </ul>
            </div>
          )}

          {/* Food attributes (Session 4 seam; full food system in Session 5) */}
          {foodAttrs && Object.keys(foodAttrs).length > 0 && (
            <div className="rounded-lg border border-[#D5D9D9] bg-[#F7FAFA] p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#374151]">Food details</p>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                {Object.entries(foodAttrs).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-slate-600 capitalize">{k.replace(/_/g, ' ')}:</dt>
                    <dd className="font-medium text-[#0F1111]">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {animal && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase text-emerald-800">Animal &amp; Livestock details</p>
              <p className="mt-1 text-sm text-emerald-900">
                {animal.animal_category?.replace(/_/g, ' ')} • {animal.species || 'Species unavailable'} • {animal.breed || 'Breed unavailable'} • {animal.sex || 'Sex unavailable'}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-gray-500">Age</dt><dd>{animal.age_value != null ? `${animal.age_value} ${animal.age_unit}` : 'Unavailable'}</dd></div>
                <div><dt className="text-gray-500">Weight</dt><dd>{animal.weight_value != null ? `${animal.weight_value} ${animal.weight_unit}` : 'Unavailable'}</dd></div>
                <div><dt className="text-gray-500">Pricing</dt><dd><LocalizedPrice amount={unitPrice} currency={product.currency} secondaryClassName="text-[11px] text-gray-500" /> per {animal.pricing_unit || 'HEAD'}</dd></div>
                <div><dt className="text-gray-500">Availability</dt><dd>{animal.availability || 'Unavailable'}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
                {animal.fulfillment_options?.map((f: string) => <span key={f} className="rounded-full bg-white px-2 py-0.5 border">{f.replace(/_/g, ' ')}</span>)}
                <span className={`rounded-full px-2 py-0.5 ${animal.document_status === 'VERIFIED' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>Documents: {animal.document_status}</span>
              </div>
              <p className="mt-2 text-xs text-amber-800">WMPC does not verify vendor-provided health, breed or certification data unless explicitly marked WMPC/admin verified.</p>
            </div>
          )}

          {/* Product details table */}
          <div className="border-t border-[#E7E7E7] pt-4">
            <h2 className="text-base font-bold text-[#0F1111]">Product details</h2>
            <dl className="mt-2 divide-y divide-[#F0F0F0] text-sm">
              {specifications.map((row) => (
                <div key={row.label} className="grid grid-cols-[minmax(96px,140px)_minmax(0,1fr)] gap-x-4 py-1.5">
                  <dt className="font-semibold text-slate-600">{row.label}</dt>
                  <dd className="min-w-0 break-words text-[#0F1111]">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Buy box */}
        <aside className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1">
          <div className="rounded-lg border border-[#D5D9D9] bg-white p-4 shadow-sm xl:sticky xl:top-4">
            <p className="text-2xl font-medium text-[#0F1111]"><LocalizedPrice amount={unitPrice} currency={product.currency} secondaryClassName="text-[11px] font-normal text-slate-500" /></p>
            {hasDiscount && !flash && (
              <p className="mt-1 text-xs text-slate-600">
                You save {formatPrice(listPrice - unitPrice, product.currency)} ({discountPercent}%)
              </p>
            )}
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Delivery options and fees are confirmed at checkout.{' '}
              <Link href="/shipping" className="text-[#007185] hover:text-[#C7511F] hover:underline">Delivery options</Link>
            </p>
            <p className={`mt-2 text-base font-semibold ${inStock ? 'text-[#007600]' : 'text-[#B12704]'}`}>
              {inStock ? (lowStock ? `Only ${product.stock} left in stock` : 'In Stock') : 'Out of stock'}
            </p>

            <div className="mt-3 flex items-center justify-between gap-3">
              <label htmlFor="product-quantity" className="text-sm font-semibold text-[#0F1111]">Quantity</label>
              <div className="inline-flex items-center rounded-lg border border-[#D5D9D9] bg-[#F0F2F2]">
                <button
                  type="button"
                  disabled={qty <= 1 || product.stock <= 0}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-1.5 text-slate-700 transition hover:bg-[#E3E6E6] disabled:opacity-40"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <input
                  id="product-quantity"
                  type="number"
                  min="1"
                  max={product.stock || 1}
                  value={qty}
                  onChange={event => setQty(Math.min(Math.max(1, Math.floor(Number(event.target.value) || 1)), Math.max(1, product.stock)))}
                  className="w-12 border-x border-[#D5D9D9] bg-white py-1.5 text-center text-sm"
                />
                <button
                  type="button"
                  disabled={product.stock <= 0 || qty >= product.stock}
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="px-3 py-1.5 text-slate-700 transition hover:bg-[#E3E6E6] disabled:opacity-40"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600" aria-live="polite">
              Subtotal <strong className="ml-1 text-sm text-[#0F1111]">{formatPrice((unitPrice + weightPremium(product.variant_options, options)) * qty, product.currency)}</strong>
            </p>

            <div className="mt-3">
              <ProductActions product={product} quantity={qty} layout="buybox" selectedOptions={options} />
            </div>

            <dl className="mt-4 space-y-1 border-t border-[#E7E7E7] pt-3 text-xs">
              <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-600">Ships from</dt><dd className="min-w-0 break-words font-medium text-[#0F1111]">{vendorName}</dd></div>
              <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-600">Sold by</dt><dd className="min-w-0"><Link href={`/stores/${product.vendor_id}`} className="font-medium text-[#007185] hover:text-[#C7511F] hover:underline">{vendorName}</Link></dd></div>
              {product.vendor?.vendor_profile?.is_verified && (
                <div className="flex gap-2"><dt className="w-20 shrink-0 text-slate-600">Status</dt><dd className="font-medium text-[#007600]">Verified supplier</dd></div>
              )}
            </dl>

            <div className="mt-3 flex flex-wrap gap-2">
              <WishlistButton productId={product.id} />
              <ShareProduct name={product.name} />
            </div>
            <div className="mt-3">
              <ShowLoveButton productId={product.id} vendorId={product.vendor_id} productName={product.name} reactions={product.reactions} />
            </div>
            <p className="mt-3 flex items-start gap-1.5 border-t border-[#E7E7E7] pt-3 text-[11px] leading-5 text-slate-600">
              <span aria-hidden="true">🔒</span>
              <span>Secure transaction. Review your order and delivery details before payment.{' '}
                <Link href="/returns" className="text-[#007185] hover:text-[#C7511F] hover:underline">Returns policy</Link>
              </span>
            </p>
          </div>
          <SupplierCard vendor={product.vendor ? { ...product.vendor, id: product.vendor_id } : { id: product.vendor_id }} products={[product]} />
          <div className="rounded-lg border border-[#D5D9D9] bg-white p-4 text-xs leading-5 text-slate-600">
            Check published specifications and contact the supplier before ordering custom products. Manufacturer status and bulk prices are not inferred.
          </div>
        </aside>
      </div>

      <section className="mt-8 rounded-lg border border-[#D5D9D9] bg-white p-5" aria-label="Product specifications and description">
        <h2 className="text-base font-bold text-[#0F1111]">Product description</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#0F1111]">
          {product.description || 'Contact the seller for more information about this product.'}
        </p>
      </section>

      {/* Reviews */}
      <section id="reviews" className="mt-10 scroll-mt-24">
        <h2 className="mb-4 text-2xl font-bold text-[#0F1111]">Ratings &amp; reviews</h2>
        <ReviewList key={productId} productId={productId} reviews={reviewState.productId === productId ? reviewState.reviews : []} distribution={reviewState.productId === productId ? reviewState.distribution : []} loading={reviewState.productId !== productId || reviewState.loading} error={reviewState.productId === productId ? reviewState.error : null} onChanged={() => dispatch(fetchProductReviews(productId))} />
      </section>

      {/* Recommendations (Step 30) */}
      <Recommendations productId={productId} />

      {/* Session 5 — advanced recommendations with feedback loop */}
      <AdvancedRecommendations productId={productId} />

      {/* Step 192 (Part XVI) — similar + frequently-bought-with discovery rails */}
      <DiscoveryRail productId={productId} />

      {/* AliExpress-style continuous product discovery feed */}
      <InfiniteProductFeed excludeProductId={productId} />
    </main>
  );
}
