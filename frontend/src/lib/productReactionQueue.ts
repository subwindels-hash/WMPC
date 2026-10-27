import type { AppDispatch } from '@/store';
import { loadProductReactions } from '@/store/productReactionsSlice';

// Legacy/slim product projections can omit reactions. Coalesce their card
// mounts, retries and focus refreshes into bounded batches, never one GET per
// card. Normal catalog/search/feed responses already include the summaries.
const queues = new WeakMap<AppDispatch, { viewerId: number | null; ids: Set<number>; timer: ReturnType<typeof setTimeout> }>();

export function queueProductReactionLoad(dispatch: AppDispatch, productId: number, viewerId: number | null): void {
  const existing = queues.get(dispatch);
  if (existing?.viewerId === viewerId) {
    existing.ids.add(productId);
    return;
  }
  if (existing) clearTimeout(existing.timer);
  const ids = new Set([productId]);
  const timer = setTimeout(() => {
    queues.delete(dispatch);
    const batch = [...ids];
    for (let start = 0; start < batch.length; start += 100) {
      void dispatch(loadProductReactions({ ids: batch.slice(start, start + 100), viewerId }));
    }
  }, 0);
  queues.set(dispatch, { viewerId, ids, timer });
}
