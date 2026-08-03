'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';

/**
 * Session 6 — Recently viewed (Step 66). Reuses ProductView (recorded on
 * product detail). Shown on the storefront homepage.
 */
export default function RecentlyViewed({ limit = 6 }: { limit?: number }) {
  const [items, setItems] = useState<Product[]>([]);

  useEffect(() => {
    api
      .get('/storefront/recently-viewed', { params: { limit } })
      .then((res) => setItems(res.data?.data ?? []))
      .catch(() => setItems([]));
  }, [limit]);

  if (items.length === 0) return null;

  return (
    <section>
      <h2 className="text-lg font-semibold text-gray-900 mb-3">Recently viewed</h2>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
