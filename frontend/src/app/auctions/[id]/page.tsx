'use client';

import ProductImageGallery from '@/components/products/ProductImageGallery';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { getSocket } from '@/lib/socket';
import { formatNaira } from '@/lib/constants';
import { useCurrency } from '@/lib/money/client';
import {
  AUCTION_POLL_MS,
  AUCTION_STATUS_LABEL,
  AUCTION_STATUS_TONE,
  formatCountdown,
  formatLocalDateTime,
  firstImage,
  isBidAmountPlausible,
  type AuctionView,
} from '@/lib/auction';

/**
 * Auction listing page (spec §3).
 *
 * Live-ness: the page joins the auction's socket room for instant updates
 * AND polls on an interval as a fallback, so a dropped socket degrades to a
 * slightly slower page rather than a stale one. Neither channel is
 * authoritative — every displayed number came from the API, and every bid
 * is re-validated server-side before it can be accepted.
 */
export default function AuctionDetailPage() {
  // The bid field is labelled with the visitor's own currency. The amount is
  // still submitted and settled in the auction's listing currency.
  const displayCurrency = useCurrency();
  const params = useParams();
  const auctionId = Number(params.id);
  const { user } = useSelector((state: RootState) => state.auth);

  const [auction, setAuction] = useState<AuctionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bidAmount, setBidAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState('WALLET');
  const [payLoading, setPayLoading] = useState(false);
  // A fallback offer (Scenario E) must be explicitly accepted before the
  // payment form opens. The acceptance is recorded server-side; it is a
  // consent record, never a charge.
  const [offerAccepted, setOfferAccepted] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [ship, setShip] = useState({
    fullName: '',
    line1: '',
    city: '',
    state: '',
    country: 'Nigeria',
    postalCode: '',
    phone: '',
  });
  const endsAtRef = useRef<number>(0);
  const syncedAtRef = useRef<number>(0);

  const applyAuction = useCallback((next: AuctionView) => {
    setAuction(next);
    endsAtRef.current = new Date(next.ends_at).getTime();
    syncedAtRef.current = Date.now();
    setRemainingMs(next.time_remaining_ms);
    // Consent is recorded server-side. After a reload the panel stays closed
    // because the server — not this tab's state — remembers the acceptance.
    if (next.winner?.is_mine && next.winner.fallback_accepted === true) {
      setOfferAccepted(true);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/auctions/${auctionId}`);
      applyAuction(res.data.data as AuctionView);
      setError(null);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'This auction could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [auctionId, applyAuction]);

  useEffect(() => {
    if (!Number.isFinite(auctionId) || auctionId <= 0) {
      setError('Invalid auction.');
      setLoading(false);
      return;
    }
    void load();
    const poll = setInterval(() => void load(), AUCTION_POLL_MS);
    return () => clearInterval(poll);
  }, [auctionId, load]);

  // Real-time: join the auction room and refresh on any committed change.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const join = () => socket.emit('auction:join', auctionId);
    join();
    socket.on('connect', join);
    const refresh = () => void load();
    const events = ['auction:bid', 'auction:ending', 'auction:winner', 'auction:buy_now', 'auction:cancelled', 'auction:payment_confirmed'];
    events.forEach((event) => socket.on(event, refresh));
    return () => {
      events.forEach((event) => socket.off(event, refresh));
      socket.off('connect', join);
      socket.emit('auction:leave', auctionId);
    };
  }, [auctionId, load]);

  // Countdown ticks locally between server syncs; it never invents a deadline.
  useEffect(() => {
    if (!auction) return;
    const tick = setInterval(() => {
      const drift = Date.now() - syncedAtRef.current;
      setRemainingMs(Math.max(0, endsAtRef.current - (syncedAtRef.current + drift)));
    }, 1000);
    return () => clearInterval(tick);
  }, [auction]);

  const minimumNext = auction?.minimum_next_bid ?? 0;
  const isVendor = Boolean(user && auction && user.id === auction.vendor_id);
  const canBid = Boolean(auction?.is_open) && Boolean(user) && !isVendor;
  const image = firstImage(auction?.product?.images);
  // The server scopes this for the caller; the client never receives a
  // bidder account id, so it cannot work it out for anyone else either.
  const isWinner = Boolean(user && auction?.winner?.is_mine);
  const reserveLabel = useMemo(() => {
    if (!auction?.reserve_set) return 'No reserve price';
    if (auction.reserve_met === null) return 'Reserve price applies';
    return auction.reserve_met ? 'Reserve price met' : 'Reserve price not yet met';
  }, [auction?.reserve_set, auction?.reserve_met]);

  async function placeBid(event: React.FormEvent) {
    event.preventDefault();
    if (!auction) return;
    const amount = Number(bidAmount);
    if (!isBidAmountPlausible(amount, minimumNext)) {
      toast.error(`Enter at least ${formatNaira(minimumNext)} with at most 2 decimal places.`);
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `bid-${auctionId}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await api.post(
        `/auctions/${auctionId}/bids`,
        { amount },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      toast.success('Your bid is now the highest.');
      setBidAmount('');
      await load();
    } catch (e: any) {
      const err = e?.response?.data?.error;
      if (err?.code === 'AUCTION_BID_TOO_LOW') {
        toast.error(err.message);
        await load(); // the price moved under us — resync immediately
      } else if (err?.code === 'AUCTION_CLOSED' || err?.code === 'AUCTION_BID_RATE_LIMITED') {
        toast.error(err.message);
      } else {
        toast.error(err?.message || 'The bid could not be placed.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function buyNow() {
    if (!auction) return;
    if (!window.confirm(`Buy now for ${formatNaira(auction.buy_now_price ?? 0)}? You will need to complete payment before the deadline.`)) return;
    setSubmitting(true);
    try {
      await api.post(`/auctions/${auctionId}/buy-now`, {});
      toast.success('Purchase reserved — complete payment to secure it.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Buy Now is unavailable.');
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleWatch() {
    try {
      if (auction?.is_watching) {
        await api.delete(`/auctions/${auctionId}/watch`);
        toast.success('You stopped watching this auction.');
      } else {
        await api.post(`/auctions/${auctionId}/watch`, {});
        toast.success('You are watching this auction.');
      }
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not update your watchlist.');
    }
  }

  async function acceptFallbackOffer() {
    setAccepting(true);
    try {
      await api.post(`/auctions/${auctionId}/accept-fallback`, {});
      setOfferAccepted(true);
      toast.success('Offer accepted — review the total and pay when you are ready.');
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not accept this offer.');
    } finally {
      setAccepting(false);
    }
  }

  async function finalizePurchase(event: React.FormEvent) {
    event.preventDefault();
    if (!ship.line1.trim() || !ship.city.trim() || !ship.state.trim() || !ship.country.trim()) {
      toast.error('Enter the delivery address for this item.');
      return;
    }
    setPayLoading(true);
    try {
      // The server creates the order from the committed winning bid and
      // charges (wallet) or initialises the gateway (card) with the
      // server-computed total. The browser sends no amount.
      const res = await api.post(`/auctions/${auctionId}/pay`, {
        paymentMethod: payMethod,
        shippingAddress: {
          fullName: ship.fullName.trim() || undefined,
          line1: ship.line1.trim(),
          street: ship.line1.trim(),
          city: ship.city.trim(),
          state: ship.state.trim(),
          country: ship.country.trim(),
          postalCode: ship.postalCode.trim() || undefined,
          phone: ship.phone.trim() || undefined,
        },
      });
      const data = res.data?.data ?? {};
      const order = data.order;
      if (data.paid) {
        toast.success('Paid — your auction order is confirmed.');
        setPayOpen(false);
        window.location.href = '/orders';
        return;
      }
      const authorizationUrl = data.payment?.authorizationUrl;
      if (authorizationUrl) {
        // Complete the payment on the gateway page; the webhook settles the
        // order and moves the auction to SOLD.
        window.location.href = authorizationUrl;
        return;
      }
      toast.success('Order created — complete the payment from your orders page.');
      setPayOpen(false);
      window.location.href = '/orders';
    } catch (e: any) {
      const err = e?.response?.data?.error;
      toast.error(err?.message || 'Could not complete the payment.');
      if (err?.code === 'AUCTION_PAYMENT_DEADLINE_PASSED') await load();
    } finally {
      setPayLoading(false);
    }
  }

  if (loading) {
    return <main className="mx-auto max-w-6xl px-4 py-16 text-center text-neutral-500">Loading auction…</main>;
  }
  if (error || !auction) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-neutral-900">Auction unavailable</h1>
        <p className="mt-3 text-neutral-600">{error ?? 'This auction does not exist.'}</p>
        <Link href="/auctions" className="mt-6 inline-block rounded-md bg-neutral-900 px-5 py-2.5 text-white">Browse auctions</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <nav className="mb-4 text-sm text-neutral-500">
        <Link href="/" className="hover:underline">Home</Link> <span aria-hidden>/</span>{' '}
        <Link href="/auctions" className="hover:underline">Auctions</Link> <span aria-hidden>/</span>{' '}
        <span className="text-neutral-700">{auction.product.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        {/* ---------- Gallery ---------- */}
        <section>
          {/* Bidders inspect what they are bidding on exactly as they would in
              the marketplace: every photo, hover to zoom, click for the
              full-size viewer. */}
          {image ? (
            <ProductImageGallery
              images={auction.product.images}
              alt={auction.product.name}
              priority
              sizes="(max-width:1024px) 100vw, 55vw"
            />
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50">
              <div className="flex h-full items-center justify-center text-neutral-400">No image provided</div>
            </div>
          )}
          {auction.product.description ? (
            <div className="mt-6">
              <h2 className="text-lg font-semibold text-neutral-900">About this item</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-neutral-700">{auction.product.description}</p>
            </div>
          ) : null}
        </section>

        {/* ---------- Bid panel ---------- */}
        <section>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${AUCTION_STATUS_TONE[auction.status]}`}>
              {AUCTION_STATUS_LABEL[auction.status]}
            </span>
            {auction.anti_sniping_enabled ? (
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-600">Anti-sniping on</span>
            ) : null}
            {auction.watcher_count > 0 ? (
              <span className="text-xs text-neutral-500">{auction.watcher_count} watching</span>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight text-neutral-900 sm:text-3xl">{auction.product.name}</h1>

          <div className="mt-4 rounded-xl border border-neutral-200 bg-white p-5">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-neutral-500">
                  {auction.current_price == null ? 'Starting price' : 'Current highest bid'}
                </p>
                <p className="mt-1 text-3xl font-bold text-neutral-900">
                  {formatNaira(auction.current_price ?? auction.start_price)}
                </p>
                <p className="mt-1 text-sm text-neutral-600">
                  {auction.bid_count} {auction.bid_count === 1 ? 'bid' : 'bids'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-neutral-500">
                  {auction.is_open ? 'Time left' : 'Auction closed'}
                </p>
                <p
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${remainingMs <= 120_000 && auction.is_open ? 'text-red-600' : 'text-neutral-900'}`}
                  aria-live="polite"
                >
                  {auction.is_open ? formatCountdown(remainingMs) : '—'}
                </p>
                <p className="mt-1 text-xs text-neutral-500">Ends {formatLocalDateTime(auction.ends_at)}</p>
              </div>
            </div>

            {auction.extension_count > 0 ? (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Extended {auction.extension_count}× by last-minute bids. Original close was {formatLocalDateTime(auction.original_ends_at)}.
              </p>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-neutral-100 pt-4 text-sm">
              <dt className="text-neutral-500">Starting bid</dt>
              <dd className="text-right font-medium text-neutral-800">{formatNaira(auction.start_price)}</dd>
              <dt className="text-neutral-500">Minimum increment</dt>
              <dd className="text-right font-medium text-neutral-800">{formatNaira(auction.min_increment)}</dd>
              <dt className="text-neutral-500">Reserve</dt>
              <dd className="text-right font-medium text-neutral-800">{reserveLabel}</dd>
              <dt className="text-neutral-500">Quantity</dt>
              <dd className="text-right font-medium text-neutral-800">{auction.quantity}</dd>
              <dt className="text-neutral-500">Payment deadline</dt>
              <dd className="text-right font-medium text-neutral-800">
                {Math.round(auction.payment_deadline_minutes / 60)}h after close
              </dd>
            </dl>
          </div>

          {/* ---------- Bid form ---------- */}
          {auction.is_open ? (
            <div className="mt-4 rounded-xl border border-neutral-200 bg-white p-5">
              <p className="text-sm text-neutral-600">
                Minimum next bid: <strong className="text-neutral-900">{formatNaira(minimumNext)}</strong>
              </p>

              {!user ? (
                <Link href="/login" className="mt-3 block rounded-md bg-[#F7CA00] px-5 py-3 text-center font-semibold text-neutral-900 hover:brightness-95">
                  Sign in to bid
                </Link>
              ) : isVendor ? (
                <p className="mt-3 rounded-md bg-neutral-50 px-3 py-2 text-sm text-neutral-600">
                  This is your listing. Vendors cannot bid on their own auctions.
                </p>
              ) : (
                <form onSubmit={placeBid} className="mt-3 space-y-3">
                  <label className="block text-xs font-medium text-neutral-600" htmlFor="bid-amount">
                    Your bid ({displayCurrency})
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="bid-amount"
                      type="number"
                      inputMode="decimal"
                      min={minimumNext}
                      step="0.01"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      placeholder={String(minimumNext)}
                      className="w-full rounded-md border border-neutral-300 px-3 py-2.5 text-lg font-semibold focus:border-neutral-900 focus:outline-none"
                      required
                    />
                    <button
                      type="submit"
                      disabled={submitting || !canBid}
                      className="shrink-0 rounded-md bg-[#F7CA00] px-6 py-2.5 font-semibold text-neutral-900 hover:brightness-95 disabled:opacity-50"
                    >
                      {submitting ? 'Placing…' : 'Place bid'}
                    </button>
                  </div>
                  <p className="text-xs text-neutral-500">
                    A bid is a binding offer. Winning creates a real order you must pay for within the deadline.
                  </p>
                  {auction.my_bid_status === 'HIGHEST' ? (
                    <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">You are the highest bidder.</p>
                  ) : auction.my_bid_status === 'OUTBID' ? (
                    <p className="rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">You have been outbid.</p>
                  ) : null}
                </form>
              )}

              {auction.mode === 'AUCTION_BUY_NOW' && auction.buy_now_available && auction.buy_now_price != null && user && !isVendor ? (
                <div className="mt-4 border-t border-neutral-100 pt-4">
                  <button
                    type="button"
                    onClick={buyNow}
                    disabled={submitting}
                    className="w-full rounded-md bg-neutral-900 px-5 py-3 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    Buy now for {formatNaira(auction.buy_now_price)}
                  </button>
                  <p className="mt-2 text-center text-xs text-neutral-500">
                    Ends the auction immediately. Available until a bid meets the Buy Now price.
                  </p>
                </div>
              ) : null}

              {user && !isVendor ? (
                <button type="button" onClick={toggleWatch} className="mt-3 w-full rounded-md border border-neutral-300 px-5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
                  {auction.is_watching ? 'Stop watching' : 'Watch this auction'}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* ---------- Winner payment ---------- */}
          {isWinner && (auction.status === 'ENDED_AWAITING_PAYMENT' || auction.status === 'PAYMENT_PENDING') && auction.winner ? (
            <div className="mt-4 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-5">
              <h2 className="text-lg font-semibold text-emerald-900">You won this auction 🎉</h2>
              <p className="mt-1 text-sm text-emerald-900">
                Winning bid {formatNaira(Number(auction.winner.final_amount))} · Pay by{' '}
                <strong>{formatLocalDateTime(auction.winner.payment_deadline)}</strong>
              </p>
              {auction.winner.status === 'PENDING_PAYMENT' ? (
                (auction.fallback_depth ?? 0) > 0 && !offerAccepted ? (
                  <div className="mt-4 rounded-lg border border-emerald-300 bg-white p-4">
                    <h3 className="font-semibold text-emerald-900">This lot was offered to you</h3>
                    <p className="mt-1 text-sm text-emerald-900">
                      The previous winning bidder did not pay, so the seller&apos;s published policy offers the lot to
                      the next bidder at <strong>your own bid</strong> of{' '}
                      {formatNaira(Number(auction.winner.final_amount))}. Accepting does not charge you — you still
                      review delivery and choose a payment method on the next step.
                    </p>
                    <button
                      type="button"
                      onClick={acceptFallbackOffer}
                      disabled={accepting}
                      className="mt-3 w-full rounded-md bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {accepting ? 'Accepting…' : 'Accept this offer'}
                    </button>
                    <p className="mt-2 text-xs text-emerald-800">
                      You will NOT be charged automatically. Pay before{' '}
                      {formatLocalDateTime(auction.winner.payment_deadline)} to keep the item.
                    </p>
                  </div>
                ) : payOpen ? (
                  <form onSubmit={finalizePurchase} className="mt-4 space-y-3">
                    <fieldset className="space-y-2">
                      <legend className="text-xs font-semibold uppercase tracking-wide text-emerald-900">Delivery address</legend>
                      <input
                        aria-label="Full name"
                        placeholder="Full name"
                        value={ship.fullName}
                        onChange={(e) => setShip({ ...ship, fullName: e.target.value })}
                        className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                      />
                      <input
                        aria-label="Street address"
                        placeholder="Street address"
                        value={ship.line1}
                        onChange={(e) => setShip({ ...ship, line1: e.target.value })}
                        required
                        className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          aria-label="City"
                          placeholder="City"
                          value={ship.city}
                          onChange={(e) => setShip({ ...ship, city: e.target.value })}
                          required
                          className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          aria-label="State"
                          placeholder="State"
                          value={ship.state}
                          onChange={(e) => setShip({ ...ship, state: e.target.value })}
                          required
                          className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          aria-label="Country"
                          placeholder="Country"
                          value={ship.country}
                          onChange={(e) => setShip({ ...ship, country: e.target.value })}
                          required
                          className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          aria-label="Postal code"
                          placeholder="Postal code (optional)"
                          value={ship.postalCode}
                          onChange={(e) => setShip({ ...ship, postalCode: e.target.value })}
                          className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <input
                        aria-label="Phone number"
                        placeholder="Phone for delivery (optional)"
                        value={ship.phone}
                        onChange={(e) => setShip({ ...ship, phone: e.target.value })}
                        className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm"
                      />
                    </fieldset>

                    <label className="block text-xs font-medium text-emerald-900" htmlFor="pay-method">Payment method</label>
                    <select
                      id="pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2"
                    >
                      <option value="WALLET">Wallet balance</option>
                      <option value="PAYSTACK">Card / Paystack</option>
                      <option value="FLUTTERWAVE">Flutterwave</option>
                      <option value="STRIPE">Stripe</option>
                    </select>
                    <button type="submit" disabled={payLoading} className="w-full rounded-md bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                      {payLoading
                        ? 'Processing…'
                        : payMethod === 'WALLET'
                          ? `Pay ${formatNaira(Number(auction.winner.final_amount))} from wallet`
                          : 'Continue to secure payment'}
                    </button>
                    <p className="text-xs text-emerald-800">
                      Shipping and taxes are calculated on the order. Your wallet is only debited when you press pay
                      &mdash; never for placing a bid.
                    </p>
                  </form>
                ) : (
                  <button type="button" onClick={() => setPayOpen(true)} className="mt-4 w-full rounded-md bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800">
                    Pay {formatNaira(Number(auction.winner.final_amount))}
                  </button>
                )
              ) : null}
            </div>
          ) : null}

          {/* ---------- Trust + delivery ---------- */}
          <div className="mt-4 rounded-xl border border-neutral-200 bg-white p-5 text-sm">
            <h2 className="font-semibold text-neutral-900">Seller</h2>
            <p className="mt-1 text-neutral-700">
              {auction.product.vendor?.vendor_profile?.business_name || 'WMPC vendor'}
              {auction.product.vendor?.vendor_profile?.is_verified ? (
                <span className="ml-2 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Verified</span>
              ) : null}
            </p>
            {auction.rules?.cancellation_policy ? (
              <p className="mt-3 text-neutral-600">
                <strong className="text-neutral-800">Cancellation policy:</strong> {String(auction.rules.cancellation_policy)}
              </p>
            ) : null}
            {auction.rules?.description ? (
              <p className="mt-3 whitespace-pre-line text-neutral-600">{String(auction.rules.description)}</p>
            ) : null}
            <p className="mt-3 text-neutral-600">
              Shipping and delivery terms are shown at checkout, before payment. Taxes and fees are itemised on the order.
            </p>
          </div>
        </section>
      </div>

      {/* ---------- Bid history ---------- */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold text-neutral-900">Bid history</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Bidder names are partially hidden to protect privacy. Amounts and times are exact.
        </p>
        <div className="mt-3 overflow-hidden rounded-lg border border-neutral-200">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Bidder</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Time (your local time)</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {auction.bid_history.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-neutral-500">No bids yet — be the first.</td></tr>
              ) : (
                auction.bid_history.map((bid) => (
                  <tr key={bid.id} className={bid.status === 'OUTBID' ? 'text-neutral-500' : 'text-neutral-900'}>
                    <td className="px-4 py-2.5">{bid.display_name}</td>
                    <td className="px-4 py-2.5 font-medium">{formatNaira(bid.amount)}</td>
                    <td className="px-4 py-2.5">{formatLocalDateTime(bid.accepted_at)}</td>
                    <td className="px-4 py-2.5">
                      {bid.status === 'CANCELLED' ? (
                        'Void'
                      ) : bid.is_winning_bid ? (
                        <span className="font-medium text-emerald-700">Won</span>
                      ) : bid.status === 'ACTIVE' && auction.is_open ? (
                        'Highest'
                      ) : (
                        'Outbid'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
