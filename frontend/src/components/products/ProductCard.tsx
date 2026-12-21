'use client';
import { formatPrice } from '@/lib/money';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Product } from '@/types/product.types';
import ProductActions from './ProductActions';
import CompareButton from './CompareButton';
import ProductReactionButtons from './ProductReactionButtons';
import { SupplierVerificationBadge } from '@/components/marketplace/SupplierCard';
import { formatMoney } from '@/components/marketplace/formatMoney';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import styles from '@/components/marketplace/marketplace.module.css';

/** Shared catalog/search/store card. Purchasing still goes through ProductActions. */
export default function ProductCard({ product, onClick, catalogDetails = true, showDiscountPercentage = false, className = '', compact = false }: { product: Product; onClick?: () => void; catalogDetails?: boolean; showDiscountPercentage?: boolean; className?: string; compact?: boolean }) {
  const [, setPrefsTick] = useState(0);
  useEffect(() => {
    const onPrefs = () => setPrefsTick((t) => t + 1);
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, []);
  const image = product.images?.images?.[0];
  const serviceListing = ['SERVICE', 'BOOKING'].includes(String(product.product_type).toUpperCase());
  const listingHref = serviceListing ? `/services/${product.id}` : `/products/${product.id}`;
  const price = product.display_price ?? Number(product.price);
  const basePrice = Number(product.price);
  const discounted = basePrice > 0 && price < basePrice;
  const discountPercentage = discounted ? Math.round(((basePrice - price) / basePrice) * 100) : 0;
  const metaClass = compact ? 'mx-2 mb-2' : 'mx-3 mb-3';
  return <article className={`${styles.card} ${compact ? styles.compactCard : ''} ${className}`.replace(/\s+/g, ' ').trim()}>
    <Link href={listingHref} onClick={onClick} className="block">
      <div className={styles.cardImage}>
        <Image src={image || '/images/marketplace-fallback.png'} alt={image ? product.name : `${product.name} image coming soon`} fill sizes="(max-width: 640px) 45vw, (max-width: 1200px) 30vw, 240px" />
        {discounted && <span className="absolute left-2 top-2 rounded bg-orange-800 px-2 py-1 text-[10px] font-semibold text-white">{showDiscountPercentage ? `-${discountPercentage}%` : 'Price offer'}</span>}
        {catalogDetails && !serviceListing && Number(product.stock) <= 0 && <span className="absolute right-2 top-2 rounded bg-neutral-800 px-2 py-1 text-[10px] text-white">Out of stock</span>}
      </div>
      <div className={styles.cardBody}>
        <h3 className={`${styles.cardTitle} line-clamp-2`}>{product.name}</h3>
        {product.is_demo && <span className={`${compact ? 'mt-0.5' : 'mt-1'} inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900`}>DEMO · sample offer</span>}
        <p className={styles.price}><LocalizedPrice amount={price} currency={product.currency} /></p>
        {discounted && <p className={`${compact ? 'text-[10px]' : 'text-[11px]'} text-neutral-400 line-through`}>{formatPrice(product.price, product.currency)}</p>}
        <p className={`${compact ? 'mt-0.5 text-[10px]' : 'mt-1 text-[11px]'} text-neutral-500`}>{serviceListing ? 'Provider confirms service availability' : catalogDetails ? Number(product.stock) > 0 ? `${product.stock.toLocaleString()} available` : 'Currently unavailable' : 'Check listing for availability'}{product.sales_count > 0 ? ` · ${product.sales_count.toLocaleString()} sold` : ''}</p>
        {product.rating_count > 0 && <p className={`${compact ? 'mt-0.5 text-[10px]' : 'mt-1 text-[11px]'} text-neutral-600`}>★ {product.average_rating} <span className="text-neutral-400">({product.rating_count} reviews)</span></p>}
      </div>
    </Link>
    {product.vendor_id > 0 && <div className={`${metaClass} border-t border-neutral-100 pt-2`}><Link href={`/stores/${product.vendor_id}`} className="block truncate text-[11px] text-neutral-600 hover:text-orange-800">{product.vendor?.vendor_profile?.business_name || 'View supplier'}</Link><SupplierVerificationBadge verified={product.vendor?.vendor_profile?.is_verified} /></div>}
    <div className={`${metaClass} flex flex-wrap items-center justify-between gap-2`}>
      <ProductReactionButtons product={product} className="m-0" />
      {catalogDetails && !serviceListing && <CompareButton productId={product.id} compact />}
    </div>
    <div className={styles.cardActions}>{catalogDetails ? <ProductActions product={product} layout="card" /> : <Link href={listingHref} className={`${styles.secondary} w-full`}>{serviceListing ? 'View service →' : 'View product →'}</Link>}</div>
  </article>;
}
