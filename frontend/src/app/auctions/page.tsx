'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import {
  AUCTION_POLL_MS,
  AUCTION_STATUS_LABEL,
  AUCTION_STATUS_TONE,
  formatCountdown,
  formatLocalDateTime,
  firstImage,
  type AuctionView,
} from '@/lib/auction';

/**
 * Public auction catalogue (spec §3).
 * Only listings the backend considers publicly visible are returned;
 * this page renders whatever the API authorises, nothing more.
 */
export default function AuctionsIndexPage() {
  const [items, setItems] = useState<AuctionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'ENDING' | 'SCHEDULED'>('ALL');
  // Server-anchored clock: every item carries `time_remaining_ms` computed
  // by the backend. The browser only advances between polls, so a skewed
  // local clock cannot make an auction look open after it has closed.
  const [tickMs, setTickMs] = useState(0);
  const [syncedAt, setSyncedAt] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const res = await api.get('/auctions', {
        params: filter === 'ALL' ? {} : { status: filter },
      });
      setItems((res.data.data ?? []) as AuctionView[]);
      setSyncedAt(Date.now());
      setTickMs(0);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void load();
    const poll = setInterval(() => void load(), AUCTION_POLL_MS);
    return () => clearInterval(poll);
  }, [load]);

  useEffect(() => {
    const tick = setInterval(() => setTickMs(Date.now() - syncedAt), 1000);
    return () => clearInterval(tick);
  }, [syncedAt]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-neutral-900">Live auctions</h1>
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">
          Bid on products from WMPC vendors. The highest valid bid when the clock runs out wins, and the winner
          gets a real WMPC order with a payment deadline.
        </p>
      </header>

      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter auctions">
        {(['ALL', 'ACTIVE', 'ENDING', 'SCHEDULED'] as const).map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${filter === key ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
          >
            {key === 'ALL' ? 'All' : AUCTION_STATUS_LABEL[key]}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-16 text-center text-neutral-500">Loading auctions…</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 py-20 text-center">
          <p className="text-neutral-600">No auctions match this filter yet.</p>
          <Link href="/products" className="mt-4 inline-block rounded-md bg-neutral-900 px-5 py-2.5 text-white">Shop products</Link>
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const image = firstImage(item.product?.images);
            const remaining = Math.max(0, (item.time_remaining_ms ?? 0) - tickMs);
            const open = item.is_open ?? (item.status === 'ACTIVE' || item.status === 'ENDING');
            return (
              <li key={item.id} className="overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:shadow-md">
                <Link href={`/auctions/${item.id}`} className="block">
                  <div className="relative aspect-[4/3] bg-neutral-50">
                    {image ? (
                      <Image src={image} alt={item.product?.name ?? 'Auction item'} fill sizes="(max-width:640px) 100vw, 33vw" className="object-contain" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-neutral-400">No image</div>
                    )}
                    <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold ${AUCTION_STATUS_TONE[item.status]}`}>
                      {AUCTION_STATUS_LABEL[item.status]}
                    </span>
                  </div>
                  <div className="p-4">
                    <h2 className="line-clamp-2 text-sm font-semibold text-neutral-900">{item.product?.name}</h2>
                    <p className="mt-2 text-xs uppercase tracking-wide text-neutral-500">
                      {item.current_price == null ? 'Starting price' : 'Current bid'}
                    </p>
                    <p className="text-xl font-bold text-neutral-900">{formatNaira(item.current_price ?? item.start_price)}</p>
                    <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
                      <span>{item.bid_count} {item.bid_count === 1 ? 'bid' : 'bids'}</span>
                      {open ? (
                        <span className="font-mono tabular-nums text-neutral-700">{formatCountdown(remaining)} left</span>
                      ) : (
                        <span>{formatLocalDateTime(item.ends_at)}</span>
                      )}
                    </div>
                    {item.buy_now_price != null && item.buy_now_available && open ? (
                      <p className="mt-2 text-xs font-medium text-emerald-700">Buy now available · {formatNaira(item.buy_now_price)}</p>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
