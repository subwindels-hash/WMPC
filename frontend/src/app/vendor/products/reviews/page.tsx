'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { vendorProductsApi } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type Review = {
  id: number; product_id: number; productName: string | null; rating: number; title: string | null; body: string | null;
  is_verified_purchase: boolean; vendor_reply: string | null; created_at: string;
  user?: { first_name: string | null; last_name: string | null };
};

export default function ProductReviewsPage() {
  const [items, setItems] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');
  const [replies, setReplies] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const out = await vendorProductsApi.reviews({ page, limit: 20 });
      setItems(out.items as Review[]); setTotalPages(out.pagination.totalPages);
    } catch { setError('Reviews could not be loaded.'); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  async function reply(review: Review) {
    const text = (replies[review.id] ?? '').trim();
    if (!text) return;
    try { await vendorProductsApi.replyReview(review.id, text); toast.success('Reply posted'); load(); }
    catch { toast.error('Reply could not be posted'); }
  }

  const btn = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Reviews & Ratings</h1>
        <p className="mt-1 text-xs text-slate-500">Customer reviews of your products. Replies appear publicly under the review.</p>
      </header>
      <ProductManagerNav />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      <ul className="space-y-3">
        {items.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-amber-500" aria-label={`${r.rating} of 5 stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
              <strong>{r.title ?? 'Review'}</strong>
              {r.is_verified_purchase && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-800">VERIFIED PURCHASE</span>}
              <span className="text-slate-400">{new Date(r.created_at).toLocaleDateString()}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              by {[r.user?.first_name, r.user?.last_name].filter(Boolean).join(' ') || 'Customer'} on{' '}
              <Link href={`/vendor/products/${r.product_id}/edit`} className="font-bold text-[#c54300] underline">{r.productName ?? `Product ${r.product_id}`}</Link>
            </p>
            {r.body && <p className="mt-2 text-sm text-slate-800">{r.body}</p>}
            {r.vendor_reply ? (
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"><strong>Your reply:</strong> {r.vendor_reply}</p>
            ) : (
              <div className="mt-2 flex gap-2">
                <input className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-2 text-sm" placeholder="Reply publicly…"
                  value={replies[r.id] ?? ''} onChange={(e) => setReplies((s) => ({ ...s, [r.id]: e.target.value }))} aria-label={`Reply to review ${r.id}`} />
                <button className={btn} disabled={!(replies[r.id] ?? '').trim()} onClick={() => reply(r)}>Reply</button>
              </div>
            )}
          </li>
        ))}
        {!items.length && <li className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-500">No reviews yet. They appear here after customers rate delivered orders.</li>}
      </ul>
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>Page {page} of {totalPages}</span>
        <span className="flex gap-2">
          <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <button className={btn} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next →</button>
        </span>
      </div>
    </div>
  );
}
