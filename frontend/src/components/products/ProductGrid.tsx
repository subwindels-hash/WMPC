'use client';

import { Product } from '@/types/product.types';
import ProductCard from './ProductCard';
import styles from '@/components/marketplace/marketplace.module.css';

export default function ProductGrid({ products, emptyMessage = 'No products found', onProductClick, compact = false, dense = false }: { products: Product[]; emptyMessage?: string; onProductClick?: (product: Product, position: number) => void; compact?: boolean; dense?: boolean }) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <p className="text-3xl" aria-hidden="true">🔎</p>
        <p className="mt-3 text-sm font-extrabold text-slate-900">{emptyMessage}</p>
        <p className="mt-1 text-xs text-slate-500">Try another category, a wider price range or a different search term.</p>
      </div>
    );
  }
  return (
    <div className={dense ? styles.gridDense : compact ? styles.gridCompact : styles.grid}>
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} compact={compact || dense} dense={dense} onClick={onProductClick ? () => onProductClick(product, index + 1) : undefined} />
      ))}
    </div>
  );
}
