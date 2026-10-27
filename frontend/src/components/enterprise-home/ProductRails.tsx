'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { addToCart } from '@/store/cartSlice';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { formatNaira } from '@/lib/constants';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { Product } from '@/types/product.types';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';

export function productImage(product: Product) { return (product.images as { images?: string[] } | null)?.images?.[0]; }
export function productHref(product: Product) { return product.id > 0 ? `/products/${product.id}` : '/products'; }

export function productPrice(product: Product) { return product.display_price ?? Number(product.price); }

function discountOf(product: Product): number {
  const current = productPrice(product);
  const original = Number(product.price);
  if (!original || original <= current) return 0;
  return Math.round(((original - current) / original) * 100);
}

function QuickView({ product, onClose }: { product: Product; onClose: () => void }) {
  const dispatch = useDispatch();
  const router = useRouter();
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);
  const price = productPrice(product);
  const add = () => dispatch(addToCart({ productId: product.id, vendorId: product.vendor_id, vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: product.name, slug: product.slug, price, image: productImage(product), maxStock: product.stock }));
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Quick view: ${product.name}`}>
      <button aria-label="Close quick view" onClick={onClose} className="absolute inset-0 h-full w-full" />
      <div className="relative grid w-full max-w-2xl gap-4 rounded-t-2xl bg-white p-5 shadow-2xl sm:grid-cols-2 sm:rounded-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
        <div className="relative aspect-square overflow-hidden rounded-xl bg-slate-50">
          {productImage(product) ? <Image src={productImage(product)!} alt={product.name} fill sizes="40vw" className="object-contain p-4" /> : <div className="flex h-full items-center justify-center text-6xl">🛍️</div>}
        </div>
        <div className="min-w-0">
          {product.vendor?.vendor_profile?.is_verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">✓ Verified seller</span>}
          <h2 className="mt-2 line-clamp-2 text-lg font-extrabold leading-snug text-slate-900">{product.name}</h2>
          <p className="mt-1 text-[11px] text-slate-500">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs"><span className="flex text-amber-400">★★★★★</span><b className="text-slate-700">{Number(product.average_rating).toFixed(1)}</b><span className="text-slate-400">({product.rating_count} reviews)</span></div>
          <p className="mt-3 text-2xl font-black text-primary-700">{formatNaira(price)}{discountOf(product) > 0 && <span className="ml-2 align-middle text-sm font-semibold text-slate-400 line-through">{formatNaira(Number(product.price))}</span>}</p>
          <p className="mt-1 text-[11px] font-semibold text-emerald-600">{Number(product.stock) > 0 ? product.flash_sale?.stock_remaining ? `Only ${product.flash_sale.stock_remaining} left at this price` : 'In stock' : 'Out of stock'}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={add} disabled={Number(product.stock) <= 0} className="flex-1 rounded-xl bg-primary-700 px-4 py-3 text-xs font-extrabold text-white transition hover:bg-primary-900 disabled:bg-slate-300">Add to Cart</button>
            <button onClick={() => { add(); router.push('/checkout'); }} disabled={Number(product.stock) <= 0} className="flex-1 rounded-xl border-2 border-primary-700 px-4 py-3 text-xs font-extrabold text-primary-700 transition hover:bg-[#E5E7EB] disabled:border-slate-200 disabled:text-slate-300">Buy Now</button>
          </div>
          <Link href={productHref(product)} className="mt-3 block text-center text-[11px] font-bold text-primary-700 underline-offset-2 hover:underline">View full details</Link>
        </div>
      </div>
    </div>
  );
}

export function EnterpriseProductCard({ product, rank, badge }: { product: Product; rank?: number; badge?: string }) {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quickView, setQuickView] = useState(false);
  const live = product.id > 0;
  const inStock = Number(product.stock) > 0;
  const price = productPrice(product);
  const discount = discountOf(product);
  const isNew = product.created_at && Date.now() - new Date(product.created_at).getTime() < 7 * 86_400_000;

  async function wishlist(event: React.MouseEvent) {
    event.preventDefault(); event.stopPropagation();
    if (!isAuthenticated) { window.location.href = '/login?next=/'; return; }
    if (!live) return;
    setBusy(true);
    try {
      if (liked) await api.delete(`/wishlist/${product.id}`); else await api.post('/wishlist', { productId: product.id });
      setLiked(value => !value);
    } finally { setBusy(false); }
  }
  function add(event?: React.MouseEvent) {
    event?.preventDefault(); event?.stopPropagation();
    if (!inStock) return;
    dispatch(addToCart({ productId: product.id, vendorId: product.vendor_id, vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: product.name, slug: product.slug, price, image: productImage(product), maxStock: product.stock }));
  }

  return (
    <div className="group relative min-w-[168px] snap-start overflow-hidden rounded-xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-1 hover:border-primary-300 hover:shadow-xl sm:min-w-0">
      <div className="relative aspect-square overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100">
        {rank !== undefined && <span className="absolute left-2 top-2 z-10 rounded-md bg-slate-900 px-1.5 py-0.5 text-[9px] font-black text-white">#{rank}</span>}
        {badge && <span className={`absolute left-2 top-2 z-10 rounded-md px-1.5 py-0.5 text-[8px] font-black text-white ${badge.startsWith('SAVE') ? 'bg-rose-600' : 'bg-primary-700'}`}>{badge}</span>}
        {isNew && !badge && <span className="absolute left-2 top-2 z-10 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[8px] font-black text-white">NEW</span>}
        {productImage(product) ? (
          <Link href={productHref(product)} tabIndex={-1} aria-hidden="true"><Image src={productImage(product)!} alt="" fill sizes="(max-width: 640px) 45vw, 220px" className="object-contain p-4 transition duration-300 group-hover:scale-105" /></Link>
        ) : <div className="flex h-full items-center justify-center text-5xl">🛍️</div>}
        <button onClick={wishlist} disabled={busy} aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'} className={`absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-110 ${liked ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'}`}><MarketplaceIcon name="heart" className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} /></button>
        <button onClick={() => setQuickView(true)} className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 translate-y-12 items-center gap-1.5 rounded-full bg-slate-900/90 px-3 py-1.5 text-[9px] font-bold text-white opacity-0 backdrop-blur transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 focus:translate-y-0 focus:opacity-100" aria-label={`Quick view ${product.name}`}><MarketplaceIcon name="search" className="h-3.5 w-3.5" />Quick View</button>
      </div>
      <div className="p-2.5 sm:p-3">
        <Link href={productHref(product)}><h3 className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4 text-slate-900 transition group-hover:text-primary-700">{product.name}</h3></Link>
        <p className="mt-0.5 truncate text-[9px] text-slate-400">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}{product.vendor?.vendor_profile?.is_verified ? ' · ✓' : ''}</p>
        <div className="mt-1.5 flex items-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><b className="text-slate-600">{Number(product.average_rating).toFixed(1)}</b><span className="text-slate-400">({product.rating_count})</span></div>
        <p className="mt-1.5 text-sm font-extrabold text-primary-700">{formatNaira(price)}{discount > 0 && <span className="ml-1.5 text-[10px] font-semibold text-slate-400 line-through">{formatNaira(Number(product.price))}</span>}</p>
        <p className="mt-1 text-[9px] font-semibold text-emerald-600">{!inStock ? 'Out of stock' : product.flash_sale?.stock_remaining != null ? `Only ${product.flash_sale.stock_remaining} left` : 'In stock'}</p>
        <button onClick={add} disabled={!inStock} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-700 py-2 text-[10px] font-extrabold text-white transition hover:bg-primary-900 disabled:bg-slate-300" aria-label={`Add ${product.name} to cart`}><MarketplaceIcon name="cart" className="h-3.5 w-3.5" />Add to Cart</button>
      </div>
      <ProductReactionButtons product={product} className="mx-3 mb-3" />
      {quickView && <QuickView product={product} onClose={() => setQuickView(false)} />}
    </div>
  );
}

export function ProductSkeletons({ count = 6 }: { count?: number }) {
  return <div className="flex gap-3 overflow-hidden">{Array.from({ length: count }).map((_, index) => <div key={index} className="min-w-[168px] flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="aspect-square animate-pulse bg-slate-100" /><div className="space-y-2 p-3"><div className="h-3 animate-pulse rounded bg-slate-100" /><div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" /><div className="h-2 w-1/2 animate-pulse rounded bg-slate-100" /><div className="h-7 animate-pulse rounded-lg bg-slate-100" /></div></div>)}</div>;
}

export function ProductRail({ title, subtitle, products, loading, href, icon, badge, rank }: { title: string; subtitle?: string; products: Product[]; loading: boolean; href: string; icon?: string; badge?: string; rank?: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">{icon && <span aria-hidden="true">{icon}</span>}{title}</h2>
          {subtitle && <p className="mt-0.5 truncate text-[10px] text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => scroll(-1)} aria-label={`Scroll ${title} left`} className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
          <button onClick={() => scroll(1)} aria-label={`Scroll ${title} right`} className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
          <Link href={href} className="ml-1 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">View All</Link>
        </div>
      </div>
      {loading ? <ProductSkeletons /> : products.length ? (
        <div ref={railRef} className="flex snap-x gap-3 overflow-x-auto pb-1 scroll-smooth">
          {products.slice(0, 12).map((product, index) => <EnterpriseProductCard key={product.id} product={product} badge={badge} rank={rank ? index + 1 : undefined} />)}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-12 text-center"><span className="text-3xl">🛍️</span><p className="mt-2 text-xs font-bold text-slate-700">Nothing here yet</p><p className="text-[10px] text-slate-500">New marketplace products will appear in this section.</p></div>
      )}
    </section>
  );
}

export function RecommendedSection({ products, loading }: { products: Product[]; loading: boolean }) {
  const isAuthenticated = useIsAuthenticated();
  const [recommended, setRecommended] = useState<Product[] | null>(null);
  useEffect(() => {
    if (!isAuthenticated) { setRecommended(null); return; }
    let cancelled = false;
    api.get('/storefront/recommendations/personalized', { params: { limit: 12 } })
      .then(res => { if (!cancelled) setRecommended(Array.isArray(res.data?.data) ? res.data.data : null); })
      .catch(() => { if (!cancelled) setRecommended(null); });
    return () => { cancelled = true; };
  }, [isAuthenticated]);
  const source = recommended ?? [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count));
  return (
    <ProductRail
      title={isAuthenticated && recommended ? 'Recommended for You' : 'Popular Right Now'}
      subtitle={isAuthenticated && recommended ? 'Personal picks based on your searches, purchases, wishlist and followed sellers.' : 'Trending products shoppers are loving across the marketplace.'}
      products={source} loading={loading} href="/products" icon="✨"
    />
  );
}

export function BestSellers({ products, loading }: { products: Product[]; loading: boolean }) {
  const sorted = [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count));
  return <ProductRail title="Best Sellers" subtitle="The most purchased products on WMPC right now." products={sorted} loading={loading} href="/products?sort=best-selling" icon="🏆" rank />;
}

export function NewArrivals({ products, loading }: { products: Product[]; loading: boolean }) {
  const sorted = [...products].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return <ProductRail title="New Arrivals" subtitle="Freshly listed products from verified sellers." products={sorted} loading={loading} href="/products?sort=newest" icon="🆕" badge="NEW" />;
}

export function HighlyRated({ products, loading }: { products: Product[]; loading: boolean }) {
  const sorted = [...products].filter(product => Number(product.rating_count) > 0).sort((a, b) => Number(b.average_rating) - Number(a.average_rating));
  return <ProductRail title="Highly Rated" subtitle="Products with strong verified customer reviews." products={sorted} loading={loading} href="/products?sort=highest-rated" icon="⭐" />;
}
