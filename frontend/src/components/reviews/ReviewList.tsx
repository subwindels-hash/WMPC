'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Review } from '@/types/session3.types';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ReviewList({ productId, reviews, onChanged }: { productId: number; reviews: Review[]; onChanged: () => void }) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/reviews', { productId, rating, title, body });
      toast.success('Review submitted ✅');
      setTitle('');
      setBody('');
      setRating(5);
      onChanged();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Review form */}
      <form onSubmit={submitReview} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
        <h3 className="font-semibold text-gray-900">Write a review</h3>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Rating:</span>
          {[1, 2, 3, 4, 5].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRating(r)}
              className={`text-2xl ${r <= rating ? 'text-amber-400' : 'text-gray-300'}`}
              aria-label={`${r} stars`}
            >
              ★
            </button>
          ))}
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Review title (optional)"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share your experience with this product…"
          rows={3}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <Button type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit review'}</Button>
      </form>

      {/* Review list */}
      <div className="space-y-3">
        {reviews.length === 0 && <div className="overflow-hidden rounded-xl border bg-white"><Image src="/images/review-community.png" alt="WINDELS marketplace customers and business owners" width={1000} height={600} className="h-44 w-full object-cover"/><p className="p-4 text-sm text-gray-600">No reviews yet — be the first to help the WMPC community shop with confidence.</p></div>}
        {reviews.map((review) => (
          <div key={review.id} className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-amber-400">{'★'.repeat(review.rating)}<span className="text-gray-300">{'★'.repeat(5 - review.rating)}</span></span>
                <span className="text-sm font-medium text-gray-900">
                  {review.user ? `${review.user.first_name} ${review.user.last_name}` : 'Customer'}
                </span>
                {review.is_verified_purchase && (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">✓ Verified purchase</span>
                )}
              </div>
              <span className="text-xs text-gray-400">{new Date(review.created_at).toLocaleDateString()}</span>
            </div>
            {review.title && <h4 className="mt-2 font-medium text-gray-900">{review.title}</h4>}
            {review.body && <p className="mt-1 text-sm text-gray-600">{review.body}</p>}
            {review.vendor_reply && (
              <div className="mt-3 bg-gray-50 rounded-lg p-3 text-sm">
                <span className="font-medium text-gray-700">Vendor reply: </span>
                <span className="text-gray-600">{review.vendor_reply}</span>
              </div>
            )}
            <div className="mt-2 text-xs text-gray-400">👍 {review.helpful_count} helpful</div>
          </div>
        ))}
      </div>
    </div>
  );
}
