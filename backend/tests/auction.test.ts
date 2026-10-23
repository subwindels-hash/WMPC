import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUCTION_TRANSITIONS,
  auctionTransitionAllowed,
  minimumNextBid,
  isAuctionOpen,
  isInSnipingWindow,
  computeSnipingExtension,
  resolveWinningBid,
  reserveMet,
  evaluateBidEligibility,
  evaluateBidFraudSignals,
  validateAuctionConfig,
  maskDisplayName,
  maskUsername,
  decorateAuctionView,
  decorateAuctionCard,
  pickCurrentWinner,
} from '../src/services/auction.service.js';
import {
  DEFAULT_AUCTION_CONFIG,
  mergeAuctionConfig,
  validateAuctionConfigPatch,
  isCategoryAuctionEligible,
  resolveStoredAuctionConfig,
} from '../src/services/auctionConfig.service.js';

// ============================================================
// Auction Module (Session 37) — pure-decision contracts
// These lock the rules that decide money and winners. Every
// function under test is I/O-free, so the suite needs no DB.
// ============================================================

const NOW = new Date('2026-10-20T12:00:00.000Z');

function auction(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    vendor_id: 10,
    mode: 'AUCTION',
    status: 'ACTIVE',
    quantity: 1,
    start_price: 50_000,
    min_increment: 2_000,
    reserve_price: null,
    buy_now_price: null,
    buy_now_available: false,
    starts_at: new Date('2026-10-20T10:00:00.000Z'),
    ends_at: new Date('2026-10-20T14:00:00.000Z'),
    anti_sniping_enabled: true,
    anti_sniping_window_minutes: 2,
    anti_sniping_extension_minutes: 2,
    max_extensions: 12,
    extension_count: 0,
    current_price: null,
    current_bid_id: null,
    bid_count: 0,
    payment_deadline_minutes: 1440,
    ...over,
  };
}

function bid(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    bidder_id: 100,
    amount: 52_000,
    status: 'ACTIVE',
    accepted_at: new Date('2026-10-20T11:00:00.000Z'),
    ...over,
  };
}

const config = DEFAULT_AUCTION_CONFIG;

// ------------------------------------------------------------------
// 1. Vendor creates and schedules an auction
// ------------------------------------------------------------------
describe('auction creation validation (spec §2)', () => {
  const base = {
    productId: 1,
    startPrice: 50_000,
    minIncrement: 2_000,
    startsAt: new Date(Date.now() + 60 * 60_000),
    endsAt: new Date(Date.now() + 48 * 60 * 60_000),
    quantity: 1,
  };

  it('accepts a well-formed auction', () => {
    expect(validateAuctionConfig(base, config, 3).ok).toBe(true);
  });

  it('rejects a start price below the platform floor', () => {
    const r = validateAuctionConfig({ ...base, startPrice: 10 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_START_PRICE_TOO_LOW');
  });

  it('rejects a start price above the platform ceiling', () => {
    const r = validateAuctionConfig({ ...base, startPrice: config.max_start_price + 1 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_START_PRICE_TOO_HIGH');
  });

  it('rejects an increment below the platform minimum', () => {
    const r = validateAuctionConfig({ ...base, minIncrement: 1 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_INCREMENT_TOO_LOW');
  });

  it('rejects an end time at or before the start time', () => {
    const r = validateAuctionConfig({ ...base, endsAt: base.startsAt }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_INVALID_WINDOW');
  });

  it('rejects sub-minimum and over-maximum durations', () => {
    const short = validateAuctionConfig(
      { ...base, endsAt: new Date(base.startsAt.getTime() + 60_000) },
      config,
      3
    );
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.code).toBe('AUCTION_DURATION_TOO_SHORT');

    const long = validateAuctionConfig(
      { ...base, endsAt: new Date(base.startsAt.getTime() + (config.max_duration_minutes + 1) * 60_000) },
      config,
      3
    );
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.code).toBe('AUCTION_DURATION_TOO_LONG');
  });

  it('rejects a reserve below the starting bid', () => {
    const r = validateAuctionConfig({ ...base, reservePrice: 40_000 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_RESERVE_BELOW_START');
  });

  it('rejects a Buy Now price at or below the starting bid', () => {
    const r = validateAuctionConfig({ ...base, buyNowPrice: 50_000 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_BUY_NOW_BELOW_START');
  });

  it('rejects auctions in a category the platform disables', () => {
    const restricted = mergeAuctionConfig(config, { disabled_categories: [9] });
    expect(isCategoryAuctionEligible(restricted, 9)).toBe(false);
    const r = validateAuctionConfig(base, restricted, 9);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_CATEGORY_INELIGIBLE');
  });

  it('rejects fractional kobo amounts (decimal-safety)', () => {
    const r = validateAuctionConfig({ ...base, startPrice: 50_000.005 }, config, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_INVALID_VALUE');
  });

  it('rejects a non-integer or out-of-range quantity', () => {
    expect(validateAuctionConfig({ ...base, quantity: 0 }, config, 3).ok).toBe(false);
    expect(validateAuctionConfig({ ...base, quantity: 1.5 }, config, 3).ok).toBe(false);
    expect(validateAuctionConfig({ ...base, quantity: 101 }, config, 3).ok).toBe(false);
  });
});

// ------------------------------------------------------------------
// 2. Auction becomes active at the correct time (server clock)
// ------------------------------------------------------------------
describe('auction window is server-clock driven (spec §6)', () => {
  it('is not open before the start time', () => {
    const a = auction({ status: 'SCHEDULED', starts_at: new Date('2026-10-20T13:00:00.000Z') });
    expect(isAuctionOpen(a, NOW)).toBe(false);
  });

  it('is open between start and end', () => {
    expect(isAuctionOpen(auction(), NOW)).toBe(true);
  });

  it('is closed exactly at the end time', () => {
    expect(isAuctionOpen(auction(), new Date('2026-10-20T14:00:00.000Z'))).toBe(false);
  });

  it('is closed for non-open statuses even inside the window', () => {
    for (const status of ['DRAFT', 'SCHEDULED', 'ENDED_AWAITING_PAYMENT', 'SOLD', 'CANCELLED', 'DISPUTED']) {
      expect(isAuctionOpen(auction({ status }), NOW)).toBe(false);
    }
  });

  it('is open in both ACTIVE and ENDING', () => {
    expect(isAuctionOpen(auction({ status: 'ACTIVE' }), NOW)).toBe(true);
    expect(isAuctionOpen(auction({ status: 'ENDING' }), NOW)).toBe(true);
  });

  it('treats timezone offsets as absolute instants (DST-safe)', () => {
    // 15:00+01:00 and 14:00Z are the SAME instant — a daylight-saving change
    // in the viewer's zone must not move the server deadline.
    const startsAt = new Date('2026-10-20T15:00:00+01:00');
    const endsAt = new Date('2026-10-20T16:00:00+01:00');
    expect(startsAt.toISOString()).toBe('2026-10-20T14:00:00.000Z');
    const a = auction({ status: 'ACTIVE', starts_at: startsAt, ends_at: endsAt });
    expect(isAuctionOpen(a, new Date('2026-10-20T14:59:59.000Z'))).toBe(true);
    expect(isAuctionOpen(a, new Date('2026-10-20T15:00:00.000Z'))).toBe(false);
  });
});

// ------------------------------------------------------------------
// 3 & 4. Minimum next bid — the example from the spec
// ------------------------------------------------------------------
describe('minimum next bid (spec §4 example)', () => {
  it('equals the starting price before any bid exists', () => {
    expect(minimumNextBid(auction())).toBe(50_000);
  });

  it('is current highest + increment (₦50,000 + ₦2,000 = ₦52,000)', () => {
    expect(minimumNextBid(auction({ current_price: 50_000 }))).toBe(52_000);
  });

  it('opens at the starting price with no increment added', () => {
    expect(minimumNextBid({ start_price: 0.1, min_increment: 0.2, current_price: null })).toBe(0.1);
  });

  it('rounds to kobo without floating-point drift', () => {
    // 0.1 + 0.2 is 0.30000000000000004 in IEEE-754; the helper must not
    // carry that into a money comparison.
    expect(minimumNextBid({ start_price: 0.1, min_increment: 0.2, current_price: 0.1 })).toBe(0.3);
    // 810.10 + 100.20 = 910.3000000000001 in IEEE-754 → must land on 910.3
    expect(minimumNextBid({ start_price: 100, min_increment: 100.2, current_price: 810.1 })).toBe(910.3);
  });
});

describe('bid eligibility (spec §4 step 3)', () => {
  const base = {
    now: NOW,
    bidderId: 100,
    vendorId: 10,
    bidderAccountStatus: 'ACTIVE',
    bidderEmailVerified: true,
    config,
  };

  it('accepts a bid at exactly the minimum next bid', () => {
    const r = evaluateBidEligibility({
      ...base,
      auction: auction({ current_price: 50_000 }),
      amount: 52_000,
    });
    expect(r.ok).toBe(true);
  });

  it('rejects a below-minimum bid with the exact required amount', () => {
    const r = evaluateBidEligibility({
      ...base,
      auction: auction({ current_price: 50_000 }),
      amount: 51_999,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe('AUCTION_BID_TOO_LOW');
      expect(r.message).toContain('52,000');
    }
  });

  it('rejects the first bid below the starting price', () => {
    const r = evaluateBidEligibility({ ...base, auction: auction(), amount: 49_999 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_BID_TOO_LOW');
  });

  it('blocks a vendor bidding on their own listing', () => {
    const r = evaluateBidEligibility({
      ...base,
      bidderId: 10,
      auction: auction({ current_price: 50_000 }),
      amount: 60_000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_SELF_BID_FORBIDDEN');
  });

  it('rejects bids on a closed auction', () => {
    const r = evaluateBidEligibility({
      ...base,
      auction: auction({ status: 'ENDED_AWAITING_PAYMENT' }),
      amount: 60_000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_CLOSED');
  });

  it('refuses Buy Now before the auction starts (UI and API agree)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).not.toContain("!isAuctionOpen(auction, now) && auction.status !== 'SCHEDULED'");
    expect(src).toContain("auction.status === 'SCHEDULED' || !isAuctionOpen(auction, now)");
    expect(src).toContain("'AUCTION_NOT_STARTED' : 'AUCTION_CLOSED'");
    // The public view never advertises Buy Now on a lot that is not open.
    const view = decorateAuctionView(
      { ...auction({ status: 'SCHEDULED', buy_now_price: 90_000, mode: 'AUCTION_BUY_NOW', starts_at: new Date('2026-10-20T13:00:00.000Z') }), product: { id: 7, name: 'Vintage Watch' }, bids: [], winners: [], watchers: [] },
      null,
      NOW
    );
    expect(view.buy_now_available).toBe(false);
  });

  it('rejects bids before the auction starts', () => {
    const r = evaluateBidEligibility({
      ...base,
      auction: auction({ status: 'SCHEDULED', starts_at: new Date('2026-10-20T13:00:00.000Z') }),
      amount: 60_000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_NOT_STARTED');
  });

  it('rejects bids from a non-active account', () => {
    const r = evaluateBidEligibility({
      ...base,
      bidderAccountStatus: 'SUSPENDED',
      auction: auction({ current_price: 50_000 }),
      amount: 60_000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_BIDDER_INELIGIBLE');
  });

  it('enforces email verification only when the platform requires it', () => {
    const strict = mergeAuctionConfig(config, { bidder_verification_required: true });
    const r = evaluateBidEligibility({
      ...base,
      bidderEmailVerified: false,
      config: strict,
      auction: auction({ current_price: 50_000 }),
      amount: 60_000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_BIDDER_UNVERIFIED');
  });
});

// ------------------------------------------------------------------
// 5. Closed auctions reject new bids — covered above; also status gate
// ------------------------------------------------------------------
describe('status machine (spec §9)', () => {
  it('allows only the documented transitions', () => {
    expect(auctionTransitionAllowed('DRAFT', 'SCHEDULED')).toBe(true);
    expect(auctionTransitionAllowed('SCHEDULED', 'ACTIVE')).toBe(true);
    expect(auctionTransitionAllowed('ACTIVE', 'ENDING')).toBe(true);
    expect(auctionTransitionAllowed('ACTIVE', 'CANCELLED')).toBe(true);
    expect(auctionTransitionAllowed('ENDING', 'ENDED_AWAITING_PAYMENT')).toBe(true);
    expect(auctionTransitionAllowed('ENDED_AWAITING_PAYMENT', 'SOLD')).toBe(true);
    expect(auctionTransitionAllowed('ENDED_AWAITING_PAYMENT', 'WINNER_PAYMENT_EXPIRED')).toBe(true);
    expect(auctionTransitionAllowed('WINNER_PAYMENT_EXPIRED', 'UNSOLD')).toBe(true);
    expect(auctionTransitionAllowed('UNSOLD', 'SCHEDULED')).toBe(true);
  });

  it('forbids skipping straight from ACTIVE to SOLD', () => {
    expect(auctionTransitionAllowed('ACTIVE', 'SOLD')).toBe(false);
  });

  it('treats CANCELLED as terminal', () => {
    expect(AUCTION_TRANSITIONS.CANCELLED).toEqual([]);
    for (const target of ['ACTIVE', 'SOLD', 'SCHEDULED', 'DISPUTED']) {
      expect(auctionTransitionAllowed('CANCELLED', target)).toBe(false);
    }
  });

  it('forbids reviving a sold auction except into a dispute', () => {
    expect(auctionTransitionAllowed('SOLD', 'ACTIVE')).toBe(false);
    expect(auctionTransitionAllowed('SOLD', 'DISPUTED')).toBe(true);
  });

  it('has a transition entry for every declared status', () => {
    for (const status of [
      'DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDING', 'ENDED_AWAITING_PAYMENT',
      'PAYMENT_PENDING', 'SOLD', 'ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET',
      'WINNER_PAYMENT_EXPIRED', 'UNSOLD', 'CANCELLED', 'DISPUTED',
    ]) {
      expect(AUCTION_TRANSITIONS[status]).toBeDefined();
    }
  });
});

// ------------------------------------------------------------------
// 6 & 22. Simultaneous / concurrent bids — ordering by server clock
// ------------------------------------------------------------------
describe('winner selection (spec §5, §16.6, §16.22)', () => {
  it('picks the highest amount regardless of arrival order', () => {
    const winner = resolveWinningBid([
      bid({ id: 1, amount: 52_000, accepted_at: new Date('2026-10-20T11:00:00Z') }),
      bid({ id: 2, amount: 60_000, accepted_at: new Date('2026-10-20T11:05:00Z') }),
      bid({ id: 3, amount: 55_000, accepted_at: new Date('2026-10-20T11:02:00Z') }),
    ]);
    expect(winner?.id).toBe(2);
    expect(Number(winner?.amount)).toBe(60_000);
  });

  // Scenario D — published default tie-break rule.
  it('breaks an equal-amount tie in favour of the FIRST server-accepted bid', () => {
    const winner = resolveWinningBid([
      // Deliberately out of order: the later-arriving equal bid is first in
      // the array, and the earlier one must still win.
      bid({ id: 9, bidder_id: 200, amount: 60_000, accepted_at: new Date('2026-10-20T11:09:00Z') }),
      bid({ id: 4, bidder_id: 300, amount: 60_000, accepted_at: new Date('2026-10-20T11:01:00Z') }),
    ]);
    expect(winner?.id).toBe(4);
    expect(winner?.bidder_id).toBe(300);
  });

  it('never picks a cancelled bid even when it is the highest', () => {
    const winner = resolveWinningBid([
      bid({ id: 1, amount: 99_000, status: 'CANCELLED' }),
      bid({ id: 2, amount: 60_000, status: 'ACTIVE' }),
    ]);
    expect(winner?.id).toBe(2);
  });

  it('returns null when every bid was cancelled', () => {
    expect(resolveWinningBid([bid({ status: 'CANCELLED' })])).toBeNull();
  });

  it('returns null for no bids at all', () => {
    expect(resolveWinningBid([])).toBeNull();
  });

  it('is order-independent: shuffling the input cannot change the winner', () => {
    const bids = [
      bid({ id: 1, amount: 52_000, accepted_at: new Date('2026-10-20T11:00:00Z') }),
      bid({ id: 2, amount: 80_000, accepted_at: new Date('2026-10-20T11:20:00Z') }),
      bid({ id: 3, amount: 80_000, accepted_at: new Date('2026-10-20T11:10:00Z') }),
      bid({ id: 4, amount: 61_000, accepted_at: new Date('2026-10-20T11:05:00Z') }),
    ];
    const permutations = [
      [0, 1, 2, 3], [3, 2, 1, 0], [1, 3, 0, 2], [2, 0, 3, 1],
    ];
    for (const order of permutations) {
      const winner = resolveWinningBid(order.map((i) => bids[i]));
      // Highest is 80,000; earliest of the two 80,000 bids is id 3.
      expect(winner?.id).toBe(3);
    }
  });

  it('does not let a Decimal string amount disturb numeric comparison', () => {
    const winner = resolveWinningBid([
      bid({ id: 1, amount: '52000.00' as unknown as number }),
      bid({ id: 2, amount: '52000.50' as unknown as number }),
    ]);
    expect(winner?.id).toBe(2);
  });
});

// ------------------------------------------------------------------
// 8. Anti-sniping extensions
// ------------------------------------------------------------------
describe('anti-sniping (spec §6)', () => {
  const endsAt = new Date('2026-10-20T14:00:00.000Z');

  it('detects a bid inside the closing window', () => {
    const a = auction({ ends_at: endsAt });
    expect(isInSnipingWindow(a, new Date('2026-10-20T13:59:00Z'))).toBe(true);
    expect(isInSnipingWindow(a, new Date('2026-10-20T13:58:30Z'))).toBe(true);
    expect(isInSnipingWindow(a, new Date('2026-10-20T13:57:59Z'))).toBe(false);
  });

  it('extends the end time by the full window, not by "now + window"', () => {
    const a = auction({ ends_at: endsAt });
    const now = new Date('2026-10-20T13:59:00Z');
    expect(computeSnipingExtension(a, now)?.toISOString()).toBe('2026-10-20T14:02:00.000Z');

    // The regression this guards: at the very start of the window a
    // `now + extensions` implementation adds almost nothing.
    const atWindowOpen = new Date('2026-10-20T13:58:00.001Z');
    expect(computeSnipingExtension(a, atWindowOpen)?.toISOString()).toBe('2026-10-20T14:02:00.000Z');

    // ...and mid-window it adds only the remainder (30 s instead of 2 min).
    const midWindow = new Date('2026-10-20T13:58:30Z');
    expect(computeSnipingExtension(a, midWindow)?.toISOString()).toBe('2026-10-20T14:02:00.000Z');
  });

  it('always grants exactly one extension period per qualifying bid', () => {
    const a = auction({ ends_at: endsAt });
    for (const offsetMs of [1, 1_000, 30_000, 60_000, 119_000]) {
      const now = new Date(endsAt.getTime() - offsetMs);
      const extended = computeSnipingExtension(a, now)!;
      expect(extended.getTime() - endsAt.getTime()).toBe(120_000);
    }
  });

  it('does not extend a bid placed outside the window', () => {
    const a = auction({ ends_at: endsAt });
    expect(computeSnipingExtension(a, new Date('2026-10-20T13:50:00Z'))).toBeNull();
  });

  it('does not extend when anti-sniping is disabled', () => {
    const a = auction({ ends_at: endsAt, anti_sniping_enabled: false });
    expect(computeSnipingExtension(a, new Date('2026-10-20T13:59:00Z'))).toBeNull();
  });

  it('honours the maximum extension policy', () => {
    const exhausted = auction({ ends_at: endsAt, max_extensions: 3, extension_count: 3 });
    expect(computeSnipingExtension(exhausted, new Date('2026-10-20T13:59:00Z'))).toBeNull();

    const remaining = auction({ ends_at: endsAt, max_extensions: 3, extension_count: 2 });
    expect(computeSnipingExtension(remaining, new Date('2026-10-20T13:59:00Z'))).not.toBeNull();
  });

  it('resets the window after each qualifying bid (chained extensions)', () => {
    const a = auction({ ends_at: endsAt, max_extensions: 5, extension_count: 0 });
    const first = computeSnipingExtension(a, new Date('2026-10-20T13:59:00Z'))!;
    expect(first.toISOString()).toBe('2026-10-20T14:02:00.000Z');

    // A bid one minute into the extension is again inside the window of the
    // NEW end time, so it extends again (window resets).
    const a2 = auction({ ends_at: first, max_extensions: 5, extension_count: 1 });
    // first is 14:02:00, so the second bid pushes it to 14:04:00 — one full
    // period past the (already extended) end, never `now + period`.
    const second = computeSnipingExtension(a2, new Date('2026-10-20T14:00:30Z'))!;
    expect(second.toISOString()).toBe('2026-10-20T14:04:00.000Z');
  });

  it('never extends a bid arriving after the end time', () => {
    const a = auction({ ends_at: endsAt });
    expect(computeSnipingExtension(a, new Date('2026-10-20T14:00:01Z'))).toBeNull();
  });
});

// ------------------------------------------------------------------
// 9, 11. Reserve rules
// ------------------------------------------------------------------
describe('reserve price (spec §5 scenario C)', () => {
  it('treats an absent reserve as always met', () => {
    expect(reserveMet({ reserve_price: null }, 1)).toBe(true);
  });

  it('is met at or above the reserve', () => {
    expect(reserveMet({ reserve_price: 60_000 }, 60_000)).toBe(true);
    expect(reserveMet({ reserve_price: 60_000 }, 60_001)).toBe(true);
  });

  it('is not met below the reserve', () => {
    expect(reserveMet({ reserve_price: 60_000 }, 59_999)).toBe(false);
  });

  it('compares Decimal reserve values numerically, not lexically', () => {
    expect(reserveMet({ reserve_price: '100000.00' as unknown as number }, 99_999)).toBe(false);
    expect(reserveMet({ reserve_price: '100000.00' as unknown as number }, 100_000)).toBe(true);
  });
});

// ------------------------------------------------------------------
// 10. No-bid auctions / auction view decorations
// ------------------------------------------------------------------
describe('public auction view (spec §3)', () => {
  const product = { id: 7, name: 'Vintage Watch' };

  function view(over: Record<string, unknown> = {}, bids: unknown[] = []) {
    return decorateAuctionView(
      {
        ...auction({ current_price: 52_000, current_bid_id: 5, bid_count: 2, reserve_price: 60_000 }),
        product,
        bids,
        winner: null,
        watchers: [{ user_id: 1 }, { user_id: 2 }],
        ...over,
      },
      null,
      NOW
    );
  }

  it('exposes current price, minimum next bid and countdown from the server clock', () => {
    const v = view();
    expect(v.current_price).toBe(52_000);
    expect(v.minimum_next_bid).toBe(54_000);
    expect(v.time_remaining_ms).toBe(2 * 60 * 60_000);
    expect(v.is_open).toBe(true);
  });

  it('never exposes the reserve AMOUNT while the auction is live', () => {
    const v = view();
    expect(v.reserve_price).toBeUndefined();
    expect(v.reserve_set).toBe(true);
    // Only the met/not-met status is public.
    expect(v.reserve_met).toBe(false);
  });

  it('reveals the reserve amount only after the auction closes', () => {
    const v = view({ status: 'SOLD', reserve_price: 60_000 });
    expect(v.reserve_price).toBe(60_000);
  });

  it('masks bidder identities in the public bid history', () => {
    const v = view({}, [
      {
        id: 1,
        amount: 52_000,
        accepted_at: NOW,
        status: 'ACTIVE',
        bidder_id: 999,
        bidder: { first_name: 'Chinedu', last_name: 'Okafor', email: 'c@example.com', phone: '+2348000000' },
      },
    ]);
    const entry = v.bid_history[0];
    expect(entry.display_name).toBe('Ch*** Ok***');
    // No raw PII fields survive the projection.
    expect(JSON.stringify(v.bid_history)).not.toContain('c@example.com');
    expect(JSON.stringify(v.bid_history)).not.toContain('+2348000000');
    expect(JSON.stringify(v.bid_history)).not.toContain('Chinedu');
    expect(entry).not.toHaveProperty('bidder_id');
  });

  it('reports the viewer\'s own standing without leaking anyone else\'s', () => {
    const bids = [
      { id: 5, amount: 52_000, accepted_at: NOW, status: 'ACTIVE', bidder_id: 42, bidder: { first_name: 'Ada', last_name: 'Eze' } },
    ];
    const asLeader = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5 }), product, bids, winner: null, watchers: [] },
      42,
      NOW
    );
    expect(asLeader.my_bid_status).toBe('HIGHEST');

    const asOutsider = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5 }), product, bids, winner: null, watchers: [] },
      77,
      NOW
    );
    expect(asOutsider.my_bid_status).toBeNull();
  });

  it('never demotes the bid it just accepted', () => {
    // Regression: the OUTBID sweep used to match every ACTIVE row, including
    // the row created two statements earlier, so `current_bid_id` pointed at
    // an OUTBID bid and every view called the leader "outbid".
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const bidPath = src.slice(src.indexOf('export async function placeBid'), src.indexOf('export async function buyNow'));
    expect(bidPath).toContain("where: { auction_id: auctionId, status: 'ACTIVE', id: { not: bid.id } }");
  });

  it('scopes an idempotency key to the auction it was used on', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain('if (existing.auction_id !== auctionId)');
    expect(src).toContain("createError(409, 'AUCTION_BID_REPLAY'");
  });

  it('has no same-amount shortcut that reports an unplaced bid as accepted', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    // Eligibility is the single authority: a repeat of the leading amount is
    // rejected by the minimum-next-bid rule, not silently "accepted".
    expect(src).not.toContain('const dupe = await tx.auctionBid.findFirst');
  });

  it('derives the winning bid for the UI instead of a non-existent status', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain('is_winning_bid: auction.winner_bid_id != null && auction.winner_bid_id === b.id');
    const view = decorateAuctionView(
      {
        ...auction({ current_price: 52_000, current_bid_id: 7, winner_bid_id: 7, status: 'ENDED_AWAITING_PAYMENT' }),
        product,
        bids: [
          { id: 7, amount: '52000.00', accepted_at: NOW, status: 'ACTIVE', bidder: { first_name: 'Chidi', last_name: 'Okafor' } },
          { id: 6, amount: '51000.00', accepted_at: NOW, status: 'OUTBID', bidder: { first_name: 'Ada', last_name: 'Eze' } },
        ],
        winners: [],
        watchers: [],
      },
      1,
      NOW
    );
    expect(view.bid_history[0].is_winning_bid).toBe(true);
    expect(view.bid_history[1].is_winning_bid).toBe(false);
    expect(view.bid_history[0].display_name).toMatch(/\*/);
    expect(view.bid_history[0].bidder_id).toBeUndefined();
  });

  it('keeps the bid-status enum to three values and expresses "won" elsewhere', () => {
    // The winning bid stays ACTIVE; "this auction was won" lives on
    // auction_winners + auctions.status. Widening the enum would mean an
    // ALTER TYPE migration for a purely cosmetic field.
    const schemaSrc = fs.readFileSync(path.resolve(__dirname, '../prisma/schema.prisma'), 'utf8');
    const enumBlock = schemaSrc.match(/enum AuctionBidStatus \{([\s\S]*?)\n\}/);
    expect(enumBlock).toBeTruthy();
    const values = enumBlock![1]
      .split('\n')
      .map((l) => l.trim().split(/\s+/)[0])
      .filter((l) => l && !l.startsWith('//'));
    expect(values).toEqual(['ACTIVE', 'OUTBID', 'CANCELLED']);
  });

  it('re-validates everything at publish time, not only at creation', () => {
    // A draft can sit for days: the product may be delisted, stock sold, the
    // platform rules changed, or the module disabled by an incident.
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const publish = src.slice(src.indexOf('export async function publishAuction'), src.indexOf('export async function cancelAuction'));
    expect(publish).toContain('const config = await getAuctionConfig();');
    expect(publish).toContain("throw createError(403, 'AUCTION_DISABLED'");
    expect(publish).toContain('validateAuctionConfig(');
    expect(publish).toContain("throw createError(400, 'AUCTION_PRODUCT_NOT_LISTABLE'");
    expect(publish).toContain("throw createError(400, 'AUCTION_INSUFFICIENT_STOCK'");
    expect(publish).toContain("throw createError(429, 'AUCTION_VENDOR_LIMIT'");
    // The kill switch must be checked before the status write.
    expect(publish.indexOf('AUCTION_DISABLED')).toBeLessThan(publish.indexOf('tx.auction.update'));
  });

  it('treats publishing an already-SCHEDULED lot before its start as an idempotent re-validation', () => {
    // createAuction with a future startsAt yields SCHEDULED immediately, and
    // the vendor console shows Publish for DRAFT and SCHEDULED. Before the
    // start time that is SCHEDULED → SCHEDULED, which the transition map
    // rejects — the button errored with "Invalid transition SCHEDULED →
    // SCHEDULED" on every newly created auction.
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const publish = src.slice(src.indexOf('export async function publishAuction'), src.indexOf('export async function cancelAuction'));
    expect(publish).toContain('const isNoopRepublish = auction.status === next;');
    expect(publish).toContain('if (!isNoopRepublish && !auctionTransitionAllowed(auction.status, next))');
    // The no-op return must come AFTER every precondition (kill switch,
    // product listability, stock, config validation, vendor cap) and BEFORE
    // the status write — a re-publish re-checks everything, writes nothing.
    expect(publish).toContain('if (isNoopRepublish) return auction;');
    expect(publish.indexOf('AUCTION_VENDOR_LIMIT')).toBeLessThan(publish.indexOf('if (isNoopRepublish) return auction;'));
    expect(publish.indexOf('if (isNoopRepublish) return auction;')).toBeLessThan(publish.indexOf('tx.auction.update'));
  });

  it('keeps original_ends_at truthful when a scheduled lot is edited', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const update = src.slice(src.indexOf('export async function updateAuction'), src.indexOf('export async function publishAuction'));
    expect(update).toContain('original_ends_at: merged.endsAt');
    expect(update).not.toContain('original_ends_at: auction.original_ends_at');
    // Editing stays limited to lots nobody has bid on.
    expect(update).toContain("!['DRAFT', 'SCHEDULED'].includes(auction.status)");
  });

  it('fails closed when the stored config cannot be trusted', () => {
    // A string "false" is truthy. Without validation, `if (!config.enabled)`
    // would pass and the platform would look enabled after someone hand-edited
    // the row or wrote a partial value.
    const bad = resolveStoredAuctionConfig({ ...DEFAULT_AUCTION_CONFIG, enabled: 'false' });
    expect(bad.valid).toBe(false);
    expect(bad.config.enabled).toBe(false);

    const garbage = resolveStoredAuctionConfig(['not', 'a', 'config']);
    expect(garbage.valid).toBe(false);
    expect(garbage.config.enabled).toBe(false);

    const broken = resolveStoredAuctionConfig({ ...DEFAULT_AUCTION_CONFIG, min_duration_minutes: 'ten' });
    expect(broken.valid).toBe(false);
    expect(broken.config.enabled).toBe(false);

    // A legitimately disabled module stays disabled...
    expect(resolveStoredAuctionConfig({ enabled: false }).config.enabled).toBe(false);
    // ...an empty/missing row is the shipped default, and a valid row round-trips.
    expect(resolveStoredAuctionConfig(null).config).toEqual(DEFAULT_AUCTION_CONFIG);
    const good = resolveStoredAuctionConfig({ enabled: true, max_duration_minutes: 10080 });
    expect(good.valid).toBe(true);
    expect(good.config.max_duration_minutes).toBe(10080);
    expect(good.config.enabled).toBe(true);
  });

  it('drops unknown keys from a stored config instead of passing them through', () => {
    const r = resolveStoredAuctionConfig({ enabled: true, evil_key: 'DROP TABLE auctions' });
    expect(r.valid).toBe(true);
    expect((r.config as never as Record<string, unknown>).evil_key).toBeUndefined();
  });

  it('treats a double-clicked "Pay" as a replay, not a 500', () => {
    // Two concurrent /pay calls race on orders.idempotency_key and
    // orders.auction_winner_id. The loser must return the committed order.
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const finalize = src.slice(src.indexOf('export async function finalizeWinnerPurchase'), src.indexOf('export async function reconcileAuctionOrderPayment'));
    expect(finalize).toContain("if ((e as { code?: string }).code !== 'P2002') throw e;");
    expect(finalize).toContain('createdOrder: false');
    // Recovery must be scoped to the caller's own winning attempt.
    expect(finalize).toContain('w.bidder_id === winnerUserId');
    expect(finalize).toContain('if (!recovered) throw e;');
  });

  it('never broadcasts an account id into the public auction room', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    // `offeredTo: nextBid.bidder_id` leaked the next bidder's users.id to every
    // socket subscriber; with the masked bid history that identifies a person.
    // The audit EVENT may record it (tenant-scoped DB row, needed for disputes);
    // the public broadcast may not.
    expect(src).toContain("broadcastAuctionBestEffort(auctionId, 'auction:fallback_offered', { auctionId })");
    const fb = src.slice(src.indexOf("'auction:fallback_offered'") - 400, src.indexOf("'auction:fallback_offered'") + 60);
    expect(fb).not.toContain('bidder_id');
    // General rule: no broadcast payload mentions a bidder/offer target id.
    const broadcasts = src.match(/broadcastAuctionBestEffort\([^)]*\)/g) ?? [];
    expect(broadcasts.length).toBeGreaterThan(0);
    for (const b of broadcasts) {
      expect(b).not.toMatch(/bidder_id|offeredTo|targetUserId/);
    }
  });

  it('surfaces the documented repeat-non-payment alert', () => {
    // `flagRepeatNonPayingBidder` existed but was never called, so the
    // documented "2+ expired wins → FraudAlert" control never fired.
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const expiry = src.slice(src.indexOf('export async function expireWinnerPayment'));
    expect(expiry).toContain('flagRepeatNonPayingBidder');
    // Best-effort: the import sits inside a post-commit hook with its own catch.
    expect(expiry).toContain("await import('./auctionFraud.service.js')");
    expect(expiry).toContain('[auction] non-payment flag failed:');
  });

  it('labels fraud alerts by what actually happened', () => {
    const fraud = fs.readFileSync(path.resolve(__dirname, '../src/services/auctionFraud.service.ts'), 'utf8');
    // A high-value bid from a new/unverified account is a pattern, not self-bidding.
    expect(fraud).not.toContain("=== 'HIGH_VALUE_FROM_NEW_OR_UNVERIFIED'");
    expect(fraud).toContain("top.kind === 'VENDOR_NETWORK_BID'");
    expect(fraud).toContain("top.kind === 'SHARED_NETWORK_BIDDERS'");
    // The dead ternary (both branches identical) is gone.
    expect(fraud).not.toContain("? input.bidderId ?? input.vendorId\n    : input.bidderId ?? input.vendorId");
    expect(fraud).toContain('const targetUserId = input.bidderId ?? input.vendorId;');
  });

  it('never tells a disputed winner they lost', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const bids = src.slice(src.indexOf('export async function listMyBids'), src.indexOf('export async function listMyAuctions'));
    expect(bids).toContain("} else if (auction.status === 'DISPUTED') {");
    expect(bids).toContain("attempt.status === 'PAID' ? 'WON' : 'AWAITING_PAYMENT'");
    // The DISPUTED branch must exist BEFORE the function returns the row.
    expect(bids.indexOf("=== 'DISPUTED'")).toBeLessThan(bids.indexOf('return {'));
  });

  it('keeps a DRAFT auction invisible to the marketplace', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');

    // The public list: `?status=ALL` used to drop the filter entirely.
    expect(src).toContain('if (requested === \'DRAFT\' && !filter.includeDraft) return empty;');
    expect(src).toContain("where.status = { not: 'DRAFT' };");
    // ...and an unknown status is a client error, not a Prisma enum crash.
    expect(src).toContain('if (!(requested in AUCTION_TRANSITIONS)) return empty;');

    // The detail view and the product banner answer 404 for a draft the caller
    // does not own, instead of confirming the id exists.
    const draftGate = /if \(auction\.status === 'DRAFT' && auction\.vendor_id !== viewerUserId\)/g;
    expect((src.match(draftGate) ?? []).length).toBe(2);
    expect(src).toContain("if (auction.status === 'DRAFT' && auction.vendor_id !== viewerUserId) return null;");
    // Watching a draft would leak its existence.
    expect(src).toContain("if (auction.status === 'DRAFT') throw createError(404, 'AUCTION_NOT_FOUND'");
  });

  it('lets staff listings see drafts, and only them', () => {
    const ctl = fs.readFileSync(path.resolve(__dirname, '../src/controllers/auction.controller.ts'), 'utf8');
    const admin = ctl.slice(ctl.indexOf('export async function adminListAuctions'));
    expect(admin).toContain('includeDraft: true');
    const pub = ctl.slice(ctl.indexOf('export async function listAuctions'), ctl.indexOf('export async function getAuction('));
    expect(pub).not.toContain('includeDraft');
  });

  it('never exposes the winner\'s account id, only a scoped is_mine flag', () => {
    const winnerRow = { id: 1, bidder_id: 999, final_amount: '52000.00', status: 'PENDING_PAYMENT', payment_deadline: NOW, order_id: 12 };
    const asStranger = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5, status: 'ENDED_AWAITING_PAYMENT' }), product, bids: [], winners: [winnerRow], watchers: [] },
      42,
      NOW
    );
    expect(asStranger.winner.is_mine).toBe(false);
    expect(asStranger.winner.final_amount).toBe(52_000);
    expect(JSON.stringify(asStranger.winner)).not.toContain('999');
    expect(asStranger.winner).not.toHaveProperty('bidder_id');

    const asWinner = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5, status: 'ENDED_AWAITING_PAYMENT' }), product, bids: [], winners: [winnerRow], watchers: [] },
      999,
      NOW
    );
    expect(asWinner.winner.is_mine).toBe(true);

    // Consent state (Scenario E) is the offer holder's business only, and it
    // must reach the pay page so a reload does not re-ask an accepted offer.
    expect(asStranger.winner).not.toHaveProperty('fallback_accepted');
    expect(asWinner.winner.fallback_accepted).toBe(false); // not yet accepted
    const accepted = { ...winnerRow, fallback_offered: true };
    const asAccepted = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5, status: 'ENDED_AWAITING_PAYMENT' }), product, bids: [], winners: [accepted], watchers: [] },
      999,
      NOW
    );
    expect(asAccepted.winner.fallback_accepted).toBe(true);
  });

  it('tells the viewer whether they are already watching', () => {
    const watching = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5 }), product, bids: [], winner: null, watchers: [{ user_id: 42 }] },
      42,
      NOW
    );
    expect(watching.is_watching).toBe(true);

    const notWatching = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5 }), product, bids: [], winner: null, watchers: [{ user_id: 7 }] },
      42,
      NOW
    );
    expect(notWatching.is_watching).toBe(false);

    const anonymous = decorateAuctionView(
      { ...auction({ current_price: 52_000, current_bid_id: 5 }), product, bids: [], winner: null, watchers: [] },
      null,
      NOW
    );
    expect(anonymous.is_watching).toBe(false);
  });

  it('reports time until start for a scheduled listing (not the end time)', () => {
    const v = decorateAuctionView(
      {
        ...auction({ status: 'SCHEDULED', starts_at: new Date('2026-10-20T13:00:00Z'), ends_at: new Date('2026-10-22T13:00:00Z') }),
        product,
        bids: [],
        winner: null,
        watchers: [],
      },
      null,
      NOW
    );
    expect(v.is_open).toBe(false);
    expect(v.starts_in_ms).toBe(60 * 60_000);                 // 12:00 → 13:00
    expect(v.time_remaining_ms).toBe(49 * 60 * 60_000);        // 12:00 → +49 h
  });

  it('never returns a negative countdown', () => {
    const v = view({ status: 'ENDED_AWAITING_PAYMENT', ends_at: new Date('2026-10-20T11:00:00Z') });
    expect(v.time_remaining_ms).toBe(0);
  });

  it('drops the raw bids/watchers arrays from the response shape', () => {
    const v = view();
    expect(v.bids).toBeUndefined();
    expect(v.watchers).toBeUndefined();
    expect(v.watcher_count).toBe(2);
  });
});

describe('display-name masking (spec §3 privacy)', () => {
  it('keeps at most two leading characters', () => {
    expect(maskDisplayName('Chinedu', 'Okafor')).toBe('Ch*** Ok***');
  });

  it('handles missing names without throwing or leaking', () => {
    expect(maskDisplayName(null, null)).toBe('*** ***');
    expect(maskDisplayName('', undefined)).toBe('*** ***');
  });

  it('handles very short names', () => {
    expect(maskDisplayName('A', 'B')).toBe('A*** B***');
  });

  it('masks usernames for socket/public payloads', () => {
    expect(maskUsername('winner2026')).toBe('win***');
    expect(maskUsername('ab')).toBe('a***');
    expect(maskUsername(null)).toBe('bidder');
  });
});

// ------------------------------------------------------------------
// 13. Fraud signals are proportionate
// ------------------------------------------------------------------
describe('fraud signals (spec §13)', () => {
  const base = {
    amount: 10_000,
    config,
    accountAgeHours: 5000,
    emailVerified: true,
    bidsByUserLastHour: 1,
    bidsInFinalMinuteByUser: 0,
    distinctBiddersSameIp: 1,
    isVendorNetwork: false,
  };

  it('raises nothing for a normal bid', () => {
    expect(evaluateBidFraudSignals(base)).toEqual([]);
  });

  it('flags a high-value bid from a brand-new unverified account', () => {
    const signals = evaluateBidFraudSignals({
      ...base,
      amount: config.high_value_bid_amount + 1,
      accountAgeHours: 1,
      emailVerified: false,
    });
    expect(signals.map((s) => s.kind)).toContain('HIGH_VALUE_FROM_NEW_OR_UNVERIFIED');
  });

  it('flags a final-minute bidding burst', () => {
    const signals = evaluateBidFraudSignals({ ...base, bidsInFinalMinuteByUser: 3 });
    expect(signals.map((s) => s.kind)).toContain('LAST_SECOND_BURST');
  });

  it('flags a shared network WITHOUT concluding fraud', () => {
    const signals = evaluateBidFraudSignals({ ...base, distinctBiddersSameIp: 3 });
    const shared = signals.find((s) => s.kind === 'SHARED_NETWORK_BIDDERS');
    expect(shared).toBeDefined();
    // Proportionate: below the auto-escalation band, and evidence-only.
    expect(shared!.severity).toBeLessThan(80);
    expect(shared!.detail).toMatch(/network/i);
  });

  it('gives the strongest signal when the vendor\'s own network bids', () => {
    const signals = evaluateBidFraudSignals({ ...base, isVendorNetwork: true });
    expect(signals.find((s) => s.kind === 'VENDOR_NETWORK_BID')?.severity).toBe(80);
  });

  it('keeps every severity inside 0–100', () => {
    const signals = evaluateBidFraudSignals({
      ...base,
      amount: config.high_value_bid_amount + 1,
      accountAgeHours: 0,
      emailVerified: false,
      bidsByUserLastHour: 999,
      bidsInFinalMinuteByUser: 9,
      distinctBiddersSameIp: 9,
      isVendorNetwork: true,
    });
    for (const s of signals) {
      expect(s.severity).toBeGreaterThanOrEqual(0);
      expect(s.severity).toBeLessThanOrEqual(100);
    }
  });
});

// ------------------------------------------------------------------
// 12. Buy Now and bidding cannot sell the same product twice
//    (storage-level guarantee — asserted against schema + migration)
// ------------------------------------------------------------------
describe('one-sale-per-auction guarantees (spec §16.12)', () => {
  const backendRoot = path.resolve(__dirname, '..');
  const schema = fs.readFileSync(path.join(backendRoot, 'prisma/schema.prisma'), 'utf8');

  it('auction_winners keeps one row per attempt (auction_id is NOT unique)', () => {
    // Scenario E needs the expired attempt to survive: overwriting it would
    // erase who won first and which order belonged to them.
    const model = schema.match(/model AuctionWinner \{([\s\S]*?)\n\}/);
    expect(model).toBeTruthy();
    expect(model![1]).toMatch(/auction_id\s+Int\s+@map\("auction_id"\)/);
    expect(model![1]).not.toMatch(/auction_id\s+Int\s+@unique/);
  });

  it('the generated BASELINE also carries the partial index (baseline-only bootstraps)', () => {
    // `prisma migrate deploy` applies the baseline and then the module
    // migration, so the invariant exists either way. This asserts the stronger
    // property: the derived baseline itself is not missing it, which matters
    // for environments bootstrapped from the baseline alone.
    const baseline = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/000000000000_baseline/migration.sql'),
      'utf8'
    );
    expect(baseline).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "auction_winners_one_live"');
    expect(baseline).toMatch(/WHERE "status" IN \('PENDING_PAYMENT', 'PAID'\)/);
  });

  it('at most ONE live attempt per auction is enforced by a partial unique index', () => {
    const sql = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/20261020000000_auction_system/migration.sql'),
      'utf8'
    );
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "auction_winners_one_live"/);
    expect(sql).toMatch(/WHERE "status" IN \('PENDING_PAYMENT', 'PAID'\)/);
  });

  it('auction_winners.winning_bid_id is UNIQUE', () => {
    const model = schema.match(/model AuctionWinner \{([\s\S]*?)\n\}/);
    expect(model![1]).toMatch(/winning_bid_id\s+Int\?\s+@unique/);
  });

  it('orders.auction_winner_id is UNIQUE (no duplicate order per win)', () => {
    const model = schema.match(/model Order \{([\s\S]*?)\n\}/);
    expect(model![1]).toMatch(/auction_winner_id\s+Int\?\s+@unique/);
  });

  it('auction bids carry a UNIQUE idempotency key', () => {
    const model = schema.match(/model AuctionBid \{([\s\S]*?)\n\}/);
    expect(model![1]).toMatch(/idempotency_key\s+String\?\s+@unique/);
  });

  it('the migration enforces the same uniqueness in SQL', () => {
    const sql = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/20261020000000_auction_system/migration.sql'),
      'utf8'
    );
    // One order per winner ATTEMPT and one order per auction win.
    expect(sql).toMatch(/"auction_winner_id"\s+INTEGER UNIQUE/);
    expect(sql).toMatch(/"order_id"\s+INTEGER UNIQUE/);
    expect(sql).toMatch(/"idempotency_key"\s+TEXT UNIQUE/);
    expect(sql).toMatch(/"winning_bid_id"\s+INTEGER UNIQUE/);
  });
});

// ------------------------------------------------------------------
// 14. Expired winner payment follows the published fallback policy
// ------------------------------------------------------------------
describe('winner payment fallback policy (spec §5 scenario E)', () => {
  it('defaults to offering the item to the next bidder', () => {
    expect(DEFAULT_AUCTION_CONFIG.fallback_to_next_bidder).toBe(true);
  });

  it('caps how many times a fallback may cascade', () => {
    expect(DEFAULT_AUCTION_CONFIG.max_fallback_depth).toBeGreaterThan(0);
    expect(DEFAULT_AUCTION_CONFIG.max_fallback_depth).toBeLessThanOrEqual(10);
  });

  it('carries a configurable payment deadline inside sane bounds', () => {
    expect(DEFAULT_AUCTION_CONFIG.payment_deadline_minutes).toBe(1440);
    expect(DEFAULT_AUCTION_CONFIG.payment_deadline_minutes)
      .toBeGreaterThanOrEqual(DEFAULT_AUCTION_CONFIG.min_payment_deadline_minutes);
    expect(DEFAULT_AUCTION_CONFIG.payment_deadline_minutes)
      .toBeLessThanOrEqual(DEFAULT_AUCTION_CONFIG.max_payment_deadline_minutes);
  });

  it('is documented as opt-out per vendor rule', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../src/services/auction.service.ts'),
      'utf8'
    );
    // A vendor's published rules can turn the fallback off.
    expect(src).toContain('rules.fallback_to_next_bidder !== false');
    // ...and the next bidder must agree; no silent charge.
    expect(src).toContain('You will NOT be charged automatically');
  });

  // ---- Regression guards for the fallback chain ---------------------
  // The first implementation reused a single auction_winners row per auction
  // (auction_id UNIQUE), so the fallback INSERT could never succeed: the chain
  // threw a unique-constraint violation and every Scenario E auction ended
  // UNSOLD. These lock the corrected shape.

  it('gives each attempt its own row instead of overwriting the previous winner', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const schemaSrc = fs.readFileSync(path.resolve(__dirname, '../prisma/schema.prisma'), 'utf8');
    const model = schemaSrc.match(/model AuctionWinner \{([\s\S]*?)\n\}/);
    expect(model![1]).not.toMatch(/auction_id\s+Int\s+@unique/);
    // The fallback path creates a NEW attempt...
    expect(src).toContain('const newWinner = await tx.auctionWinner.create({');
    // ...and reads the live one, never "the" one.
    expect(src).toContain("where: { auction_id: auctionId, status: { in: ['PENDING_PAYMENT', 'PAID'] } }");
  });

  it('voids the abandoned order so a lapsed winner cannot pay it later', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain('Auction winner did not pay before the deadline — order voided');
    expect(src).toContain("where: { id: abandoned.id, status: 'PENDING' }");
    expect(src).toContain('abandoned_order_cancelled');
  });

  it('never re-offers a lot to a bidder whose attempt already lapsed', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain("status: { in: ['EXPIRED', 'CANCELLED'] }");
    expect(src).toContain('notIn: expiredBidders');
  });

  it('never offers the lot below the vendor reserve during a fallback', () => {
    expect(reserveMet({ reserve_price: '50000.00' } as never, 49_999)).toBe(false);
    expect(reserveMet({ reserve_price: '50000.00' } as never, 50_000)).toBe(true);
    expect(reserveMet({ reserve_price: null } as never, 1)).toBe(true);
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain('reserveMet({ reserve_price: auction.reserve_price ?? null }, n2(c.amount))');
  });

  it('walks down the bid ladder instead of stranding the lot on one ineligible bidder', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    // A single findFirst() would abandon the fallback when the top remaining
    // bidder is suspended or unverified; we scan a bounded ladder instead.
    expect(src).toContain('const candidates = await tx.auctionBid.findMany({');
    expect(src).toContain('const nextBid = candidates.find(');
    expect(src).toContain("c.bidder.account_status === 'ACTIVE'");
  });

  it('passes through WINNER_PAYMENT_EXPIRED before re-offering the lot', () => {
    // The auction may already be PAYMENT_PENDING (abandoned gateway checkout).
    // ENDED_AWAITING_PAYMENT is reachable from WINNER_PAYMENT_EXPIRED but NOT
    // from PAYMENT_PENDING, so the sweep must record the lapse first.
    expect(auctionTransitionAllowed('PAYMENT_PENDING', 'ENDED_AWAITING_PAYMENT')).toBe(false);
    expect(auctionTransitionAllowed('PAYMENT_PENDING', 'WINNER_PAYMENT_EXPIRED')).toBe(true);
    expect(auctionTransitionAllowed('ENDED_AWAITING_PAYMENT', 'WINNER_PAYMENT_EXPIRED')).toBe(true);
    expect(auctionTransitionAllowed('WINNER_PAYMENT_EXPIRED', 'ENDED_AWAITING_PAYMENT')).toBe(true);
    expect(auctionTransitionAllowed('WINNER_PAYMENT_EXPIRED', 'UNSOLD')).toBe(true);

    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    const expiry = src.slice(src.indexOf('export async function expireWinnerPayment'));
    expect(expiry).toContain("auctionTransitionAllowed(auction.status, 'WINNER_PAYMENT_EXPIRED')");
    // ...and the fallback/terminal writes come AFTER that transition.
    expect(expiry.indexOf("status: 'WINNER_PAYMENT_EXPIRED'")).toBeLessThan(
      expiry.indexOf("status: 'ENDED_AWAITING_PAYMENT'")
    );
  });

  it('ships a customer-facing consent step for a fallback offer', () => {
    const page = fs.readFileSync(
      path.resolve(__dirname, '../../frontend/src/app/auctions/[id]/page.tsx'),
      'utf8'
    );
    // The notification tells the bidder to accept in My Bids; the page must
    // therefore expose the accept action and must gate the pay form on it.
    expect(page).toContain('/accept-fallback');
    expect(page).toContain('You will NOT be charged automatically');
    expect(page).toContain('fallback_depth');
  });

  it('resolves the current attempt deterministically for display', () => {
    const rows = [
      { id: 1, status: 'EXPIRED' },
      { id: 2, status: 'EXPIRED' },
      { id: 3, status: 'PENDING_PAYMENT' },
    ];
    expect(pickCurrentWinner(rows)!.id).toBe(3);
    expect(pickCurrentWinner([{ id: 1, status: 'EXPIRED' }, { id: 2, status: 'EXPIRED' }])!.id).toBe(2);
    expect(pickCurrentWinner([{ id: 1, status: 'EXPIRED' }, { id: 2, status: 'PAID' }, { id: 3, status: 'PENDING_PAYMENT' }])!.id).toBe(2);
    expect(pickCurrentWinner([])).toBeNull();
    expect(pickCurrentWinner(null)).toBeNull();
  });
});

// ------------------------------------------------------------------
// 15. Webhook retries cannot duplicate orders or charges
// ------------------------------------------------------------------
describe('payment idempotency (spec §16.15)', () => {
  const orderSrc = fs.readFileSync(path.resolve(__dirname, '../src/services/order.service.ts'), 'utf8');
  const auctionSrc = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');

  it('auction orders use a deterministic idempotency key per winner', () => {
    expect(auctionSrc).toContain('auction-winner-order:${winner.id}');
  });

  it('createOrder returns the original order on a replayed key', () => {
    expect(orderSrc).toContain('if (input.idempotencyKey)');
    expect(orderSrc).toContain('idempotency_key: input.idempotencyKey ?? null');
  });

  it('a second order for one auction win is refused inside the transaction', () => {
    expect(orderSrc).toContain('if (winner.order_id != null)');
    expect(orderSrc).toContain('return linked; // idempotent replay: one order per auction win');
  });

  it('reconciliation is a no-op once the winner is already PAID', () => {
    expect(auctionSrc).toContain("if (!winner || winner.status === 'PAID') return false;");
  });

  it('both authoritative payment points call reconciliation', () => {
    const gateway = fs.readFileSync(path.resolve(__dirname, '../src/services/paymentGateway.service.ts'), 'utf8');
    expect(orderSrc).toContain('reconcileAuctionOrderPayment');
    expect(gateway).toContain('reconcileAuctionOrderPayment');
  });
});

// ------------------------------------------------------------------
// 16. Vendors cannot bid on their own listings — also enforced in SQL path
// ------------------------------------------------------------------
describe('self-bid prevention (spec §16.16)', () => {
  it('is rejected in the pure eligibility gate', () => {
    const r = evaluateBidEligibility({
      auction: auction({ current_price: 50_000, vendor_id: 55 }),
      now: NOW,
      bidderId: 55,
      vendorId: 55,
      bidderAccountStatus: 'ACTIVE',
      bidderEmailVerified: true,
      amount: 90_000,
      config,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('AUCTION_SELF_BID_FORBIDDEN');
  });

  it('is also blocked for Buy Now (self-purchase)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(src).toContain('AUCTION_SELF_PURCHASE_FORBIDDEN');
  });
});

// ------------------------------------------------------------------
// 17. Unauthorized users cannot modify auctions or bids
// ------------------------------------------------------------------
describe('authorization surface (spec §16.17)', () => {
  const routes = fs.readFileSync(path.resolve(__dirname, '../src/routes/auction.routes.ts'), 'utf8');
  // Admin controls live in their own router file so the OpenAPI generator can
  // map each mount prefix to exactly one route source (no phantom paths).
  const adminRoutes = fs.readFileSync(path.resolve(__dirname, '../src/routes/auctionAdmin.routes.ts'), 'utf8');

  it('guards every mutating auction route with authenticate', () => {
    const mutating = [
      "router.post('/', authenticate",
      "router.patch('/:id', authenticate",
      "router.post('/:id/publish', authenticate",
      "router.post('/:id/cancel', authenticate",
      "router.post('/:id/bids', authenticate",
      "router.post('/:id/buy-now', authenticate",
    ];
    for (const line of mutating) expect(routes).toContain(line);
  });

  it('restricts vendor management to the VENDOR role', () => {
    expect(routes).toContain("requireRoles('VENDOR', 'SUPER_ADMIN')");
  });

  it('restricts admin controls to admin roles', () => {
    expect(adminRoutes).toContain("requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN')");
    expect(adminRoutes).toContain('router.use(authenticate');
  });

  it('restricts configuration to SUPER_ADMIN only', () => {
    expect(adminRoutes).toContain("requireRoles('SUPER_ADMIN'), auctionController.adminGetConfig");
    expect(adminRoutes).toContain("requireRoles('SUPER_ADMIN'), auctionController.adminUpdateConfig");
  });

  it('keeps the admin router in its own mountable file', () => {
    // Guards the OpenAPI/doc generation contract: one router per file per mount.
    expect(adminRoutes).toContain('export { router as auctionAdminRoutes };');
    expect(routes).toContain('export { router as auctionRoutes };');
    expect(routes).not.toContain('adminRouter');
  });

  it('exposes no route that accepts a raw status field', () => {
    const controller = fs.readFileSync(path.resolve(__dirname, '../src/controllers/auction.controller.ts'), 'utf8');
    expect(controller).not.toMatch(/status:\s*z\.enum\(\[[^\]]*ACTIVE/);
    // The service, not the client, derives every state change.
    expect(controller).not.toContain('body.status');
  });
});

// ------------------------------------------------------------------
// 18. Scheduled jobs recover correctly after failure
// ------------------------------------------------------------------
describe('lifecycle job recovery (spec §16.18)', () => {
  const job = fs.readFileSync(path.resolve(__dirname, '../src/jobs/auctionLifecycle.job.ts'), 'utf8');

  it('uses guarded conditional updates so retries are no-ops', () => {
    expect(job).toContain('if (await activateAuction(');
    expect(job).toContain('if (await markAuctionEnding(');
  });

  it('bounds each phase so a long outage drains over successive ticks', () => {
    expect(job).toContain('discoverAuctionsForLifecycle(now)');
    const svc = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
    expect(svc).toContain('export const AUCTION_LIFECYCLE_BATCH_LIMIT = 200;');
    expect(svc).toContain('discoverAuctionsForLifecycle(now: Date, limit = AUCTION_LIFECYCLE_BATCH_LIMIT)');
    // Oldest-first so a backlog is drained in deadline order, not random order.
    expect(svc).toContain("orderBy: { ends_at: 'asc' }");
  });

  it('processes each auction in its own short transaction (never one giant tx)', () => {
    expect(job).not.toContain('$transaction');
    expect(job).toContain('for (const auction of discovered.toActivate)');
  });

  it('records a failure event and keeps sweeping', () => {
    expect(job).toContain('recordLifecycleFailure');
    expect(job).toContain("eventType: 'lifecycle_failed'");
  });

  it('treats a concurrent close as success, not failure', () => {
    expect(job).toContain("code === 'AUCTION_INVALID_STATE'");
    expect(job).toContain("code === 'AUCTION_WINNER_RESOLVED'");
  });

  it('is registered with the worker runtime', () => {
    const queue = fs.readFileSync(path.resolve(__dirname, '../src/queue/queue.ts'), 'utf8');
    expect(queue).toContain('auction.startAuctionLifecycleWorker()');
  });

  it('has an overlap guard so ticks cannot stack', () => {
    expect(job).toContain('if (running) return;');
  });
});

// ------------------------------------------------------------------
// 19. Vendor cancellation and admin moderation are audited
// ------------------------------------------------------------------
describe('cancellation + moderation audit (spec §16.19)', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');

  it('logs a vendor cancellation event with the reason', () => {
    expect(src).toContain("eventType: 'cancelled'");
    expect(src).toContain('cancel_reason: reason');
  });

  it('blocks arbitrary cancellation after bids under a restrictive policy', () => {
    expect(src).toContain('AUCTION_CANCEL_POLICY_BLOCKED');
    expect(src).toContain('cancellation_policy');
  });

  it('flags suspicious cancellations for admin review', () => {
    expect(src).toContain('notifyAdminsOfSuspiciousCancellation');
    expect(src).toContain('suspicious');
  });

  it('writes an admin audit row for privileged actions', () => {
    expect(src).toContain("recordAdminAudit(adminId, 'AUCTION_CANCELLED'");
    expect(src).toContain("recordAdminAudit(adminId, 'AUCTION_DISPUTE_RESOLVED'");
  });

  it('routes dispute resolution through an explicit admin-only path', () => {
    expect(src).toContain("if (auction.status !== 'DISPUTED')");
    expect(src).toContain("throw createError(409, 'AUCTION_NOT_DISPUTED'");
  });

  it('never lets an admin rewrite bid history — only status via a dispute', () => {
    // There is no code path that updates auction_bids.amount.
    expect(src).not.toMatch(/auctionBid\.update\(\{[\s\S]*?amount:/);
  });

  // ---- Ending a sale must also end the attempt that holds it ----------
  // A live PENDING_PAYMENT attempt outliving its auction is not cosmetic:
  // the unpaid order stays payable through the ordinary order path (money
  // moves for a dead sale), and a later relist cannot create a new live
  // attempt because the partial unique index would reject it.

  it('closes the live winner attempt and voids its order on vendor cancel', () => {
    const vendorCancel = src.slice(src.indexOf('export async function cancelAuction'), src.indexOf('export async function cancelAuction') + 4000);
    expect(vendorCancel).toContain('closeLiveWinnerAttempt(tx, auction');
    expect(vendorCancel).toContain('closedWinnerAttempts');
  });

  it('closes the live winner attempt on admin cancel too', () => {
    const adminCancel = src.slice(src.indexOf('export async function adminCancelAuction'));
    expect(adminCancel.slice(0, 2500)).toContain('closeLiveWinnerAttempt(tx, auction');
  });

  it('voids the unpaid order exactly once, from the shared helper', () => {
    // One implementation, used by expiry and by every sale-ending path.
    expect(src.match(/async function voidAttemptOrder\(/g)).toHaveLength(1);
    expect(src).toContain("note: reason,");
    expect(src).toContain("eventType: 'admin_action'");
    const expiry = src.slice(src.indexOf('export async function expireWinnerPayment'));
    expect(expiry).toContain('await voidAttemptOrder(');
  });

  it('refuses a dispute resolution that the data cannot support', () => {
    expect(src).toContain("throw createError(409, 'AUCTION_NOT_PAID'");
    expect(src).toContain("throw createError(409, 'AUCTION_NO_LIVE_WINNER'");
    // SOLD needs a PAID attempt; ENDED_AWAITING_PAYMENT needs someone who can pay.
    expect(src).toContain("resolution.status === 'SOLD' && !liveAttempts.some((w) => w.status === 'PAID')");
    expect(src).toContain("resolution.status === 'ENDED_AWAITING_PAYMENT' && !liveAttempts.some((w) => w.status === 'PENDING_PAYMENT')");
  });

  it('closes pending attempts when a dispute resolves to UNSOLD or CANCELLED', () => {
    expect(src).toContain("resolution.status === 'UNSOLD' || resolution.status === 'CANCELLED'");
  });

  it('never flips a dead sale back to SOLD when a late payment arrives', () => {
    // The gateway can settle an order after the vendor/admin cancelled the
    // auction. Marking SOLD there would resurrect the sale and hide a refund.
    expect(src).toContain("eventType: 'payment_after_auction_closed'");
    expect(src).toContain('refund required');
    expect(src).toContain("auctionTransitionAllowed(auctionStatusOf(");
    // The guard must run BEFORE the winner is marked PAID.
    const reconcile = src.slice(src.indexOf('export async function reconcileAuctionOrderPayment'));
    expect(reconcile.indexOf('payment_after_auction_closed')).toBeLessThan(
      reconcile.indexOf("data: withTenantId({ status: 'PAID'")
    );
  });
});

// ------------------------------------------------------------------
// 20. Auction orders reconcile with the authoritative payment/ledger records
// ------------------------------------------------------------------
describe('financial integrity (spec §8, §16.20)', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/services/auction.service.ts'), 'utf8');
  const orderSrc = fs.readFileSync(path.resolve(__dirname, '../src/services/order.service.ts'), 'utf8');

  it('creates NO second wallet or ledger system', () => {
    expect(src).not.toContain('auctionWallet');
    expect(src).not.toContain('AuctionWallet');
    expect(src).not.toContain('auctionLedger');
    expect(src).not.toContain('walletLedger.create');
  });

  it('never treats a bid as revenue or credits the vendor at bid time', () => {
    expect(src).not.toMatch(/vendorSettlement|commissionRecord|earnings/i);
  });

  it('holds or authorises no customer funds when a bid is placed', () => {
    expect(src).not.toContain('holdInEscrow');
    expect(src).not.toContain('authorizeCard');
    expect(src).not.toContain('freezeBalance');
  });

  it('routes the winner purchase through the existing order engine', () => {
    expect(src).toContain("const { createOrder } = await import('./order.service.js');");
  });

  it('re-verifies the auction price inside the order transaction', () => {
    expect(orderSrc).toContain('AUCTION_PRICE_MISMATCH');
    expect(orderSrc).toContain('AUCTION_WINNER_MISMATCH');
    expect(orderSrc).toContain('AUCTION_ITEM_MISMATCH');
  });

  it('marks SOLD only from a verified payment event', () => {
    expect(src).toContain("if (!order || order.auction_winner_id == null || order.status !== 'PAID') return false;");
  });

  it('keeps the winning bid separate from shipping and tax on the order', () => {
    // The order engine derives subtotal (winning bid) + shipping + tax.
    expect(orderSrc).toContain('shippingFee');
    expect(orderSrc).toContain('taxAmount');
  });

  // ---- The winner must be able to actually pay ----------------------
  // Regression guard: the first pass created a PENDING order and redirected
  // to a checkout page that did not exist, so a won auction could never be
  // paid and could never reach SOLD.

  it('charges the wallet only on an explicit winner payment, via the order service', () => {
    expect(src).toContain("const { payOrderWithWallet } = await import('./order.service.js');");
    // The debit lives in the payment phase, not in placeBid/buyNow.
    const placeBidBody = src.slice(src.indexOf('export async function placeBid('), src.indexOf('export async function buyNow('));
    expect(placeBidBody).not.toContain('payOrderWithWallet');
  });

  it('initializes gateway payments server-side so the browser cannot set the amount', () => {
    expect(src).toContain('const amount = Number(order.total_amount);');
    expect(src).toContain('await initializePayment({');
    // No client-supplied amount reaches the gateway call.
    expect(src).not.toMatch(/initializePayment\(\{[^}]*amount:\s*input\./s);
  });

  it('never creates a second order for a winner that already has one', () => {
    expect(src).toContain('if (winner.order_id) {');
    expect(src).toContain('if (order.status === \'PAID\') {');
  });

  it('requires a delivery address for a physical lot', () => {
    expect(src).toContain('AUCTION_SHIPPING_ADDRESS_REQUIRED');
    expect(src).toContain("=== 'PHYSICAL'");
  });

  it('runs the standard post-payment hooks the checkout runs', () => {
    expect(src).toContain('grantAccessForOrder');
    expect(src).toContain('accrueForOrder');
  });

  // ---- Platform kill switch -----------------------------------------
  // `auction_config.enabled` must stop NEW activity while leaving the
  // money paths alone: an auction that is already in flight still has to
  // close, its winner still has to be able to pay, and refunds must still
  // work.

  it('refuses new bids and Buy Now when the module is disabled', () => {
    const placeBidBody = src.slice(src.indexOf('export async function placeBid('), src.indexOf('export async function buyNow('));
    const buyNowBody = src.slice(src.indexOf('export async function buyNow('), src.indexOf('export async function watchAuction('));
    expect(placeBidBody).toContain("if (!config.enabled)");
    expect(buyNowBody).toContain('AUCTION_DISABLED');
  });

  it('does NOT gate closing, expiry, payment or reconciliation on the switch', () => {
    for (const fn of ['closeAuction', 'expireWinnerPayment', 'finalizeWinnerPurchase', 'reconcileAuctionOrderPayment']) {
      const start = src.indexOf(`export async function ${fn}(`);
      expect(start).toBeGreaterThan(-1);
      const next = src.indexOf('export async function ', start + 10);
      const body = src.slice(start, next === -1 ? undefined : next);
      expect(body).not.toContain('AUCTION_DISABLED');
    }
  });
});

// ------------------------------------------------------------------
// 21. Timezone / DST changes cannot alter server-side deadlines
// ------------------------------------------------------------------
describe('server-side time authority (spec §16.21)', () => {
  it('stores instants, not local wall-clock strings', () => {
    const a = auction({ ends_at: new Date('2026-03-29T01:30:00+01:00') });
    // Europe/London DST begins 2026-03-29; the UTC instant is unaffected.
    expect(a.ends_at.toISOString()).toBe('2026-03-29T00:30:00.000Z');
  });

  it('a NY DST fall-back does not move the deadline', () => {
    const endsAt = new Date('2026-11-01T01:30:00-04:00'); // before the fall-back
    const a = auction({ ends_at: endsAt });
    expect(a.ends_at.toISOString()).toBe('2026-11-01T05:30:00.000Z');
    expect(isAuctionOpen(a, new Date('2026-11-01T05:29:59.000Z'))).toBe(true);
    expect(isAuctionOpen(a, new Date('2026-11-01T05:30:00.000Z'))).toBe(false);
  });

  it('the client never supplies a countdown: remaining time derives from ends_at', () => {
    const v = decorateAuctionView(
      {
        ...auction({ ends_at: new Date('2026-10-20T13:00:00.000Z') }),
        product: { id: 1, name: 'x' },
        bids: [],
        winner: null,
        watchers: [],
      },
      null,
      NOW
    );
    expect(v.time_remaining_ms).toBe(60 * 60_000);
  });
});

// ------------------------------------------------------------------
// Admin configuration governance
// ------------------------------------------------------------------
describe('platform configuration (spec §12)', () => {
  it('ships auctions enabled with conservative defaults', () => {
    expect(DEFAULT_AUCTION_CONFIG.enabled).toBe(true);
    expect(DEFAULT_AUCTION_CONFIG.min_bid_increment).toBeGreaterThan(0);
    expect(DEFAULT_AUCTION_CONFIG.min_duration_minutes).toBeLessThan(DEFAULT_AUCTION_CONFIG.max_duration_minutes);
  });

  it('enables anti-sniping with the recommended 2-minute defaults', () => {
    expect(DEFAULT_AUCTION_CONFIG.anti_sniping.window_minutes).toBe(2);
    expect(DEFAULT_AUCTION_CONFIG.anti_sniping.extension_minutes).toBe(2);
  });

  it('treats an empty category allow-list as "all categories"', () => {
    expect(isCategoryAuctionEligible(DEFAULT_AUCTION_CONFIG, 42)).toBe(true);
  });

  it('honours an explicit category allow-list', () => {
    const scoped = mergeAuctionConfig(DEFAULT_AUCTION_CONFIG, { enabled_categories: [1, 2] });
    expect(isCategoryAuctionEligible(scoped, 1)).toBe(true);
    expect(isCategoryAuctionEligible(scoped, 3)).toBe(false);
  });

  it('rejects an inverted duration window', () => {
    const r = validateAuctionConfigPatch({ min_duration_minutes: 600, max_duration_minutes: 60 });
    expect(r.ok).toBe(false);
  });

  it('rejects negative numeric configuration', () => {
    const r = validateAuctionConfigPatch({ min_bid_increment: -1 });
    expect(r.ok).toBe(false);
  });

  it('rejects a non-FIRST_ACCEPTED tie-break (published rule is fixed)', () => {
    const r = validateAuctionConfigPatch({ tie_break: 'RANDOM' as never });
    expect(r.ok).toBe(false);
  });

  it('drops unknown keys instead of persisting them into the live config', () => {
    // The admin screen posts the full effective config plus an audit reason.
    // Unknown keys must never reach PlatformSetting.value.
    const r = validateAuctionConfigPatch({
      payment_deadline_minutes: 720,
      reason: 'Ops ticket OPS-4417',
      injected: 'nope',
    } as never);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.payment_deadline_minutes).toBe(720);
    expect('reason' in r.value).toBe(false);
    expect('injected' in r.value).toBe(false);
  });

  it('rejects non-boolean flags rather than coercing them', () => {
    const r = validateAuctionConfigPatch({ enabled: 'false' as never });
    expect(r.ok).toBe(false);
  });

  it('rejects a malformed category allow-list', () => {
    const r = validateAuctionConfigPatch({ enabled_categories: ['1'] as never });
    expect(r.ok).toBe(false);
  });

  it('keeps only the known anti-sniping sub-keys', () => {
    const r = validateAuctionConfigPatch({
      anti_sniping: { window_minutes: 3, bogus: true } as never,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((r.value.anti_sniping as Record<string, unknown>).window_minutes).toBe(3);
    expect('bogus' in (r.value.anti_sniping as Record<string, unknown>)).toBe(false);
  });

  it('merges nested anti-sniping and rate-limit blocks without dropping siblings', () => {
    const merged = mergeAuctionConfig(DEFAULT_AUCTION_CONFIG, {
      anti_sniping: { enabled: false } as never,
    });
    expect(merged.anti_sniping.enabled).toBe(false);
    expect(merged.anti_sniping.window_minutes).toBe(2);
    expect(merged.anti_sniping.extension_minutes).toBe(2);
  });
});

// ------------------------------------------------------------------
// Catalogue cards — list endpoints must not force the client to
// recompute a countdown from its own (possibly wrong) clock
// ------------------------------------------------------------------
describe('catalogue card projection (spec §3, §9)', () => {
  it('carries the server-derived countdown and minimum next bid', () => {
    const card = decorateAuctionCard(
      { id: 3, status: 'ACTIVE', start_price: '10000.00', min_increment: '1000.00', current_price: '52000.00', reserve_price: null, buy_now_price: null, mode: 'AUCTION', ends_at: new Date('2026-10-20T14:00:00Z'), starts_at: new Date('2026-10-19T14:00:00Z') },
      NOW
    );
    expect(card.current_price).toBe(52_000);
    expect(card.minimum_next_bid).toBe(53_000);
    expect(card.time_remaining_ms).toBe(2 * 60 * 60_000);
    expect(card.is_open).toBe(true);
  });

  it('hides the reserve amount but still reports whether it is met', () => {
    const card = decorateAuctionCard(
      { id: 3, status: 'ACTIVE', start_price: '10000.00', min_increment: '1000.00', current_price: '52000.00', reserve_price: '60000.00', mode: 'AUCTION', ends_at: new Date('2026-10-20T14:00:00Z') },
      NOW
    );
    expect(card.reserve_price).toBeUndefined();
    expect(card.reserve_set).toBe(true);
    expect(card.reserve_met).toBe(false);
  });

  it('reports Buy Now availability only while the auction is open', () => {
    const open = decorateAuctionCard(
      { id: 3, status: 'ACTIVE', start_price: '10000.00', min_increment: '1000.00', current_price: null, reserve_price: null, buy_now_price: '80000.00', mode: 'AUCTION_BUY_NOW', starts_at: new Date('2026-10-20T10:00:00Z'), ends_at: new Date('2026-10-20T14:00:00Z') },
      NOW
    );
    expect(open.buy_now_available).toBe(true);

    const closed = decorateAuctionCard(
      { id: 3, status: 'SOLD', start_price: '10000.00', min_increment: '1000.00', current_price: '52000.00', reserve_price: null, buy_now_price: '80000.00', mode: 'AUCTION_BUY_NOW', ends_at: new Date('2026-10-20T11:00:00Z') },
      NOW
    );
    expect(closed.buy_now_available).toBe(false);
    expect(closed.time_remaining_ms).toBe(0);
  });

  it('never includes bidder or winner identity (no join, no PII)', () => {
    const card = decorateAuctionCard(
      { id: 3, status: 'ACTIVE', start_price: '10000.00', min_increment: '1000.00', current_price: '52000.00', reserve_price: null, buy_now_price: null, mode: 'AUCTION', ends_at: new Date('2026-10-20T14:00:00Z') },
      NOW
    );
    expect(card).not.toHaveProperty('bid_history');
    expect(card).not.toHaveProperty('winner');
    expect(JSON.stringify(card)).not.toMatch(/bidder|email|phone/i);
  });
});

// ------------------------------------------------------------------
// Tenant isolation contracts for the new tables
// ------------------------------------------------------------------
describe('auction tenant isolation (RLS)', () => {
  const backendRoot = path.resolve(__dirname, '..');
  const migrationsRoot = path.join(backendRoot, 'prisma/migrations');
  const allSql = fs
    .readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(migrationsRoot, e.name, 'migration.sql'))
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  for (const table of ['auctions', 'auction_bids', 'auction_winners', 'auction_events', 'auction_watchers']) {
    it(`enables FORCE RLS with a tenant_isolation policy on ${table}`, () => {
      expect(allSql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
      expect(allSql).toContain(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY;`);
      expect(allSql).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
    });
  }

  it('rollback SQL reverses every table it created', () => {
    const rollback = fs.readFileSync(path.join(backendRoot, 'scripts/auction-rollback.sql'), 'utf8');
    for (const table of ['auctions', 'auction_bids', 'auction_winners', 'auction_events', 'auction_watchers']) {
      expect(rollback).toContain(`DROP TABLE IF EXISTS "${table}"`);
    }
    expect(rollback).toContain('DROP COLUMN IF EXISTS "sale_mode"');
  });
});

// ------------------------------------------------------------------
// Money type safety
// ------------------------------------------------------------------
describe('decimal-safe monetary storage (spec §14)', () => {
  const schema = fs.readFileSync(path.resolve(__dirname, '../prisma/schema.prisma'), 'utf8');

  it('stores every auction money field as NUMERIC(12,2)', () => {
    for (const field of ['start_price', 'min_increment', 'reserve_price', 'buy_now_price', 'current_price', 'final_price']) {
      const line = schema.split('\n').find((l) => l.trim().startsWith(field) && l.includes('@db.Decimal(12, 2)'));
      expect(line, `${field} must be Decimal(12,2)`).toBeDefined();
    }
  });

  it('stores bid amounts and winner amounts as NUMERIC(12,2)', () => {
    const bidModel = schema.match(/model AuctionBid \{([\s\S]*?)\n\}/)![1];
    expect(bidModel).toMatch(/amount\s+Decimal\s+@db\.Decimal\(12, 2\)/);
    const winnerModel = schema.match(/model AuctionWinner \{([\s\S]*?)\n\}/)![1];
    expect(winnerModel).toMatch(/final_amount\s+Decimal\s+@db\.Decimal\(12, 2\)/);
  });

  it('never stores money as a float', () => {
    for (const model of ['Auction', 'AuctionBid', 'AuctionWinner']) {
      const body = schema.match(new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`))![1];
      expect(body).not.toMatch(/\bFloat\b/);
    }
  });
});
