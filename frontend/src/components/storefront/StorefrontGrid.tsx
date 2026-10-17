'use client';

import { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';
import styles from '@/components/marketplace/marketplace.module.css';

interface StorefrontGridProps {
  products: Product[];
  emptyMessage?: string;
  /** Desktop column count; defaults to 4 (spec: "4+ columns"). */
  desktopColumns?: 4 | 5 | 6;
}

/**
 * Session 4 responsive product grid.
 * STRICT rule (spec): Mobile = 2 columns, Desktop = 4+ columns. The weighted
 * shuffle happens server-side (storefront.service.ts) so this grid simply
 * renders the order it receives — which is fresh on every reload.
 */
export default function StorefrontGrid({
  products,
  emptyMessage = 'No products available yet',

}: StorefrontGridProps) {
  if (!products || products.length === 0) {
    return <div className="text-center py-16 text-gray-500">{emptyMessage}</div>;
  }
  return (
    <div className={styles.grid}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
