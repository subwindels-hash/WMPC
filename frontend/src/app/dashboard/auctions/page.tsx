'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import {
  AUCTION_POLL_MS,
  MY_BID_BUCKETS,
  formatLocalDateTime,
  type MyBidRow,
} from '@/lib/auction';

/**
 * Customer dashboard — "My Bids & Auctions" (spec §10).
 *
 * Everything here is derived from the server's authoritative bid records
 * (`GET /auctions/me/bids`), never from local storage, so a customer who
 * clears their browser still sees the truth.
 */
function MyBidsPage() {
  const [rows, setRows] = useState<MyBidRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeBucket, setActiveBucket] = useState<MyBidRow['auction']['bucket']>('WINNING');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/auctions/me/bids');
      setRows((Array.isArray(res.data?.data) ? res.data.data : []) as MyBidRow[]);
      setLoadError('');
    } catch {
      // Polling keeps retrying, but the failure must be visible meanwhile —
      // an empty list must not claim "no bids" during an outage.
      setRows([]);
      setLoadError('Your bids could not be loaded right now. Retrying automatically.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), AUCTION_POLL_MS);
    return () => clearInterval(poll);
  }, [load]);

  const counts = useMemo(() => {
    const map = new Map<MyBidRow['auction']['bucket'], number>();
    for (const row of rows) map.set(row.auction.bucket, (map.get(row.auction.bucket) ?? 0) + 1);
    return map;
  }, [rows]);

  const visible = rows.filter((row) => row.auction.bucket === activeBucket);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900">My Bids &amp; Auctions</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Your live bids, wins awaiting payment, and completed auction purchases — all from your account records.
        </p>
      </header>

      {loadError && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry now</button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Bid status">
        {MY_BID_BUCKETS.map((bucket) => (
          <button
            key={bucket.key}
            role="tab"
            aria-selected={activeBucket === bucket.key}
            onClick={() => setActiveBucket(bucket.key)}
            title={bucket.hint}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${activeBucket === bucket.key ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
          >
            {bucket.label}
            <span className={`ml-2 rounded-full px-1.5 text-xs ${activeBucket === bucket.key ? 'bg-white/20' : 'bg-white'}`}>
              {counts.get(bucket.key) ?? 0}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-16 text-center text-neutral-500">Loading your bids…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 py-16 text-center">
          <p className="text-neutral-600">{MY_BID_BUCKETS.find((b) => b.key === activeBucket)?.hint}</p>
          <Link href="/auctions" className="mt-4 inline-block rounded-md bg-neutral-900 px-5 py-2.5 text-white">
            Browse live auctions
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((row) => (
            <li key={row.auction.id} className="rounded-xl border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/auctions/${row.auction.id}`} className="font-semibold text-neutral-900 hover:underline">
                    {row.auction.product.name}
                  </Link>
                  <p className="mt-1 text-sm text-neutral-600">
                    Your highest bid <strong>{formatNaira(row.auction.my_highest_bid)}</strong>
                    {' · '}
                    {row.auction.my_position === 'HIGHEST' ? (
                      <span className="text-emerald-700">you are currently winning</span>
                    ) : (
                      <span className="text-orange-700">outbid</span>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {['WINNING', 'OUTBID'].includes(row.auction.bucket)
                      ? `Ends ${formatLocalDateTime(row.auction.ends_at)}`
                      : row.auction.current_price != null
                        ? `Final/current price ${formatNaira(row.auction.current_price)}`
                        : 'No current price'}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {row.auction.bucket === 'AWAITING_PAYMENT' ? (
                    <Link href={`/auctions/${row.auction.id}`} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                      Complete payment
                    </Link>
                  ) : row.auction.bucket === 'WON' ? (
                    <Link href="/orders" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
                      View order
                    </Link>
                  ) : (
                    <Link href={`/auctions/${row.auction.id}`} className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
                      Open auction
                    </Link>
                  )}
                </div>
              </div>

              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-neutral-500">
                  {row.bids.length} bid{row.bids.length === 1 ? '' : 's'} on this auction
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-neutral-600">
                  {row.bids.map((bid) => (
                    <li key={bid.id} className="flex justify-between border-b border-neutral-100 py-1">
                      <span>{formatNaira(bid.amount)}</span>
                      <span>{formatLocalDateTime(bid.accepted_at)}</span>
                      <span>{bid.status === 'ACTIVE' ? 'Highest' : bid.status === 'OUTBID' ? 'Outbid' : 'Cancelled'}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <MyBidsPage />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
