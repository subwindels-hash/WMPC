'use client';

import { useEffect, useId } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import type { AppDispatch, RootState } from '@/store';
import type { Product, ProductReaction } from '@/types/product.types';
import { reactionViewerChanged, saveProductReaction, seedProductReaction } from '@/store/productReactionsSlice';
import { queueProductReactionLoad } from '@/lib/productReactionQueue';

export type ReactableProduct = Pick<Product, 'id' | 'name' | 'reactions'>;
// Fixed locale keeps SSR/hydration stable. Exact accessible totals accompany
// compact visual counts, even on the narrowest two-column cards.
const exactCount = new Intl.NumberFormat(undefined);
const shortCount = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 0 });
const compactCount = (value: number) => (value >= 1000 ? shortCount : exactCount).format(value);
// Buttons stay within a ~90px two-up footprint (11px type, 10px glyph) so
// counts never clip on the denser catalog grid (2-7 minmax(0,1fr) columns).

/** Shared compact controls, outside product links/purchase buttons. Redux keeps
 * repeated cards for the same product in sync and blocks duplicate writes. */
export default function ProductReactionButtons({ product, className = '' }: { product: ReactableProduct; className?: string }) {
  const dispatch = useDispatch<AppDispatch>();
  const router = useRouter();
  const descriptionId = useId();
  const viewerId = useSelector((state: RootState) => state.auth?.isAuthenticated ? state.auth.user?.id ?? null : null);
  const reactionState = useSelector((state: RootState) => state.productReactions);
  const entry = reactionState?.viewerId === viewerId ? reactionState.byProduct[product.id] : undefined;
  const initial = product.reactions?.viewer_id === viewerId ? product.reactions : undefined;
  const summary = entry ? entry.summary : initial;
  const validProduct = Number.isInteger(product.id) && product.id > 0;
  const loading = validProduct && !summary && !entry?.error;
  const pending = Boolean(entry?.pending);

  useEffect(() => {
    if (!validProduct) return;
    dispatch(reactionViewerChanged(viewerId));
    if (initial) dispatch(seedProductReaction(initial));
    else queueProductReactionLoad(dispatch, product.id, viewerId);
  }, [dispatch, initial, product.id, validProduct, viewerId]);

  useEffect(() => {
    if (!validProduct) return;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') queueProductReactionLoad(dispatch, product.id, viewerId);
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [dispatch, product.id, validProduct, viewerId]);

  function react(reaction: ProductReaction) {
    if (!viewerId) {
      const redirect = `${window.location.pathname}${window.location.search}`;
      router.push(`/login?redirect=${encodeURIComponent(redirect)}`);
      return;
    }
    if (!summary || pending || entry?.loading) return;
    void dispatch(saveProductReaction({ productId: product.id, reaction: summary.user_reaction === reaction ? null : reaction }));
  }

  if (!validProduct) return null;
  const disabled = pending || Boolean(entry?.loading) || !summary;
  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <div role="group" aria-label={`Product reactions — ${product.name}`} aria-busy={loading || pending} className="flex max-w-full items-center gap-1">
        {(['LIKE', 'UNLIKE'] as const).map((reaction) => {
          const selected = summary?.user_reaction === reaction;
          const count = summary ? reaction === 'LIKE' ? summary.like_count : summary.unlike_count : null;
          const label = reaction === 'LIKE' ? 'Like' : 'Unlike';
          return (
            <button
              key={reaction}
              type="button"
              aria-label={`${label} this product — ${product.name}`}
              aria-describedby={descriptionId}
              aria-pressed={selected}
              title={`${selected ? `Remove ${label.toLowerCase()}` : `${label} this product`}${count !== null ? ` · ${exactCount.format(count)} ${label.toLowerCase()}s` : ''}`}
              disabled={disabled}
              onClick={(event) => { event.preventDefault(); event.stopPropagation(); react(reaction); }}
              className={`inline-flex min-h-8 min-w-0 items-center justify-center gap-px rounded border px-0.5 py-1 font-sans text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${selected
                ? reaction === 'LIKE' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-rose-600 bg-rose-50 text-rose-800'
                : 'border-gray-200 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50'}`}
            >
              <span aria-hidden="true" className="text-[10px] leading-none">{reaction === 'LIKE' ? '👍' : '👎'}</span>
              <span aria-hidden="true">{count === null ? '—' : compactCount(count)}</span>
            </button>
          );
        })}
      </div>
      <span id={descriptionId} className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {pending ? 'Saving reaction. ' : ''}{summary ? `${exactCount.format(summary.like_count)} likes, ${exactCount.format(summary.unlike_count)} unlikes.${summary.user_reaction ? ` You selected ${summary.user_reaction === 'LIKE' ? 'Like' : 'Unlike'}.` : ''}` : loading ? 'Loading reaction counts.' : 'Reaction counts unavailable.'}
      </span>
      {entry?.error && <p role="alert" className="mt-1 text-[11px] leading-4 text-rose-700">
        {entry.error}{' '}
        <button type="button" aria-label={`Retry reactions for ${product.name}`} disabled={Boolean(entry.loading)} className="font-semibold underline focus-visible:outline focus-visible:outline-2" onClick={(event) => {
          event.preventDefault(); event.stopPropagation(); queueProductReactionLoad(dispatch, product.id, viewerId);
        }}>Retry<span className="sr-only"> reactions for {product.name}</span></button>
      </p>}
    </div>
  );
}
