'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProductDetail, fetchProductReviews } from '@/store/session3Slices';
import { addToCart } from '@/store/cartSlice';
import WishlistButton from '@/components/wishlist/WishlistButton';
import ShowLoveButton from '@/components/showLove/ShowLoveButton';
import ApplauseButton from '@/components/applause/ApplauseButton';
import ReviewList from '@/components/reviews/ReviewList';
import Recommendations from '@/components/storefront/Recommendations';
import AdvancedRecommendations from '@/components/recommendations/AdvancedRecommendations';
import DiscoveryRail from '@/components/products/DiscoveryRail';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import JsonLd from '@/components/seo/JsonLd';
import Button from '@/components/ui/Button';
import { formatNaira } from '@/lib/constants';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = Number(params.id);
  const dispatch = useDispatch<any>();
  const { detail } = useSelector((state: RootState) => state.products);
  const { reviews } = useSelector((state: RootState) => state.reviews);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    dispatch(fetchProductDetail(productId));
    dispatch(fetchProductReviews(productId));
    // Session 5 — record a product view for "customers also viewed" + personalization (best-effort).
    api.post(`/storefront/products/${productId}/view`).catch(() => undefined);
    return () => undefined;
  }, [dispatch, productId]);

  if (!detail) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-slate-500 sm:px-6 lg:px-8">
        Loading product…
      </div>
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

  // Deep Batch 2 (Session 4): Buy Now routes through the checkout flow —
  // inherits server-authoritative pricing, idempotency keys, shipping
  // address capture and shipping-zone validation (the previous direct
  // POST /orders created addressless, keyless orders that could duplicate).
  function buyNow() {
    addCart();
    router.push('/checkout');
  }

  function addCart() {
    dispatch(
      addToCart({
        productId: product.id,
        vendorId: product.vendor_id,
        vendorName,
        name: product.name,
        slug: product.slug,
        price: unitPrice,
        image: images[0],
        maxStock: product.stock,
        quantity: qty,
      })
    );
    toast.success('Added to cart');
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <Link href="/" className="hover:text-violet-700">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/products" className="hover:text-violet-700">Shop</Link>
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
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="aspect-square bg-gray-100 relative">
                {images[0] ? (
                  <Image
                    src={images[0]}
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
                  <div key={i} className="h-20 w-20 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0 relative">
                    <Image src={src} alt={`${product.name} ${i + 1}`} fill sizes="80px" className="object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{product.name}</h1>
              <p className="text-sm text-gray-500">{vendorName}</p>
            </div>
            <LocationIndicator vendorName={vendorName} />
            <div className="flex items-center gap-3 flex-wrap">
              {flash && product.display_price != null ? (
                <>
                  <span className="text-3xl font-bold text-red-600">{formatNaira(unitPrice)}</span>
                  <span className="text-lg text-gray-400 line-through">{formatNaira(Number(product.price))}</span>
                  <span className="text-xs font-semibold bg-red-100 text-red-700 px-2 py-1 rounded-full">
                    ⚡ Flash sale ends {new Date(flash.ends_at).toLocaleString()}
                    {flash.stock_remaining !== null ? ` · ${flash.stock_remaining} left` : ''}
                  </span>
                </>
              ) : (
                <span className="text-3xl font-bold text-primary-700">{formatNaira(Number(product.price))}</span>
              )}
              <span className="text-sm text-gray-500">
                ⭐ {product.average_rating} ({product.rating_count} reviews)
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  product.stock > 0 ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
              </span>
              {product.tags.map((tag: string) => (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs">
                  #{tag}
                </span>
              ))}
            </div>
            <p className="text-gray-700">{product.description || 'No description provided.'}</p>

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

            {/* Quantity + actions */}
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center rounded-lg border border-gray-200">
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
              <Button variant="secondary" onClick={addCart} disabled={product.stock === 0}>
                Add to cart
              </Button>
            </div>
            <div className="flex gap-3">
              <Button onClick={buyNow} disabled={product.stock === 0}>
                Buy now · {formatNaira(unitPrice * qty)}
              </Button>
              <WishlistButton productId={product.id} />
            </div>
            {/* Session 8 — Show Love (like / follow / gift) */}
            <ShowLoveButton productId={product.id} vendorId={product.vendor_id} />
          </div>
        </div>

        {/* Reviews */}
        <div className="mt-10">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Ratings & reviews</h2>
          <ReviewList productId={productId} reviews={reviews} onChanged={() => dispatch(fetchProductReviews(productId))} />
        </div>

        {/* Recommendations (Step 30) */}
        <Recommendations productId={productId} />

        {/* Session 5 — advanced recommendations with feedback loop */}
        <AdvancedRecommendations productId={productId} />

        {/* Step 192 (Part XVI) — similar + frequently-bought-with discovery rails */}
        <DiscoveryRail productId={productId} />
    </div>
  );
}
