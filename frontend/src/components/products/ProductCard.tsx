'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';

export default function ProductCard({ product, onClick }: { product: Product; onClick?: () => void }) {
  const image = (product.images as { images?: string[] } | null)?.images?.[0];

  // Session 6 Deep Batch 2 — flash-sale display. display_price is the exact
  // price checkout charges (same effective price the order engine computes);
  // the base price is struck through so the discount is honest and visible.
  const flash = product.flash_sale ?? null;
  const displayPrice = product.display_price ?? null;

  return (
    <Link
      href={`/products/${product.id}`}
      onClick={onClick}
      className="group bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow duration-200"
    >
      <div className="aspect-square bg-gray-100 overflow-hidden relative">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <Image src="/images/marketplace-fallback.png" alt={`${product.name} image coming soon`} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover opacity-80" />
        )}
        {flash && displayPrice !== null && (
          <span className="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded-full shadow">
            ⚡ FLASH {flash.stock_remaining !== null && flash.stock_remaining <= 10 ? `• ${flash.stock_remaining} left` : ''}
          </span>
        )}
      </div>
      <div className="p-3">
        <div className="text-xs text-gray-500 truncate">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</div>
        <h3 className="text-sm font-medium text-gray-900 line-clamp-2 min-h-[2.5rem]">{product.name}</h3>
        <div className="mt-1 flex items-center justify-between">
          {flash && displayPrice !== null ? (
            <span className="flex items-baseline gap-1.5">
              <span className="font-semibold text-red-600">{formatNaira(displayPrice)}</span>
              <span className="text-xs text-gray-400 line-through">{formatNaira(Number(product.price))}</span>
            </span>
          ) : (
            <span className="font-semibold text-primary-700">{formatNaira(Number(product.price))}</span>
          )}
          <span className="text-xs text-gray-500">
            ⭐ {product.average_rating} ({product.rating_count})
          </span>
        </div>
      </div>
    </Link>
  );
}
