'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import ProductCard from '@/components/products/ProductCard';

interface DiscoveryRailProps {
  productId: number;
  limit?: number;
}

interface Pair {
  product_id: number;
  score?: number;
  frequency?: number;
}

interface ResolvedProduct {
  id: number;
  name: string;
  price: number | null;
  display_price?: number | null;
  images?: { images?: string[] } | null;
  slug?: string;
  vendor_id?: number;
  stock?: number;
  flash_sale?: unknown;
  [key: string]: unknown;
}

/**
 * Step 192 (Part XVI proper implementation) — Advanced Product Discovery
 * rails for the product detail page:
 *   GET /api/v1/products/:id/similar
 *   GET /api/v1/products/:id/frequently-bought-with
 * Falls back gracefully (renders nothing) when either endpoint returns no
 * pairs or the product lookup fails — the rail is best-effort, never
 * blocks the page.
 */
export default function DiscoveryRail({ productId, limit = 6 }: DiscoveryRailProps) {
  const [similar, setSimilar] = useState<ResolvedProduct[]>([]);
  const [frequent, setFrequent] = useState<ResolvedProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    async function resolvePairs(endpoint: string): Promise<ResolvedProduct[]> {
      const res = await api.get(endpoint, { params: { limit } });
      const pairs: Pair[] = res.data?.pairs ?? [];
      const ids = pairs.slice(0, limit).map((p) => p.product_id);
      const resolved: ResolvedProduct[] = [];
      for (const id of ids) {
        try {
          const detail = await api.get(`/products/${id}`);
          if (detail.data?.id) resolved.push(detail.data);
        } catch {
          // best-effort: skip unresolvable products
        }
      }
      return resolved;
    }

    Promise.all([
      resolvePairs(`/products/${productId}/similar`),
      resolvePairs(`/products/${productId}/frequently-bought-with`),
    ])
      .then(([sim, freq]) => {
        if (!active) return;
        setSimilar(sim);
        setFrequent(freq);
      })
      .catch(() => {
        if (active) {
          setSimilar([]);
          setFrequent([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId, limit]);

  if (loading) {
    return (
      <div className="mt-10 space-y-8">
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-4">Similar products</h2>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {Array.from({ length: limit }).map((_, i) => (
              <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!similar.length && !frequent.length) return null;

  return (
    <div className="mt-10 space-y-10">
      {similar.length > 0 ? (
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-4">Similar products</h2>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p as any} />
            ))}
          </div>
        </section>
      ) : null}
      {frequent.length > 0 ? (
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-4">Frequently bought with</h2>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {frequent.map((p) => (
              <ProductCard key={p.id} product={p as any} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
