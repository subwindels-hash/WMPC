'use client';

import Link from 'next/link';
import Image from 'next/image';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import type { Product } from '@/types/product.types';

/**
 * One search result card — the shared presentation for EVERY search mode.
 *
 * Text, voice, image, barcode and AI results all render through this card (the
 * AI assistant has its own grounded row layout), so a shopper sees the same
 * listing information — image, price in its own currency, vendor, rating and a
 * working link — no matter how the query arrived. Extracted from
 * UnifiedSearchResults so the new modes reuse the existing design instead of
 * inventing a second card.
 */
export default function SearchResultCard({ product, service = false, position, onProductClick, badge }: {
  product: Product;
  service?: boolean;
  position: number;
  onProductClick?: (product: Product, position: number) => void;
  /** Optional mode badge, e.g. "88% visual match" or "Matched by EAN-13". */
  badge?: string;
}) {
  const image = product.images?.images?.[0];
  const vendor = product.vendor?.vendor_profile;
  const href = service ? `/services/${product.id}` : `/products/${product.id}`;
  const track = () => onProductClick?.(product, position);
  return (
    <article className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {badge && (
        <span className="absolute left-2 top-2 z-10 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
          {badge}
        </span>
      )}
      <Link href={href} onClick={track} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600">
        {/* next/image (not a bare <img>) — carried over from the catalog
            performance work on main when this card was extracted, so search
            results get the same optimisation and lazy-loading as the rest of
            the marketplace. `fill` needs a positioned parent, hence the span. */}
        {image
          ? <span className="relative block h-40 w-full bg-slate-100">
              <Image src={image} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" loading="lazy" />
            </span>
          : <div className="flex h-32 items-center justify-center bg-slate-50 text-3xl" aria-hidden="true">{service ? '🛠️' : '🛍️'}</div>}
        <div className="p-4">
          <span className="text-[10px] font-bold uppercase tracking-wide text-primary-700">
            {service ? (product.product_type === 'BOOKING' ? 'Bookable service' : 'Professional service') : (product.product_type || 'Marketplace listing')}
          </span>
          <h3 className="mt-1 line-clamp-2 text-sm font-extrabold text-slate-900">{product.name}</h3>
          <p className="mt-1 line-clamp-3 min-h-12 text-xs leading-5 text-slate-600">
            {product.description || (service ? 'See the published service details and contact the provider.' : 'View the published listing for full details.')}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-slate-500">
              {vendor?.business_name || 'WMPC vendor'}{vendor?.is_verified ? ' · ✓ Verified' : ''}
            </span>
            <strong className="shrink-0 text-sm text-slate-900"><LocalizedPrice amount={Number(product.price)} currency={product.currency} /></strong>
          </div>
          {Number(product.rating_count) > 0 && (
            <p className="mt-1 text-xs text-amber-800">
              ★ {Number(product.average_rating).toFixed(1)} <span className="text-slate-500">({product.rating_count} reviews)</span>
            </p>
          )}
          {Number(product.stock) === 0 && (
            <p className="mt-1 text-[11px] font-semibold text-rose-700">Currently out of stock</p>
          )}
        </div>
      </Link>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
        <Link href={href} onClick={track} className="text-xs font-bold text-primary-700">
          {service ? (product.product_type === 'BOOKING' ? 'View & request booking →' : 'View service →') : 'View listing →'}
        </Link>
        {product.vendor_id > 0 && (
          <Link href={`/stores/${product.vendor_id}`} className="text-xs font-semibold text-slate-600 hover:underline">Provider profile</Link>
        )}
      </div>
    </article>
  );
}

export function ResultGrid({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div aria-label={label} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </div>
  );
}
