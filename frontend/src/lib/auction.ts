'use client';

// ============================================================
// Auction Module (Session 37) — shared client helpers
//
// The countdown is rendered from a SERVER-SUPPLIED instant plus the
// server-supplied remaining milliseconds. The browser clock is only
// used to advance between polls, never to decide whether a bid is
// still valid — the backend re-checks `ends_at` on every write.
// ============================================================

export type AuctionStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'ENDING'
  | 'ENDED_AWAITING_PAYMENT'
  | 'PAYMENT_PENDING'
  | 'SOLD'
  | 'ENDED_NO_BIDS'
  | 'ENDED_RESERVE_NOT_MET'
  | 'WINNER_PAYMENT_EXPIRED'
  | 'UNSOLD'
  | 'CANCELLED'
  | 'DISPUTED';

export interface AuctionBidView {
  id: number;
  amount: number;
  accepted_at: string;
  /**
   * The schema enum is only ACTIVE | OUTBID | CANCELLED: "won" is derived from
   * the auction + winner rows, never from a bid status.
   */
  status: 'ACTIVE' | 'OUTBID' | 'CANCELLED';
  /** True when this row is the bid that won the auction (derived, not a status). */
  is_winning_bid?: boolean;
  display_name: string;
}

export interface AuctionView {
  id: number;
  product_id: number;
  vendor_id: number;
  mode: 'AUCTION' | 'AUCTION_BUY_NOW';
  status: AuctionStatus;
  quantity: number;
  start_price: number;
  min_increment: number;
  minimum_next_bid: number;
  current_price: number | null;
  buy_now_price: number | null;
  buy_now_available: boolean;
  reserve_set: boolean;
  reserve_met: boolean | null;
  reserve_price?: number;
  starts_at: string;
  ends_at: string;
  original_ends_at: string;
  anti_sniping_enabled: boolean;
  extension_count: number;
  payment_deadline_minutes: number;
  time_remaining_ms: number;
  is_open: boolean;
  /** True when the signed-in viewer is on this auction's watchlist. */
  is_watching: boolean;
  /**
   * How many times the win has cascaded to another bidder (Scenario E).
   * `> 0` means the viewer's offer is a fallback and must be accepted
   * explicitly before the payment form opens.
   */
  fallback_depth?: number;
  watcher_count: number;
  bid_count: number;
  my_bid_status: 'HIGHEST' | 'OUTBID' | null;
  bid_history: AuctionBidView[];
  rules: Record<string, unknown> | null;
  /**
   * Sanitised winner facts. `bidder_id` is deliberately absent: the server
   * scopes identity to the caller as `is_mine` and never ships an account id.
   */
  winner?: {
    id: number;
    final_amount: number | string;
    status: 'PENDING_PAYMENT' | 'PAID' | 'EXPIRED' | 'CANCELLED';
    payment_deadline: string;
    order_id: number | null;
    is_mine: boolean;
    /**
     * Present only when `is_mine` is true: whether the fallback consent step
     * (Scenario E) is already recorded server-side. The payment form must not
     * reopen the consent panel after a reload when this is true.
     */
    fallback_accepted?: boolean;
  } | null;
  product: {
    id: number;
    name: string;
    slug?: string;
    description?: string | null;
    images?: unknown;
    price?: number | string;
    category?: { id: number; name: string } | null;
    vendor?: {
      id: number;
      vendor_profile?: { business_name?: string; is_verified?: boolean } | null;
    } | null;
  };
}

export interface MyBidRow {
  auction: {
    id: number;
    status: AuctionStatus;
    product: { id: number; name: string; slug?: string; images?: unknown };
    current_price: number | null;
    ends_at: string;
    my_highest_bid: number;
    my_position: 'HIGHEST' | 'OUTBID';
    bucket: 'WINNING' | 'OUTBID' | 'WON' | 'LOST' | 'AWAITING_PAYMENT' | 'CANCELLED';
    winner?: {
      status: string;
      final_amount: number;
      order_id: number | null;
      payment_deadline: string;
      is_mine: boolean;
    } | null;
  };
  bids: { id: number; amount: number; accepted_at: string; status: string }[];
}

export const AUCTION_STATUS_LABEL: Record<AuctionStatus, string> = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  ACTIVE: 'Live',
  ENDING: 'Ending soon',
  ENDED_AWAITING_PAYMENT: 'Awaiting winner payment',
  PAYMENT_PENDING: 'Payment pending',
  SOLD: 'Sold',
  ENDED_NO_BIDS: 'Ended — no bids',
  ENDED_RESERVE_NOT_MET: 'Ended — reserve not met',
  WINNER_PAYMENT_EXPIRED: 'Winner payment expired',
  UNSOLD: 'Unsold',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Under dispute',
};

export const AUCTION_STATUS_TONE: Record<AuctionStatus, string> = {
  DRAFT: 'bg-neutral-100 text-neutral-700',
  SCHEDULED: 'bg-blue-50 text-blue-700',
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  ENDING: 'bg-amber-50 text-amber-800',
  ENDED_AWAITING_PAYMENT: 'bg-indigo-50 text-indigo-700',
  PAYMENT_PENDING: 'bg-indigo-50 text-indigo-700',
  SOLD: 'bg-emerald-100 text-emerald-800',
  ENDED_NO_BIDS: 'bg-neutral-100 text-neutral-700',
  ENDED_RESERVE_NOT_MET: 'bg-neutral-100 text-neutral-700',
  WINNER_PAYMENT_EXPIRED: 'bg-orange-50 text-orange-800',
  UNSOLD: 'bg-neutral-100 text-neutral-700',
  CANCELLED: 'bg-red-50 text-red-700',
  DISPUTED: 'bg-red-100 text-red-800',
};

/** Human countdown from a SERVER-supplied remaining-ms value. */
export function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00:00';
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** Local-time rendering of a server instant (never a server-local string). */
export function formatLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** Extract the first product image URL from the various stored shapes. */
export function firstImage(images: unknown): string | null {
  if (!images) return null;
  if (typeof images === 'string') return images;
  if (Array.isArray(images)) {
    const first = images[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object') {
      const url = (first as Record<string, unknown>).url ?? (first as Record<string, unknown>).secure_url;
      return typeof url === 'string' ? url : null;
    }
  }
  if (typeof images === 'object') {
    const url = (images as Record<string, unknown>).url;
    if (typeof url === 'string') return url;
  }
  return null;
}

/** Client-side pre-check only — the backend is authoritative. */
export function isBidAmountPlausible(amount: number, minimumNext: number): boolean {
  if (!Number.isFinite(amount)) return false;
  if (Math.round(amount * 100) / 100 !== amount) return false;
  return amount >= minimumNext;
}

export const AUCTION_POLL_MS = 10_000;

/** Bucket labels for the My Bids & Auctions dashboard. */
export const MY_BID_BUCKETS: { key: MyBidRow['auction']['bucket']; label: string; hint: string }[] = [
  { key: 'WINNING', label: 'Winning now', hint: 'You are the highest bidder' },
  { key: 'OUTBID', label: 'Outbid', hint: 'Someone has bid higher' },
  { key: 'AWAITING_PAYMENT', label: 'Awaiting payment', hint: 'You won — complete payment before the deadline' },
  { key: 'WON', label: 'Won', hint: 'Paid and confirmed' },
  { key: 'LOST', label: 'Lost / ended', hint: 'Auctions you did not win' },
  { key: 'CANCELLED', label: 'Cancelled', hint: 'Auctions cancelled by the vendor or platform' },
];
