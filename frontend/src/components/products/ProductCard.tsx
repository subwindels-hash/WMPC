'use client';

import Link from 'next/link';
import { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';

export default function ProductCard({ product }: { product: Product }) {
  const image = (product.images as { images?: string[] } | null)?.images?.[0];

  return (
    <Link
      href={`/products/${product.id}`}
      className="group bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow duration-200"
    >
      <div className="aspect-square bg-gray-100 overflow-hidden">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl">🛍️</div>
        )}
      </div>
      <div className="p-3">
        <div className="text-xs text-gray-500 truncate">{product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</div>
        <h3 className="text-sm font-medium text-gray-900 line-clamp-2 min-h-[2.5rem]">{product.name}</h3>
        <div className="mt-1 flex items-center justify-between">
          <span className="font-semibold text-primary-700">{formatNaira(Number(product.price))}</span>
          <span className="text-xs text-gray-500">
            ⭐ {product.average_rating} ({product.rating_count})
          </span>
        </div>
      </div>
    </Link>
  );
}
