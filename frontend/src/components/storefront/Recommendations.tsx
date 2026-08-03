'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';

interface RecommendationsProps {
  productId: number;
}

/**
 * Session 4 — "customers also viewed" style recommendations carousel on the
 * product detail page (Step 30). Loads from GET /storefront/products/:id/recommendations.
 */
export default function Recommendations({ productId }: RecommendationsProps) {
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/storefront/products/${productId}/recommendations`, { params: { limit: 6 } })
      .then((res) => {
        if (active) setItems(res.data?.data ?? []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  if (loading) {
    return (
      <div className="mt-10">
        <h2 className="text-xl font-bold text-gray-900 mb-4">You may also like</h2>
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="mt-10">
      <h2 className="text-xl font-bold text-gray-900 mb-4">You may also like</h2>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
