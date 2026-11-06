'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { addToCart } from '@/store/cartSlice';
import api from '@/lib/api';
import { formatNaira, formatPrice } from '@/lib/constants';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { Product } from '@/types/product.types';

/**
 * Product imagery with a festive fallback. If a remote image fails (offline
 * preview, expired CDN asset, vendor deleted the file) the card degrades to a
 * gift placeholder instead of an empty box.
 */
export function FestiveImage({ src, alt, sizes, priority, className = '' }: { src?: string; alt: string; sizes: string; priority?: boolean; className?: string }) {
  const [failed, setFailed] = useState(!src);
  if (!src || failed) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-red-50 via-white to-emerald-50 text-4xl" aria-hidden="true">🎁</span>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} loading={priority ? undefined : 'lazy'} onError={() => setFailed(true)} className={className} />;
}

/* §25 — Christmas product cards: image (+ secondary on hover), wishlist,
   compare, quick view, name, brand/seller, verification, rating, reviews,
   price, original price, discount, delivery info, stock, Add to Cart, Buy Now. */

export function productImages(product: Product): string[] {
  return (product.images as { images?: string[] } | null)?.images ?? [];
}
export function productImage(product: Product) { return productImages(product)[0]; }
export function productHref(product: Product) { return product.id > 0 ? `/products/${product.id}` : '/products'; }
export function productPrice(product: Product) { return product.display_price ?? Number(product.price); }
export function productDiscount(product: Product): number {
  const current = productPrice(product);
  const original = Number(product.price);
  if (!original || original <= current) return 0;
  return Math.round(((original - current) / original) * 100);
}

/** Percentage of the original stock already sold (§21 stock/progress). */
export function percentSold(product: Product): number {
  const remaining = product.flash_sale?.stock_remaining ?? Number(product.stock);
  const total = Math.max(remaining + Number(product.sales_count || 0), remaining + 1);
  return Math.max(4, Math.min(96, Math.round((Number(product.sales_count || 0) / total) * 100)));
}

export function ChristmasQuickView({ product, onClose }: { product: Product; onClose: () => void }) {
  const dispatch = useDispatch();
  const router = useRouter();
  const images = productImages(product);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);

  const price = productPrice(product);
  const discount = productDiscount(product);
  function add() {
    dispatch(addToCart({
      productId: product.id, vendorId: product.vendor_id,
      vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor',
      name: product.name, slug: product.slug, price, image: productImage(product), maxStock: product.stock,
    }));
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Quick view: ${product.name}`}>
      <button aria-label="Close quick view" onClick={onClose} className="absolute inset-0 h-full w-full" />
      <div className="relative grid w-full max-w-2xl gap-4 rounded-t-3xl border border-red-100 bg-white p-5 shadow-2xl sm:grid-cols-2 sm:rounded-3xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
        <div>
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-gradient-to-br from-red-50 to-emerald-50">
            <FestiveImage src={images[active]} alt={product.name} sizes="40vw" className="object-contain p-4" />
            {discount > 0 && <span className="absolute left-2 top-2 rounded-lg bg-[#c1121f] px-2 py-1 text-[10px] font-black text-white">-{discount}%</span>}
          </div>
          {images.length > 1 && (
            <div className="mt-2 flex gap-1.5">
              {images.slice(0, 4).map((image, position) => (
                <button key={image} onClick={() => setActive(position)} aria-label={`Show image ${position + 1}`} className={`relative h-12 w-12 overflow-hidden rounded-lg ring-2 ${position === active ? 'ring-[#c1121f]' : 'ring-slate-200'}`}>
                  <Image src={image} alt="" fill sizes="48px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          {product.vendor?.vendor_profile?.is_verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700">✓ Verified Christmas seller</span>}
          <h2 className="mt-2 line-clamp-2 text-lg font-black leading-snug text-slate-900">{product.name}</h2>
          <p className="mt-1 text-[11px] text-slate-500">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs"><span className="flex text-amber-400" aria-hidden="true">★★★★★</span><b className="text-slate-700">{Number(product.average_rating).toFixed(1)}</b><span className="text-slate-400">({product.rating_count} reviews)</span></div>
          <p className="mt-3 text-2xl font-black text-[#c1121f]">
            {formatNaira(price)}
            {discount > 0 && <span className="ml-2 align-middle text-sm font-semibold text-slate-400 line-through">{formatNaira(Number(product.price))}</span>}
          </p>
          <p className="mt-1 text-[11px] font-bold text-emerald-700">🚚 Free Christmas delivery on qualifying orders</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-600">{Number(product.stock) > 0 ? `In stock · ${percentSold(product)}% sold` : 'Out of stock'}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={add} disabled={Number(product.stock) <= 0} className="flex-1 rounded-xl bg-[#c1121f] px-4 py-3 text-xs font-black text-white transition hover:bg-[#9b0f1c] disabled:bg-slate-300">Add to Cart</button>
            <button onClick={() => { add(); router.push('/checkout'); }} disabled={Number(product.stock) <= 0} className="flex-1 rounded-xl border-2 border-[#14532d] px-4 py-3 text-xs font-black text-[#14532d] transition hover:bg-emerald-50 disabled:border-slate-200 disabled:text-slate-300">Buy Now</button>
          </div>
          <Link href={productHref(product)} className="mt-3 block text-center text-[11px] font-black text-[#14532d] underline-offset-2 hover:underline">View full details</Link>
        </div>
      </div>
    </div>
  );
}

export default function ChristmasProductCard({ product, badge, rank, variant = 'grid' }: { product: Product; badge?: string; rank?: number; variant?: 'grid' | 'rail' }) {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quickView, setQuickView] = useState(false);
  const [compared, setCompared] = useState(false);

  const images = productImages(product);
  const inStock = Number(product.stock) > 0;
  const price = productPrice(product);
  const discount = productDiscount(product);

  async function wishlist(event: React.MouseEvent) {
    event.preventDefault(); event.stopPropagation();
    if (!isAuthenticated) { window.location.href = '/login?next=/'; return; }
    if (product.id <= 0) { setLiked(value => !value); return; }
    setBusy(true);
    try {
      if (liked) await api.delete(`/wishlist/${product.id}`);
      else await api.post('/wishlist', { productId: product.id, list: 'christmas' });
      setLiked(value => !value);
    } catch { /* surfaced by the wishlist page */ } finally { setBusy(false); }
  }

  function compare(event: React.MouseEvent) {
    event.preventDefault(); event.stopPropagation();
    try {
      const raw = window.sessionStorage.getItem('wmpc:compare');
      const list: number[] = raw ? JSON.parse(raw) : [];
      const next = list.includes(product.id) ? list.filter(id => id !== product.id) : [...list, product.id].slice(-4);
      window.sessionStorage.setItem('wmpc:compare', JSON.stringify(next));
      setCompared(next.includes(product.id));
    } catch { /* ignore */ }
  }

  function add(event?: React.MouseEvent) {
    event?.preventDefault(); event?.stopPropagation();
    if (!inStock) return;
    dispatch(addToCart({
      productId: product.id, vendorId: product.vendor_id,
      vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor',
      name: product.name, slug: product.slug, price, image: images[0], maxStock: product.stock,
    }));
  }

  return (
    <div className={`group relative flex snap-start flex-col overflow-hidden rounded-2xl border border-red-100 bg-white transition duration-200 hover:-translate-y-1 hover:border-[#c1121f]/40 hover:shadow-xl ${variant === 'rail' ? 'w-[168px] shrink-0 sm:w-[196px]' : 'w-full min-w-0'}`}>
      <div className="relative aspect-square overflow-hidden bg-gradient-to-br from-red-50/70 to-emerald-50/60">
        {rank !== undefined && <span className="absolute left-2 top-2 z-10 rounded-md bg-[#14532d] px-1.5 py-0.5 text-[9px] font-black text-white">#{rank}</span>}
        {discount > 0 && rank === undefined && <span className="absolute left-2 top-2 z-10 rounded-md bg-[#c1121f] px-1.5 py-0.5 text-[9px] font-black text-white shadow">-{discount}%</span>}
        {badge && discount === 0 && rank === undefined && <span className="absolute left-2 top-2 z-10 rounded-md bg-[#14532d] px-1.5 py-0.5 text-[8px] font-black text-white">{badge}</span>}
        <Link href={productHref(product)} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
          <FestiveImage src={images[0]} alt="" sizes="(max-width: 640px) 45vw, 220px" className={`object-contain p-3 transition duration-500 ${images[1] ? 'group-hover:opacity-0' : 'group-hover:scale-105'}`} />
          {images[1] && <FestiveImage src={images[1]} alt="" sizes="(max-width: 640px) 45vw, 220px" className="object-contain p-3 opacity-0 transition duration-500 group-hover:opacity-100" />}
        </Link>

        <div className="absolute right-2 top-2 z-10 flex flex-col gap-1.5">
          <button onClick={wishlist} disabled={busy} aria-label={liked ? `Remove ${product.name} from Christmas wishlist` : `Add ${product.name} to Christmas wishlist`} aria-pressed={liked} className={`flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-110 ${liked ? 'text-[#c1121f]' : 'text-slate-500 hover:text-[#c1121f]'}`}>
            <MarketplaceIcon name="heart" className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} />
          </button>
          <button onClick={compare} aria-label={`Compare ${product.name}`} aria-pressed={compared} className={`flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[11px] font-black shadow-sm opacity-0 transition hover:scale-110 focus:opacity-100 group-hover:opacity-100 ${compared ? 'text-[#14532d]' : 'text-slate-500'}`}>
            ⇄
          </button>
        </div>
        <button onClick={() => setQuickView(true)} className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 translate-y-12 items-center gap-1.5 rounded-full bg-[#14532d]/95 px-3 py-1.5 text-[9px] font-black text-white backdrop-blur transition duration-200 group-hover:translate-y-0 focus:translate-y-0" aria-label={`Quick view ${product.name}`}>
          <MarketplaceIcon name="search" className="h-3.5 w-3.5" />Quick View
        </button>
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <Link href={productHref(product)}>
          <h3 className="line-clamp-2 min-h-8 text-[11px] font-bold leading-4 text-slate-900 transition group-hover:text-[#c1121f]">{product.name}</h3>
        </Link>
        <p className="mt-0.5 truncate text-[9px] text-slate-400">
          {product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}
          {product.vendor?.vendor_profile?.is_verified && <span className="ml-1 text-emerald-600" title="Verified seller">✓</span>}
        </p>
        <div className="mt-1 flex items-center gap-1 text-[9px]">
          <span className="flex text-amber-400" aria-hidden="true">★★★★★</span>
          <b className="text-slate-600">{Number(product.average_rating).toFixed(1)}</b>
          <span className="text-slate-400">({product.rating_count})</span>
        </div>
        <p className="mt-1.5 text-sm font-black text-[#c1121f]">
          {formatNaira(price)}
          {discount > 0 && <span className="ml-1.5 text-[10px] font-semibold text-slate-400 line-through">{formatNaira(Number(product.price))}</span>}
        </p>
        <p className="mt-0.5 text-[9px] font-bold text-emerald-700">🚚 {price >= 25000 ? 'Free Christmas delivery' : `Delivery from ${formatPrice(1500, 'NGN')}`}</p>
        <p className="text-[9px] font-semibold text-slate-500">{inStock ? `${percentSold(product)}% sold` : 'Out of stock'}</p>
        <button onClick={add} disabled={!inStock} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#c1121f] py-2 text-[10px] font-black text-white transition hover:bg-[#9b0f1c] disabled:bg-slate-300" aria-label={`Add ${product.name} to cart`}>
          <MarketplaceIcon name="cart" className="h-3.5 w-3.5" />Add to Cart
        </button>
      </div>
      <ProductReactionButtons product={product} className="mx-3 mb-3" />
      {quickView && <ChristmasQuickView product={product} onClose={() => setQuickView(false)} />}
    </div>
  );
}

export function ChristmasProductSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="w-[168px] shrink-0 overflow-hidden rounded-2xl border border-red-100 bg-white sm:w-[196px]">
          <div className="aspect-square animate-pulse bg-red-50" />
          <div className="space-y-2 p-3">
            <div className="h-3 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-7 animate-pulse rounded-lg bg-red-50" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shared festive section shell with a scrollable product rail. */
export function ChristmasRail({
  title, subtitle, icon, products, loading, href, viewAllLabel = 'View All', rank, emptyText,
}: {
  title: string; subtitle?: string; icon?: string; products: Product[]; loading: boolean;
  href: string; viewAllLabel?: string; rank?: boolean; emptyText?: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 340, behavior: 'smooth' });
  return (
    <section className="rounded-3xl border border-red-100 bg-white p-3 shadow-lg sm:p-5" aria-label={title}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-black tracking-tight text-slate-900 sm:text-lg">
            {icon && <span aria-hidden="true">{icon}</span>}{title}
          </h2>
          {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => scroll(-1)} aria-label={`Scroll ${title} left`} className="hidden h-8 w-8 items-center justify-center rounded-full border border-red-200 text-[#c1121f] transition hover:bg-red-50 sm:flex"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
          <button onClick={() => scroll(1)} aria-label={`Scroll ${title} right`} className="hidden h-8 w-8 items-center justify-center rounded-full border border-red-200 text-[#c1121f] transition hover:bg-red-50 sm:flex"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
          <Link href={href} className="rounded-full border border-[#14532d]/25 px-3.5 py-1.5 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">{viewAllLabel} →</Link>
        </div>
      </div>
      {loading ? <ChristmasProductSkeletons /> : products.length ? (
        <div ref={railRef} className="flex snap-x gap-3 overflow-x-auto pb-1 scroll-smooth">
          {products.slice(0, 12).map((product, index) => (
            <ChristmasProductCard key={product.id} product={product} variant="rail" rank={rank ? index + 1 : undefined} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-red-50/60 py-12 text-center">
          <span className="text-3xl" aria-hidden="true">🎁</span>
          <p className="mt-2 text-xs font-black text-slate-700">Nothing here yet</p>
          <p className="text-[10px] text-slate-500">{emptyText || 'Festive products will appear as vendors publish their Christmas listings.'}</p>
        </div>
      )}
    </section>
  );
}
