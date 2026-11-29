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
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (photos.length >= 5) {
      toast.error('Maximum 5 photos per review');
      return;
    }
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/reviews/upload-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = res.data?.data?.url;
      if (typeof url === 'string' && url) {
        setPhotos((prev) => [...prev, url].slice(0, 5));
        toast.success('Photo attached');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not upload photo');
    } finally {
      if (mounted.current) setUploadingPhoto(false);
    }
  }

  function addPhotoUrl() {
    const clean = photoUrlInput.trim();
    if (!clean) return;
    if (photos.length >= 5) {
      toast.error('Maximum 5 photos per review');
      return;
    }
    if (!clean.startsWith('/uploads/') && !/^https?:\/\//i.test(clean)) {
      toast.error('Enter a valid http(s) image URL');
      return;
    }
    setPhotos((prev) => [...prev, clean].slice(0, 5));
    setPhotoUrlInput('');
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setSubmitting(true); setError(''); setSaved(false);
    try {
      const response = await api.post('/reviews', {
        productId,
        rating,
        title,
        body,
        ...(photos.length > 0 ? { images: photos } : {}),
      });
      const review = response.data?.data;
      if (!Number.isSafeInteger(review?.id) || review.id <= 0 || review.product_id !== productId) throw new Error('Unconfirmed review response');
      if (!mounted.current) return;
      toast.success('Review submitted');
      setTitle(''); setBody(''); setRating(5); setPhotos([]); setSaved(true);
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

      {/* Photo attachments */}
      <div className="space-y-2 rounded-lg border border-dashed border-gray-300 bg-gray-50/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-gray-700">Customer photos ({photos.length}/5, optional)</span>
          <label className="cursor-pointer rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 hover:border-gray-500">
            {uploadingPhoto ? 'Uploading…' : '📷 Upload photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handlePhotoUpload}
              disabled={uploadingPhoto || photos.length >= 5}
              className="sr-only"
            />
          </label>
        </div>
        <div className="flex gap-1.5">
          <input
            type="url"
            value={photoUrlInput}
            onChange={(e) => setPhotoUrlInput(e.target.value)}
            placeholder="Or paste photo URL (https://…)"
            className="min-w-0 flex-1 rounded border border-gray-300 bg-white px-2.5 py-1 text-xs"
          />
          <button
            type="button"
            onClick={addPhotoUrl}
            className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100"
          >
            Add URL
          </button>
        </div>
        {photos.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {photos.map((src, idx) => (
              <div key={`${src}-${idx}`} className="relative h-16 w-16 overflow-hidden rounded-lg border border-gray-200 bg-white">
                <img src={src} alt={`Review attachment ${idx + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label={`Remove photo ${idx + 1}`}
                  onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute right-0.5 top-0.5 rounded-full bg-black/70 px-1.5 text-[10px] text-white"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Button type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit review'}</Button>
    </fieldset>
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="mt-3 text-sm text-green-800">Review submitted.</p>}
  </form>;
}

type ReviewSortKey = 'relevant' | 'recent' | 'helpful' | 'highest' | 'lowest';
const SORT_OPTIONS: Array<{ value: ReviewSortKey; label: string }> = [
  { value: 'relevant', label: 'Relevant' },
  { value: 'recent', label: 'Most recent' },
  { value: 'helpful', label: 'Most helpful' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
];

/**
 * Customer-review list with sort, star filter, verified-purchase filter and photo filter.
 */
export default function ReviewList({ productId, reviews, distribution = [], onChanged, loading = false, error = null }: { productId: number; reviews: Review[]; distribution?: Array<{ rating: number; is_demo: boolean; count: number }>; onChanged: () => void; loading?: boolean; error?: string | null }) {
  const counts = [5,4,3,2,1].map(rating => ({ rating, count: distribution.filter(d => d.rating === rating).reduce((n,d) => n+d.count,0) }));
  const total = counts.reduce((n,d) => n+d.count,0);
  const [sort, setSort] = useState<ReviewSortKey>('relevant');
  const [starFilter, setStarFilter] = useState<'all' | '1' | '2' | '3' | '4' | '5'>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [filtered, setFiltered] = useState<{ reviews: Review[]; loading: boolean; error: string | null } | null>(null);
  const isDefault = sort === 'relevant' && starFilter === 'all' && !verifiedOnly && !withPhotosOnly;
  const filterLabelId = useId();

  useEffect(() => {
    if (isDefault) { setFiltered(null); return undefined; }
    let cancelled = false;
    setFiltered({ reviews: [], loading: true, error: null });
    api.get(`/reviews/product/${productId}`, {
      params: {
        sort,
        rating: starFilter,
        verified: verifiedOnly ? 'true' : 'false',
        ...(withPhotosOnly ? { withPhotos: 'true' } : {}),
        limit: 20,
      },
    })
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        const valid = Array.isArray(data) && data.every((r: Review) => Number.isSafeInteger(r?.id) && r.id > 0 && r.product_id === productId && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5);
        if (!valid) throw new Error('Invalid reviews response');
        setFiltered({ reviews: data as Review[], loading: false, error: null });
      })
      .catch(() => {
        if (!cancelled) setFiltered({ reviews: [], loading: false, error: 'These reviews could not be sorted right now. Try again or reset the options.' });
      });
    return () => { cancelled = true; };
  }, [productId, sort, starFilter, verifiedOnly, withPhotosOnly, isDefault, retryNonce]);

  const shown = filtered ?? { reviews, loading, error };
  const listLoading = shown.loading;
  const listError = shown.error;
  const visible = shown.reviews;

  async function voteHelpful(reviewId: number) {
    try {
      const res = await api.post(`/reviews/${reviewId}/helpful`, { isHelpful: true });
      toast.success(res.data?.data?.helpful === false ? 'Vote removed' : 'Thanks for your feedback');
      onChanged();
    } catch {
      toast.error('Sign in to vote on reviews, or try again');
    }
  }

  return <div className="space-y-6">
    <ReviewForm key={productId} productId={productId} onChanged={onChanged} />
    {total > 0 && <section aria-label="Rating distribution" className="rounded-xl border bg-white p-4"><h3 className="mb-2 text-sm font-semibold">Rating distribution ({total} reviews; sample reviews labelled below)</h3>{counts.map(row => <div key={row.rating} className="flex items-center gap-2 text-xs"><span className="w-10">{row.rating} star</span><span className="h-2 flex-1 rounded bg-gray-100"><span className="block h-2 rounded bg-amber-500" style={{ width: `${row.count / total * 100}%` }} /></span><span className="w-6 text-right">{row.count}</span></div>)}</section>}
    <div role="group" aria-labelledby={filterLabelId} className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-3 text-sm">
      <span id={filterLabelId} className="sr-only">Review sorting and filters</span>
      <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">Sort by
        <select value={sort} onChange={event => setSort(event.target.value as ReviewSortKey)} className="rounded border border-gray-300 px-2 py-1.5 text-sm font-normal text-gray-900">
          {SORT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">Star rating
        <select value={starFilter} onChange={event => setStarFilter(event.target.value as typeof starFilter)} className="rounded border border-gray-300 px-2 py-1.5 text-sm font-normal text-gray-900">
          <option value="all">All ratings</option>
          {[5, 4, 3, 2, 1].map(value => <option key={value} value={String(value)}>{value} star{value === 1 ? '' : 's'}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 pb-1.5 text-sm text-gray-800">
        <input type="checkbox" checked={verifiedOnly} onChange={event => setVerifiedOnly(event.target.checked)} className="h-4 w-4" />
        Verified purchases only
      </label>
      <label className="flex items-center gap-2 pb-1.5 text-sm text-gray-800">
        <input type="checkbox" checked={withPhotosOnly} onChange={event => setWithPhotosOnly(event.target.checked)} className="h-4 w-4" />
        With photos
      </label>
      {!isDefault && <button type="button" onClick={() => { setSort('relevant'); setStarFilter('all'); setVerifiedOnly(false); setWithPhotosOnly(false); }} className="pb-1.5 text-xs font-semibold text-[#007185] underline hover:text-[#C7511F]">Reset options</button>}
    </div>
    {listLoading ? <p role="status">Loading product reviews…</p> : listError ? <div role="alert" className="rounded-xl border border-gray-200 bg-white p-4"><p>{listError}</p><button type="button" onClick={() => (isDefault ? onChanged() : setRetryNonce(value => value + 1))} className="mt-3 text-sm font-semibold text-orange-800 underline">Retry reviews</button></div> : <div className="space-y-3">
      {visible.length === 0 && isDefault && <div className="overflow-hidden rounded-xl border bg-white"><Image src="/images/review-community.png" alt="WINDELS marketplace customers and business owners" width={1000} height={600} className="h-44 w-full object-cover" /><p className="p-4 text-sm text-gray-600">No reviews yet — be the first to help the WMPC community shop with confidence.</p></div>}
      {visible.length === 0 && !isDefault && <p className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-600">No reviews match these options.</p>}
      {visible.map(review => <div key={review.id} className="rounded-xl border border-gray-200 bg-white p-4">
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
        {Array.isArray(review.images) && review.images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {review.images.map((imgUrl, idx) => (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                onClick={() => setLightboxUrl(imgUrl)}
                className="h-20 w-20 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 hover:border-orange-500"
              >
                <img src={imgUrl} alt={`Customer review attachment ${idx + 1}`} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {review.vendor_reply && <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm"><span className="font-medium text-gray-700">Vendor reply: </span><span className="text-gray-600">{review.vendor_reply}</span></div>}
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-600">
          <span>{review.helpful_count} found this helpful</span>
          <button type="button" onClick={() => voteHelpful(review.id)} className="rounded-full border border-gray-300 px-2.5 py-1 font-semibold text-gray-800 hover:border-gray-500">
            Helpful
          </button>
        </div>
      </div>)}
    </div>}

    {lightboxUrl && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customer review preview"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      >
        <button
          type="button"
          aria-label="Close preview backdrop"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 h-full w-full cursor-default"
        />
        <div className="relative z-10 max-h-[88vh] max-w-3xl">
          <img src={lightboxUrl} alt="Full size customer review attachment" className="max-h-[82vh] rounded-xl object-contain" />
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="mt-2 rounded-lg bg-white px-4 py-1.5 text-xs font-bold text-gray-900"
          >
            Close preview
          </button>
        </div>
      </div>
    )}
  </div>;
}
