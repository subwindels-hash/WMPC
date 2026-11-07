'use client';

import { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';
import styles from '@/components/marketplace/marketplace.module.css';

interface StorefrontGridProps {
  products: Product[];
  emptyMessage?: string;
  /** Desktop column count; defaults to 4 (spec: "4+ columns"). */
  desktopColumns?: 4 | 5 | 6;
  /**
   * Denser catalog-style track with compact cards, for the store/vendor
   * directory surfaces. Defaults to `false` so homepage templates keep their
   * showcase-sized cards.
   */
  compact?: boolean;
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
  compact = false,
}: StorefrontGridProps) {
  if (!products || products.length === 0) {
    return <div className="text-center py-16 text-gray-500">{emptyMessage}</div>;
  }
  return (
    <div className={compact ? styles.gridCatalog : styles.grid}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} compact={compact} />
      ))}
    </div>
  );
}
