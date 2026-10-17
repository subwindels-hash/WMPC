'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';
import ProductActions from './ProductActions';

export default function ProductCard({ product, onClick }: { product: Product; onClick?: () => void }) {
  const image = (product.images as { images?: string[] } | null)?.images?.[0];

  // Session 6 Deep Batch 2 — flash-sale display. display_price is the exact
  // price checkout charges (same effective price the order engine computes);
  // the base price is struck through so the discount is honest and visible.
  const flash = product.flash_sale ?? null;
  const displayPrice = product.display_price ?? null;

  // The card is an <article>, not one giant <a>: every product grid must offer
  // Add to cart + Buy now, and interactive controls cannot be nested inside an
  // anchor. The image/title link still opens the product page.
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg">
      <Link href={`/products/${product.id}`} onClick={onClick} className="block">
        <div className="relative aspect-square overflow-hidden bg-slate-100">
          {image ? (
            <Image
              src={image}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <Image src="/images/marketplace-fallback.png" alt={`${product.name} image coming soon`} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover opacity-80" />
          )}
          {flash && displayPrice !== null && (
            <span className="absolute left-2 top-2 rounded-full bg-rose-600 px-2 py-1 text-[10px] font-black text-white shadow">
              ⚡ FLASH {flash.stock_remaining !== null && flash.stock_remaining <= 10 ? `• ${flash.stock_remaining} left` : ''}
            </span>
          )}
          {product.stock === 0 && (
            <span className="absolute right-2 top-2 rounded-full bg-slate-900/80 px-2 py-1 text-[10px] font-bold text-white">Out of stock</span>
          )}
        </div>
        <div className="p-3.5 pb-2">
          <div className="flex items-center gap-1 truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span className="truncate">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</span>
            {product.vendor?.vendor_profile?.is_verified && <span aria-label="Verified vendor" className="text-emerald-600">✓</span>}
          </div>
          <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-slate-900 group-hover:text-primary-700">{product.name}</h3>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            {flash && displayPrice !== null ? (
              <span className="flex items-baseline gap-1.5">
                <span className="text-sm font-black text-rose-600">{formatNaira(displayPrice)}</span>
                <span className="text-[11px] text-slate-400 line-through">{formatNaira(Number(product.price))}</span>
              </span>
            ) : (
              <span className="text-sm font-black text-slate-900">{formatNaira(Number(product.price))}</span>
            )}
            <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
              ★ {product.average_rating}
              <span className="font-medium text-amber-600/70">({product.rating_count})</span>
            </span>
          </div>
        </div>
      </Link>
      <div className="mt-auto px-3.5 pb-3.5 pt-1">
        <ProductActions product={product} layout="card" />
      </div>
    </article>
  );
}
