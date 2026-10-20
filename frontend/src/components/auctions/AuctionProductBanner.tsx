'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import {
  AUCTION_STATUS_LABEL,
  formatCountdown,
  formatLocalDateTime,
  type AuctionStatus,
} from '@/lib/auction';

interface AuctionSummary {
  id: number;
  status: AuctionStatus;
  current_price: number | null;
  start_price: number;
  minimum_next_bid: number;
  buy_now_price: number | null;
  buy_now_available: boolean;
  bid_count: number;
  starts_at: string;
  ends_at: string;
  time_remaining_ms: number;
  starts_in_ms: number;
  is_open: boolean;
}

/**
 * Sale-mode callout on the existing product page (spec §2/§3).
 *
 * A product with an auction keeps its normal WMPC product page — the auction
 * is an additional purchase mode on the same catalogue record, not a separate
 * storefront. This banner is the bridge between the two, and it simply points
 * at the authoritative auction page.
 */
export default function AuctionProductBanner({ productId }: { productId: number }) {
  const [auction, setAuction] = useState<AuctionSummary | null>(null);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Countdown is anchored to the SERVER's remaining milliseconds; the local
    // clock only advances it between polls, so a skewed browser cannot show a
    // closed auction as still open.
    let baseMs = 0;
    let syncedAt = 0;

    async function load() {
      try {
        const res = await api.get(`/auctions/product/${productId}`);
        const data = res.data?.data as AuctionSummary | null;
        if (cancelled) return;
        // Only surface an auction that is genuinely part of the purchase story.
        if (!data || !['ACTIVE', 'ENDING', 'SCHEDULED'].includes(data.status)) {
          setAuction(null);
          return;
        }
        setAuction(data);
        baseMs = data.time_remaining_ms ?? 0;
        syncedAt = Date.now();
        setRemaining(baseMs);
      } catch {
        if (!cancelled) setAuction(null);
      }
    }

    void load();
    const tick = setInterval(() => {
      if (!syncedAt) return;
      setRemaining(Math.max(0, baseMs - (Date.now() - syncedAt)));
    }, 1000);
    const poll = setInterval(() => void load(), 30_000);
    return () => {
      cancelled = true;
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [productId]);

  if (!auction) return null;
  const scheduled = auction.status === 'SCHEDULED';
  // `remaining` is the server's time_remaining_ms minus the local time elapsed
  // since the last poll. A scheduled listing counts down to its START instead.
  const elapsedMs = Math.max(0, (auction.time_remaining_ms ?? 0) - remaining);
  const countdownMs = scheduled
    ? Math.max(0, (auction.starts_in_ms ?? 0) - elapsedMs)
    : remaining;

  return (
    <div className="mt-3 rounded-lg border border-[#F7CA00] bg-[#FFF8E1] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7A5B00]">
            {scheduled ? 'Auction scheduled' : 'This item is also up for auction'}
          </p>
          <p className="mt-1 text-sm text-[#0F1111]">
            {auction.current_price == null
              ? `Starting bid ${formatNaira(auction.start_price)}`
              : `Current highest bid ${formatNaira(auction.current_price)}`}
            {' · '}
            {auction.bid_count} bid{auction.bid_count === 1 ? '' : 's'}
            {' · '}
            {scheduled
              ? `bidding opens in ${formatCountdown(countdownMs)} · ${formatLocalDateTime(auction.starts_at)}`
              : `${formatCountdown(countdownMs)} left`}
          </p>
          {auction.buy_now_available && auction.buy_now_price != null && auction.is_open ? (
            <p className="mt-0.5 text-xs text-[#067D62]">Buy now available at {formatNaira(auction.buy_now_price)}</p>
          ) : null}
        </div>
        <Link
          href={`/auctions/${auction.id}`}
          className="shrink-0 rounded-md bg-[#0F1111] px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800"
        >
          {scheduled ? 'View auction' : 'Bid now'}
        </Link>
      </div>
      <p className="mt-2 text-[11px] text-[#565959]">
        {AUCTION_STATUS_LABEL[auction.status]} · Bidding does not reserve stock; the winner is charged only after
        completing payment.
      </p>
    </div>
  );
}
