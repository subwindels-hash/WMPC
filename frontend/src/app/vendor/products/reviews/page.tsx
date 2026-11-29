'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { vendorProductsApi } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';
import SmartImage from '@/components/ui/SmartImage';

type Review = {
  id: number; product_id: number; productName: string | null; rating: number; title: string | null; body: string | null;
  comment?: string | null; images?: string[] | null;
  is_verified_purchase: boolean; vendor_reply: string | null; created_at: string;
  user?: { first_name: string | null; last_name: string | null };
};

type VendorQuestion = {
  id: number;
  product_id: number;
  productName: string | null;
  question: string;
  upvotes: number;
  is_answered: boolean;
  created_at: string;
  user?: { first_name: string | null; last_name: string | null };
  answers?: Array<{
    id: number;
    answer: string;
    is_official: boolean;
    created_at: string;
    user?: { first_name: string | null; last_name: string | null; role?: string };
  }>;
};

export default function ProductReviewsPage() {
  const [activeTab, setActiveTab] = useState<'reviews' | 'qa'>('reviews');
  const [items, setItems] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<VendorQuestion[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [qaAnswers, setQaAnswers] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const out = await vendorProductsApi.reviews({ page, limit: 20 });
      setItems(out.items as Review[]);
      setQuestions((out.questions ?? []) as VendorQuestion[]);
      setTotalPages(out.pagination.totalPages);
    } catch {
      setError('Reviews & customer questions could not be loaded.');
    }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  async function reply(review: Review) {
    const text = (replies[review.id] ?? '').trim();
    if (!text) return;
    try {
      await vendorProductsApi.replyReview(review.id, text);
      toast.success('Reply posted');
      load();
    } catch {
      toast.error('Reply could not be posted');
    }
  }

  async function submitAnswer(q: VendorQuestion) {
    const text = (qaAnswers[q.id] ?? '').trim();
    if (!text) return;
    try {
      await vendorProductsApi.answerQuestion(q.product_id, q.id, text);
      setQaAnswers((prev) => ({ ...prev, [q.id]: '' }));
      toast.success('Official seller answer published');
      load();
    } catch {
      toast.error('Answer could not be published');
    }
  }

  const unansweredCount = questions.filter((q) => !q.answers?.length).length;
  const btn = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Reviews, Ratings &amp; Customer Q&amp;A</h1>
        <p className="mt-1 text-xs text-slate-500">
          Reply publicly to verified buyer reviews and answer pre-purchase shopper questions across your listings.
        </p>
      </header>
      <ProductManagerNav />

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            activeTab === 'reviews' ? 'bg-[#c54300] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Customer Reviews ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('qa')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            activeTab === 'qa' ? 'bg-[#c54300] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Customer Q&amp;A ({questions.length})
          {unansweredCount > 0 ? ` · ${unansweredCount} unanswered` : ''}
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      {activeTab === 'reviews' ? (
        <>
          <ul className="space-y-3">
            {items.map((r) => {
              const reviewText = r.body ?? r.comment ?? null;
              const photos = Array.isArray(r.images) ? r.images.filter((u) => typeof u === 'string' && u.length > 0) : [];
              return (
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
                  {reviewText && <p className="mt-2 text-sm text-slate-800">{reviewText}</p>}
                  {photos.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {photos.map((photo, idx) => (
                        <div key={idx} className="h-16 w-16 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                          <SmartImage src={photo} alt="Review attachment" className="h-full w-full object-cover" />
                        </div>
                      ))}
                    </div>
                  )}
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
              );
            })}
            {!items.length && <li className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-500">No reviews yet. They appear here after customers rate delivered orders.</li>}
          </ul>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Page {page} of {totalPages}</span>
            <span className="flex gap-2">
              <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
              <button className={btn} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next →</button>
            </span>
          </div>
        </>
      ) : (
        <ul className="space-y-3">
          {questions.map((q) => (
            <li key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    q.answers?.length ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                  }`}>
                    {q.answers?.length ? 'ANSWERED' : 'NEEDS ANSWER'}
                  </span>
                  <span className="text-slate-500">
                    Asked by {[q.user?.first_name, q.user?.last_name].filter(Boolean).join(' ') || 'Shopper'} on{' '}
                    <Link href={`/products/${q.product_id}`} className="font-bold text-[#c54300] underline">
                      {q.productName ?? `Product #${q.product_id}`}
                    </Link>
                  </span>
                </div>
                <span className="text-slate-400">{new Date(q.created_at).toLocaleDateString()} · ▲ {q.upvotes}</span>
              </div>
              <p className="text-sm font-semibold text-slate-900">Q: {q.question}</p>
              {q.answers && q.answers.length > 0 && (
                <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                  {q.answers.map((ans) => (
                    <div key={ans.id} className="text-slate-700">
                      <strong className="text-slate-900">
                        {ans.is_official ? '✓ Official Seller Answer' : [ans.user?.first_name, ans.user?.last_name].filter(Boolean).join(' ') || 'Community'}:
                      </strong>{' '}
                      {ans.answer}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <input
                  className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                  placeholder="Write an official seller answer visible on the product page…"
                  value={qaAnswers[q.id] ?? ''}
                  onChange={(e) => setQaAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  aria-label={`Answer question ${q.id}`}
                />
                <button
                  type="button"
                  className={btn}
                  disabled={!(qaAnswers[q.id] ?? '').trim()}
                  onClick={() => submitAnswer(q)}
                >
                  Post Answer
                </button>
              </div>
            </li>
          ))}
          {!questions.length && (
            <li className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-500">
              No customer questions yet. Questions submitted on your product pages appear here for official seller answers.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
