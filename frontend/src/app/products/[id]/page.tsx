'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { fetchProductDetail, fetchProductReviews } from '@/store/session3Slices';
import { addToCart } from '@/store/cartSlice';
import ProductActions, { toCartPayload } from '@/components/products/ProductActions';
import WishlistButton from '@/components/wishlist/WishlistButton';
import ShowLoveButton from '@/components/showLove/ShowLoveButton';
import ApplauseButton from '@/components/applause/ApplauseButton';
import ReviewList from '@/components/reviews/ReviewList';
import Recommendations from '@/components/storefront/Recommendations';
import AdvancedRecommendations from '@/components/recommendations/AdvancedRecommendations';
import DiscoveryRail from '@/components/products/DiscoveryRail';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import JsonLd from '@/components/seo/JsonLd';
import { formatNaira } from '@/lib/constants';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = Number(params.id);
  const dispatch = useDispatch<AppDispatch>();
  const { detail } = useSelector((state: RootState) => state.products);
  const { reviews } = useSelector((state: RootState) => state.reviews);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(true);
  // Store-builder product tiles deep-link here with ?add=1 / ?buy=1. The
  // intent is captured once on arrival and consumed after the product loads.
  const pendingAction = useRef<'add' | 'buy' | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQty(1);
    setActiveImage(0);
    setDetailError(null);
    if (!Number.isInteger(productId) || productId <= 0) {
      setDetailError('This product link is not valid.');
      setIsFetching(false);
      return;
    }
    setIsFetching(true);
    dispatch(fetchProductDetail(productId)).then((result) => {
      if (cancelled) return;
      if (result.meta.requestStatus !== 'fulfilled' || !result.payload?.id) {
        setDetailError('This product is unavailable. It may have been removed or is temporarily offline.');
      }
      setIsFetching(false);
    });
    dispatch(fetchProductReviews(productId));
    api.post(`/storefront/products/${productId}/view`).catch(() => undefined);
    return () => { cancelled = true; };
  }, [dispatch, productId]);

  // Deep-link purchase intents: /products/:id?add=1 (add to cart) and
  // /products/:id?buy=1 (add + open checkout). Used by store-builder product
  // tiles and campaign links so those buttons reach the real cart flow.
  useEffect(() => {
    if (!Number.isInteger(productId) || productId <= 0) return;
    const params = new URLSearchParams(window.location.search);
    const intent = params.get('buy') === '1' ? 'buy' : params.get('add') === '1' ? 'add' : null;
    if (!intent) return;
    pendingAction.current = intent;
    // Strip the intent from the URL so a refresh or a shared link never
    // silently adds the same item twice.
    router.replace(`/products/${productId}`, { scroll: false });
  }, [productId, router]);

  // Consume the captured intent once the real product row has loaded.
  useEffect(() => {
    const intent = pendingAction.current;
    if (!intent || !detail || detail.id !== productId) return;
    pendingAction.current = null;
    if (Number(detail.stock) <= 0) {
      toast.error('This product is out of stock');
      return;
    }
    dispatch(addToCart(toCartPayload(detail, 1)));
    if (intent === 'buy') {
      toast.success('Added to cart — opening checkout');
      router.push('/checkout');
    } else {
      toast.success('Added to cart');
    }
  }, [detail, productId, dispatch, router]);

  if (detailError) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-black text-slate-900">Product unavailable</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{detailError}</p>
        <Link href="/products" className="mt-6 inline-flex rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700">Browse products</Link>
      </main>
    );
  }

  if (isFetching || !detail || detail.id !== productId) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading product">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-2xl bg-slate-200" />
          <div className="space-y-5 py-6"><div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" /><div className="h-8 w-4/5 animate-pulse rounded bg-slate-200" /><div className="h-24 animate-pulse rounded-2xl bg-slate-200" /></div>
        </div>
        <p className="sr-only">Loading product…</p>
      </main>
    );
  }
  const product = detail;

  const images = (product.images as { images?: string[] } | null)?.images ?? [];
  const foodAttrs = product.food_attributes as Record<string, unknown> | null;
  const animal = product.animal_extension as Record<string, any> | null;
  const vendorName = detail.vendor?.vendor_profile?.business_name || 'WMPC Vendor';
  // Session 6 Deep Batch 2 — flash-sale display. display_price is the exact
  // price checkout charges server-side; cart carries it for price coherence.
  const flash = product.flash_sale ?? null;
  const unitPrice = Number(product.display_price ?? product.price);

  // Buy Now (ProductActions) routes through the checkout flow — inherits
  // server-authoritative pricing, idempotency keys, shipping address capture
  // and shipping-zone validation (a direct POST /orders would create
  // addressless, keyless orders that could duplicate).

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <Link href="/" className="hover:text-primary-700">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/products" className="hover:text-primary-700">Shop</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900">{product.name}</span>
        </nav>
        {/* Session 5 — SEO structured data (Step 46) */}
        <JsonLd
          data={{
            '@context': 'https://schema.org/',
            '@type': 'Product',
            name: product.name,
            description: product.description || undefined,
            sku: `WMPC-${product.id}`,
            brand: { '@type': 'Brand', name: vendorName },
            offers: {
              '@type': 'Offer',
              priceCurrency: product.currency || 'NGN',
              price: unitPrice,
              availability: product.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            },
            ...(Number(product.rating_count) > 0
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: Number(product.average_rating),
                    reviewCount: Number(product.rating_count),
                  },
                }
              : {}),
          }}
        />
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="relative aspect-square bg-slate-100">
                {images[0] ? (
                  <Image
                    src={images[activeImage] || images[0]}
                    alt={product.name}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover"
                  />
                ) : (
                  <Image src="/images/marketplace-fallback.png" alt={`${product.name} image coming soon`} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover opacity-80" />
                )}
                {/* Marketplace Applause — floats over the gallery, inset from
                    the corner so it never covers the product name, price or
                    the add-to-cart / buy-now controls in the details column.
                    The server decides eligibility (ACTIVE/PUBLISHED only), so
                    a draft or suspended listing renders no control at all. */}
                <ApplauseButton targetType="PRODUCT" targetId={product.id} />
              </div>
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {images.map((src, i) => (
                  <button
                    key={`${src}:${i}`}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    aria-label={`View image ${i + 1} of ${product.name}`}
                    aria-pressed={activeImage === i}
                    className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-slate-100 transition ${activeImage === i ? 'border-primary-600 ring-2 ring-primary-100' : 'border-transparent hover:border-primary-300'}`}
                  >
                    <Image src={src} alt="" fill sizes="80px" className="object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <Link href={`/stores/${product.vendor_id}`} className="text-[11px] font-bold uppercase tracking-wider text-primary-700 hover:underline">
                {vendorName}{product.vendor?.vendor_profile?.is_verified ? ' · Verified vendor' : ''}
              </Link>
              <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{product.name}</h1>
            </div>
            <LocationIndicator vendorName={vendorName} />
            <div className="flex items-center gap-3 flex-wrap">
              {flash && product.display_price != null ? (
                <>
                  <span className="text-3xl font-black text-rose-600">{formatNaira(unitPrice)}</span>
                  <span className="text-lg text-gray-400 line-through">{formatNaira(Number(product.price))}</span>
                  <span className="text-xs font-semibold bg-red-100 text-red-700 px-2 py-1 rounded-full">
                    ⚡ Flash sale ends {new Date(flash.ends_at).toLocaleString()}
                    {flash.stock_remaining !== null ? ` · ${flash.stock_remaining} left` : ''}
                  </span>
                </>
              ) : (
                <span className="text-3xl font-black text-slate-950">{formatNaira(Number(product.price))}</span>
              )}
              <Link href="#reviews" className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 hover:underline">
                {product.rating_count > 0 ? `★ ${product.average_rating} · ${product.rating_count} reviews` : 'No reviews yet'}
              </Link>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  product.stock > 0 ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
              </span>
              {(product.tags ?? []).map((tag: string) => (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs">
                  #{tag}
                </span>
              ))}
            </div>
            <div className="border-y border-slate-100 py-4">
              <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-500">About this product</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{product.description || 'Contact the seller for more information about this product.'}</p>
            </div>

            {/* Food attributes (Session 4 seam; full food system in Session 5) */}
            {foodAttrs && Object.keys(foodAttrs).length > 0 && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 p-3">
                <p className="text-xs font-semibold text-orange-700 uppercase">Food details</p>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  {Object.entries(foodAttrs).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-gray-500 capitalize">{k.replace(/_/g, ' ')}:</dt>
                      <dd className="font-medium text-gray-900">{String(v)}</dd>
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
                  <div><dt className="text-gray-500">Pricing</dt><dd>{formatNaira(unitPrice)} per {animal.pricing_unit || 'HEAD'}</dd></div>
                  <div><dt className="text-gray-500">Availability</dt><dd>{animal.availability || 'Unavailable'}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
                  {animal.fulfillment_options?.map((f: string) => <span key={f} className="rounded-full bg-white px-2 py-0.5 border">{f.replace(/_/g, ' ')}</span>)}
                  <span className={`rounded-full px-2 py-0.5 ${animal.document_status === 'VERIFIED' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>Documents: {animal.document_status}</span>
                </div>
                <p className="mt-2 text-xs text-amber-800">WMPC does not verify vendor-provided health, breed or certification data unless explicitly marked WMPC/admin verified.</p>
              </div>
            )}

            {/* Quantity + actions — Add to cart and Buy now come from the
                shared ProductActions component, exactly like every product
                card and storefront tile in the marketplace. */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-lg border border-slate-200">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-2 text-gray-600 hover:bg-gray-50"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="px-4">{qty}</span>
                <button
                  onClick={() => setQty((q) => Math.min(product.stock || 99, q + 1))}
                  className="px-3 py-2 text-gray-600 hover:bg-gray-50"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
              <ProductActions product={product} quantity={qty} layout="detail" />
            </div>
            <div className="flex flex-wrap gap-3">
              <WishlistButton productId={product.id} />
            </div>
            {/* Session 8 — Show Love (like / follow / gift) */}
            <ShowLoveButton productId={product.id} vendorId={product.vendor_id} />
            <ul className="grid gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-600 sm:grid-cols-2">
              <li>🔒 Secure checkout</li>
              <li>🛡️ Buyer protection on eligible orders</li>
              <li><Link href="/shipping" className="hover:text-primary-700 hover:underline">🚚 Delivery options at checkout</Link></li>
              <li><Link href="/returns" className="hover:text-primary-700 hover:underline">↩ Read the returns policy</Link></li>
            </ul>
          </div>
        </div>

        {/* Reviews */}
        <section id="reviews" className="mt-10 scroll-mt-24">
          <h2 className="mb-4 text-2xl font-black text-slate-900">Ratings & reviews</h2>
          <ReviewList productId={productId} reviews={reviews} onChanged={() => dispatch(fetchProductReviews(productId))} />
        </section>

        {/* Recommendations (Step 30) */}
        <Recommendations productId={productId} />

        {/* Session 5 — advanced recommendations with feedback loop */}
        <AdvancedRecommendations productId={productId} />

        {/* Step 192 (Part XVI) — similar + frequently-bought-with discovery rails */}
        <DiscoveryRail productId={productId} />
    </main>
  );
}
