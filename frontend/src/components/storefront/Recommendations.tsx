'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';
import styles from '@/components/marketplace/marketplace.module.css';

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
      <div className="mt-6">
        <h2 className="mb-3 text-base font-bold text-gray-900">You may also like</h2>
        <div className={styles.gridCompact}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="mt-6">
      <h2 className="mb-3 text-base font-bold text-gray-900">You may also like</h2>
      <div className={styles.gridCompact}>
        {items.map((product) => (
          <ProductCard key={product.id} product={product} compact />
        ))}
      </div>
    </div>
  );
}
