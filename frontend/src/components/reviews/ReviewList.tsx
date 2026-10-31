'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import { Review } from '@/types/session3.types';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

function ReviewForm({ productId, onChanged }: { productId: number; onChanged: () => void }) {
  const id = useId();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setSubmitting(true); setError(''); setSaved(false);
    try {
      const response = await api.post('/reviews', { productId, rating, title, body });
      const review = response.data?.data;
      if (!Number.isSafeInteger(review?.id) || review.id <= 0 || review.product_id !== productId) throw new Error('Unconfirmed review response');
      if (!mounted.current) return;
      toast.success('Review submitted');
      setTitle(''); setBody(''); setRating(5); setSaved(true);
      onChanged();
    } catch {
      if (mounted.current) setError('Review was not confirmed saved. Your text is retained. If the connection was interrupted, check your reviews before submitting again.');
    } finally {
      if (mounted.current) { locked.current = false; setSubmitting(false); }
    }
  }

  return <form aria-label="Write a product review" onSubmit={submitReview} className="rounded-xl border border-gray-200 bg-white p-4">
    <fieldset disabled={submitting} className="min-w-0 space-y-3">
      <legend className="mb-3 font-semibold text-gray-900">Write a review</legend>
      <div role="group" aria-label="Review rating" className="flex items-center gap-2">
        <span className="text-sm text-gray-600">Rating:</span>
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" onClick={() => { setRating(value); setSaved(false); }} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`} aria-pressed={rating === value} className={`min-h-10 min-w-10 text-2xl ${value <= rating ? 'text-amber-700' : 'text-gray-500'}`}><span aria-hidden="true">★</span></button>)}
      </div>
      <label htmlFor={`${id}-title`} className="block text-sm font-medium text-gray-700">Review title (optional)</label>
      <input id={`${id}-title`} value={title} maxLength={150} onChange={event => { setTitle(event.target.value); setSaved(false); }} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
      <label htmlFor={`${id}-body`} className="block text-sm font-medium text-gray-700">Your product experience (optional)</label>
      <textarea id={`${id}-body`} value={body} maxLength={3000} onChange={event => { setBody(event.target.value); setSaved(false); }} rows={3} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
      <Button type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit review'}</Button>
    </fieldset>
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="mt-3 text-sm text-green-800">Review submitted.</p>}
  </form>;
}

export default function ReviewList({ productId, reviews, distribution = [], onChanged, loading = false, error = null }: { productId: number; reviews: Review[]; distribution?: Array<{ rating: number; is_demo: boolean; count: number }>; onChanged: () => void; loading?: boolean; error?: string | null }) {
  const counts = [5,4,3,2,1].map(rating => ({ rating, count: distribution.filter(d => d.rating === rating).reduce((n,d) => n+d.count,0) }));
  const total = counts.reduce((n,d) => n+d.count,0);
  return <div className="space-y-6">
    <ReviewForm key={productId} productId={productId} onChanged={onChanged} />
    {total > 0 && <section aria-label="Rating distribution" className="rounded-xl border bg-white p-4"><h3 className="mb-2 text-sm font-semibold">Rating distribution ({total} reviews; sample reviews labelled below)</h3>{counts.map(row => <div key={row.rating} className="flex items-center gap-2 text-xs"><span className="w-10">{row.rating} star</span><span className="h-2 flex-1 rounded bg-gray-100"><span className="block h-2 rounded bg-amber-500" style={{ width: `${row.count / total * 100}%` }} /></span><span className="w-6 text-right">{row.count}</span></div>)}</section>}
    {loading ? <p role="status">Loading product reviews…</p> : error ? <div role="alert" className="rounded-xl border border-gray-200 bg-white p-4"><p>{error}</p><button type="button" onClick={onChanged} className="mt-3 text-sm font-semibold text-orange-800 underline">Retry reviews</button></div> : <div className="space-y-3">
      {reviews.length === 0 && <div className="overflow-hidden rounded-xl border bg-white"><Image src="/images/review-community.png" alt="WINDELS marketplace customers and business owners" width={1000} height={600} className="h-44 w-full object-cover" /><p className="p-4 text-sm text-gray-600">No reviews yet — be the first to help the WMPC community shop with confidence.</p></div>}
      {reviews.map(review => <div key={review.id} className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-amber-800" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}<span className="text-gray-500">{'★'.repeat(5 - review.rating)}</span></span>
            <span className="text-sm font-medium text-gray-900">{review.user ? `${review.user.first_name} ${review.user.last_name}` : 'Customer'}</span>
            {review.is_demo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Sample review · not a purchase</span>}
            {review.is_verified_purchase && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">✓ Verified purchase</span>}
          </div>
          <span className="text-xs text-gray-600">{new Date(review.created_at).toLocaleDateString()}</span>
        </div>
        {review.title && <h4 className="mt-2 font-medium text-gray-900">{review.title}</h4>}
        {review.body && <p className="mt-1 text-sm text-gray-600">{review.body}</p>}
        {review.vendor_reply && <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm"><span className="font-medium text-gray-700">Vendor reply: </span><span className="text-gray-600">{review.vendor_reply}</span></div>}
        <div className="mt-2 text-xs text-gray-600">👍 {review.helpful_count} helpful</div>
      </div>)}
    </div>}
  </div>;
}
