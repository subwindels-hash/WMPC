'use client';

import { useEffect, useRef, useState, FormEvent } from 'react';
import api from '@/lib/api';
import ProductCard from '@/components/products/ProductCard';
import { Product } from '@/types/product.types';

// ---------------------------------------------------------------------------
// Session 36 Module 3 (spec §18) — AI Product Assistant.
// Natural-language query → REAL products with match reasons. The backend
// (POST /api/v1/recommendations/assistant) reuses the same search pipeline as
// /search and voice search, so every card shown here is a real ACTIVE product
// row — the assistant never fabricates matches.
// ---------------------------------------------------------------------------

interface AssistantMatch {
  product_id: number;
  name: string;
  price: string;
  currency: string;
  average_rating: number;
  rating_count: number;
  sales_count: number;
  image?: string | null;
  score: number;
  reason: string;
}

function matchToProduct(m: AssistantMatch): Product {
  return {
    id: m.product_id,
    vendor_id: 0,
    name: m.name,
    slug: String(m.product_id),
    price: m.price,
    currency: m.currency,
    status: 'ACTIVE',
    stock: 0,
    images: m.image ? { images: [m.image] } : null,
    tags: [],
    average_rating: String(m.average_rating ?? 0),
    rating_count: m.rating_count ?? 0,
    sales_count: m.sales_count ?? 0,
    created_at: new Date().toISOString(),
  };
}

export default function AiSearchAssistant({ initialQuery = '', autoRun = false }: { initialQuery?: string; autoRun?: boolean }) {
  const [query, setQuery] = useState(initialQuery);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!autoRun || !initialQuery.trim()) return;
    const timer = setTimeout(() => formRef.current?.requestSubmit(), 0);
    return () => clearTimeout(timer);
  }, [initialQuery, autoRun]);
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState<AssistantMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setMatches(null);
    try {
      const res = await api.post('/recommendations/assistant', { query: q, limit: 12 });
      const data = res.data?.data ?? res.data ?? {};
      setMatches(Array.isArray(data.matches) ? data.matches : []);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'The AI assistant is unavailable right now. Try again shortly.');
      setMatches([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">✨</span>
        <h2 className="text-sm font-bold text-gray-900">AI Product Assistant</h2>
        <span className="text-[10px] uppercase tracking-wide text-primary-600 bg-primary-50 px-2 py-0.5 rounded-full">
          real products only
        </span>
      </div>
      <p className="text-xs text-gray-500 mb-3">
        Describe what you need in plain words — e.g. <em>“noise cancelling headphones under ₦150,000”</em>.
      </p>
      <form ref={formRef} onSubmit={onSubmit} className="flex gap-2">
        <input
          aria-label="AI product search query"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask the AI assistant…"
          maxLength={500}
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={busy || !query.trim()}
          className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
        >
          {busy ? 'Searching…' : 'Ask'}
        </button>
      </form>

      {error && (
        <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
      )}

      {matches !== null && matches.length === 0 && !busy && !error && (
        <p className="mt-3 text-sm text-gray-500">
          No matches found for “{query.trim()}” — try a different description.
        </p>
      )}

      {matches !== null && matches.length > 0 && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {matches.map((m) => (
              <div key={m.product_id}>
                <ProductCard product={matchToProduct(m)} catalogDetails={false} />
                <p className="mt-1 text-[11px] text-gray-500 leading-snug">
                  <span className="text-primary-600 font-medium">Why:</span> {m.reason}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400">
            {matches.length} real product{matches.length === 1 ? '' : 's'} matched from the WMPC catalog.
          </p>
        </div>
      )}
    </section>
  );
}
