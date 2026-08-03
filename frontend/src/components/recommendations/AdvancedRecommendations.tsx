'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';

/**
 * Session 5 — Advanced AI recommendations (Steps 41–45).
 * "Frequently bought together" (order co-occurrence) + "Customers also
 * viewed" (product views), each with a thumbs feedback loop that down/up-ranks
 * future suggestions. Loads from /storefront/products/:id/*.
 */
function MiniCard({ product, onFeedback, source }: { product: Product; onFeedback: (id: number, helpful: boolean) => void; source: string }) {
  const image = (product.images as { images?: string[] } | null)?.images?.[0];
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <Link href={`/products/${product.id}`} className="block">
        <div className="aspect-square bg-gray-100">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-3xl">🛍️</div>
          )}
        </div>
      </Link>
      <div className="p-2">
        <p className="text-xs font-medium text-gray-900 line-clamp-1">
          <Link href={`/products/${product.id}`}>{product.name}</Link>
        </p>
        <p className="text-sm font-semibold text-primary-700">{formatNaira(Number(product.price))}</p>
        <div className="mt-1 flex gap-1">
          <button
            onClick={() => onFeedback(product.id, true)}
            className="text-xs px-1.5 py-0.5 rounded border border-gray-200 hover:border-emerald-400 hover:text-emerald-600"
            aria-label="Helpful"
            title="Helpful"
          >
            👍
          </button>
          <button
            onClick={() => onFeedback(product.id, false)}
            className="text-xs px-1.5 py-0.5 rounded border border-gray-200 hover:border-rose-400 hover:text-rose-600"
            aria-label="Not relevant"
            title="Not relevant"
          >
            👎
          </button>
        </div>
        <input type="hidden" value={source} readOnly />
      </div>
    </div>
  );
}

export default function AdvancedRecommendations({ productId }: { productId: number }) {
  const [fbt, setFbt] = useState<Product[]>([]);
  const [alsoViewed, setAlsoViewed] = useState<Product[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get(`/storefront/products/${productId}/frequently-bought`, { params: { limit: 4 } }).catch(() => null),
      api.get(`/storefront/products/${productId}/also-viewed`, { params: { limit: 6 } }).catch(() => null),
    ]).then(([a, b]) => {
      if (!active) return;
      setFbt(a?.data?.data ?? []);
      setAlsoViewed(b?.data?.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [productId]);

  async function feedback(pid: number, helpful: boolean, source: string) {
    try {
      await api.post('/storefront/recommendations/feedback', { productId: pid, source, helpful });
    } catch {
      // non-blocking; the toast confirms to the user regardless
    }
    toast.success(helpful ? 'Thanks — noted as helpful' : 'Got it — fewer like this');
  }

  if (fbt.length === 0 && alsoViewed.length === 0) return null;

  return (
    <div className="mt-10 space-y-8">
      {fbt.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">Frequently bought together</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {fbt.map((p) => (
              <MiniCard key={`fbt-${p.id}`} product={p} source="frequently_bought" onFeedback={(id, h) => feedback(id, h, 'frequently_bought')} />
            ))}
          </div>
        </section>
      )}
      {alsoViewed.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">Customers also viewed</h2>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {alsoViewed.map((p) => (
              <MiniCard key={`av-${p.id}`} product={p} source="also_viewed" onFeedback={(id, h) => feedback(id, h, 'also_viewed')} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
