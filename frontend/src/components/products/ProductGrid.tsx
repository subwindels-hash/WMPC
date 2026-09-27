'use client';

import { Product } from '@/types/product.types';
import ProductCard from './ProductCard';

export default function ProductGrid({ products, emptyMessage = 'No products found', onProductClick }: { products: Product[]; emptyMessage?: string; onProductClick?: (product: Product, position: number) => void }) {
  if (products.length === 0) {
    return <div className="text-center py-16 text-gray-500">{emptyMessage}</div>;
  }
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} onClick={onProductClick ? () => onProductClick(product, index + 1) : undefined} />
      ))}
    </div>
  );
}
