'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { addToCart } from '@/store/cartSlice';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import { shuffleProducts } from '@/lib/shuffleProducts';
import MarketplaceIcon from './MarketplaceIcon';
import type { Product } from '@/types/product.types';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import type { HomeAnnouncement } from './types';

function productImage(product: Product) { return (product.images as { images?: string[] } | null)?.images?.[0]; }

export function MarketplaceProductCard({ product }: { product: Product }) {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setPrefsTick] = useState(0);
  useEffect(() => {
    const onPrefs = () => setPrefsTick((t) => t + 1);
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, []);
  const liveProduct = product.id > 0;
  const inStock = Number(product.stock) > 0;
  const href = liveProduct ? `/products/${product.id}` : '/products';
  const price = product.display_price ?? Number(product.price);
  async function wishlist(event: React.MouseEvent) {
    event.preventDefault(); event.stopPropagation();
    if (!isAuthenticated) { window.location.href = '/login?next=/'; return; }
    setBusy(true);
    try { if (liked) await api.delete(`/wishlist/${product.id}`); else await api.post('/wishlist', { productId: product.id }); setLiked(value => !value); }
    finally { setBusy(false); }
  }
  function cart(event: React.MouseEvent) {
    event.preventDefault(); event.stopPropagation();
    if (!liveProduct) { window.location.href = '/products'; return; }
    if (!inStock) return;
    if (product.variations?.length || product.variant_options) { window.location.href = `/products/${product.id}`; return; }
    dispatch(addToCart({ productId: product.id, vendorId: product.vendor_id, vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: product.name, slug: product.slug, price, image: productImage(product), maxStock: product.stock, isDemo: product.is_demo }));
  }
  return (
    <article className="group relative flex h-full w-full min-w-[158px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-lg sm:min-w-0">
      <div className="relative aspect-[1.12/1] overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100">
        <Link href={href} className="block h-full" aria-label={`View ${product.name}`}>
          {productImage(product) ? <Image src={productImage(product)!} alt={product.name} fill sizes="(max-width: 640px) 44vw, 16vw" className="object-contain p-3 transition duration-300 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-4xl">🛍️</div>}
        </Link>
        <button onClick={wishlist} disabled={busy} aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'} className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-sm ${liked ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'}`}><MarketplaceIcon name="heart" className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} /></button>
        {product.flash_sale && <span className="absolute left-2 top-2 rounded bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white">DEAL</span>}
        {!inStock && <span className="absolute bottom-2 left-2 rounded bg-slate-800 px-1.5 py-0.5 text-[8px] font-bold text-white">OUT OF STOCK</span>}
        <button onClick={cart} disabled={!inStock} className="absolute bottom-2 right-2 flex h-8 w-8 translate-y-12 items-center justify-center rounded-full bg-primary-700 text-white shadow-md transition group-hover:translate-y-0 focus:translate-y-0 disabled:cursor-not-allowed disabled:bg-slate-400" aria-label={`Add ${product.name} to cart`}><MarketplaceIcon name="cart" className="h-4 w-4" /></button>
      </div>
      <Link href={href} className="block flex-1 p-3">
        <h3 className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4 text-slate-900">{product.name}</h3>
        {product.is_demo && <span className="text-[9px] font-bold text-amber-800">DEMO · sample offer</span>}
        <p className="mt-1 text-xs font-extrabold text-primary-700">{formatNaira(price)}</p>
        {product.flash_sale && <p className="text-[9px] text-slate-400 line-through">{formatNaira(Number(product.price))}</p>}
        <div className="mt-2 flex items-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><strong className="text-slate-600">{Number(product.average_rating).toFixed(1)}</strong><span className="text-slate-400">({product.rating_count})</span></div>
        <p className="mt-1 truncate text-[8px] text-slate-400">{product.vendor?.vendor_profile?.business_name || 'Verified WMPC Vendor'}</p>
      </Link>
      <ProductReactionButtons product={product} className="mx-3 mb-3" />
    </article>
  );
}

const TWO_LINE_GRID_CLASSES =
  'grid min-w-0 flex-1 grid-flow-col grid-rows-2 auto-cols-[calc((100%_-_0.5rem)/2)] sm:auto-cols-[calc((100%_-_1rem)/3)] md:auto-cols-[calc((100%_-_1.5rem)/4)] lg:auto-cols-[calc((100%_-_2.5rem)/6)] gap-2';

export function ProductSkeletons({ rows = 1 }: { rows?: 1 | 2 } = {}) {
  const count = rows === 2 ? 12 : 6;
  return (
    <div className={rows === 2 ? `${TWO_LINE_GRID_CLASSES} overflow-hidden` : 'flex gap-2 overflow-hidden'}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-200">
          <div className="aspect-square animate-pulse bg-slate-100" />
          <div className="space-y-2 p-3">
            <div className="h-3 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

const MAX_FEATURED_PRODUCTS = 24;

export function FeaturedProducts({ products, loading }: { products: Product[]; loading: boolean }) {
  const featured = useMemo(() => shuffleProducts(products).slice(0, MAX_FEATURED_PRODUCTS), [products]);
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });

  return (
    <section aria-labelledby="featured-products-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="featured-products-heading" className="text-sm font-extrabold text-slate-900">Featured Products</h2>
        <Link href="/products" className="text-[10px] font-bold text-primary-700">View All</Link>
      </div>
      {loading ? (
        <ProductSkeletons rows={2} />
      ) : featured.length ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Scroll featured products left"
            onClick={() => scroll(-1)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 transition hover:border-primary-300 hover:text-primary-700"
          >
            ‹
          </button>
          <div
            ref={railRef}
            data-testid="featured-products-rail"
            className={`${TWO_LINE_GRID_CLASSES} snap-x overflow-x-auto pb-2 scroll-smooth`}
          >
            {featured.map(product => (
              <div key={product.id} className="flex min-w-0 snap-start">
                <MarketplaceProductCard product={product} />
              </div>
            ))}
          </div>
          <button
            type="button"
            aria-label="Scroll featured products right"
            onClick={() => scroll(1)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 transition hover:border-primary-300 hover:text-primary-700"
          >
            ›
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-16 text-center">
          <span className="text-3xl">🛍️</span>
          <p className="mt-2 text-xs font-bold text-slate-700">No featured products yet</p>
          <p className="text-[10px] text-slate-500">Published marketplace products will appear here.</p>
        </div>
      )}
    </section>
  );
}

function shortDate(value?: string) { return value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
export function AnnouncementsPanel({ announcements, loading = false }: { announcements: HomeAnnouncement[]; loading?: boolean }) {
  return <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold text-slate-900">Announcements</h2><Link href="/notification-center" className="text-[10px] font-bold text-primary-700">View All</Link></div>{loading ? <div className="mt-3 space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100"/>)}</div> : announcements.length ? <div className="mt-2 divide-y divide-slate-100">{announcements.slice(0, 3).map(item => <Link key={item.id} href={item.internal_url || item.cta_destination || '/notification-center'} className="flex gap-2 py-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-sm">{item.icon || '📣'}</span><span className="min-w-0"><strong className="block truncate text-[10px] text-slate-900">{item.title}</strong><span className="line-clamp-2 text-[9px] leading-4 text-slate-500">{item.message}</span><span className="mt-0.5 block text-[8px] text-slate-400">{shortDate(item.start_at || item.created_at)}</span></span></Link>)}</div> : <div className="mt-3 rounded-lg bg-slate-50 py-10 text-center text-[10px] text-slate-500">No announcements right now.</div>}<Link href="/notification-center" className="mt-3 block border-t border-slate-100 pt-3 text-center text-[9px] font-bold text-primary-700">See All Announcements</Link></aside>;
}
