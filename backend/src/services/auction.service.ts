import {
  withTenantContext,
  withTenantId,
  getServiceContext,
  onPostCommit,
} from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import {
  getAuctionConfig,
  isCategoryAuctionEligible,
  type AuctionConfig,
} from './auctionConfig.service.js';
import { redactError } from '../utils/redact.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 37 — Product Bidding & Highest-Bidder-Win Auctions
//
// Design doctrines (binding on every function below):
//  • The DATABASE is the only source of truth. Bids become the
//    highest bid only when COMMITTED; everything the socket
//    broadcasts is a cached reflection, never an authority.
//  • Concurrency is decided by row locks + server timestamps:
//    every mutating bid path locks the auction row FOR UPDATE
//    inside a tenant transaction, so simultaneous bids are
//    serialised and the loser gets an explicit OUTBID_RACE
//    outcome, never a silently overwritten bid.
//  • Money is Decimal-safe end-to-end (NUMERIC(12,2)); amounts
//    are rounded to kobo (2dp) exactly once, at the boundary.
//  • Bids are immutable once committed. OUTBID flips the status
//    of a superseded bid row; it never rewrites amount or bidder.
//  • No bid is ever revenue, and no customer funds are held,
//    frozen or authorised at bid time. Money moves ONLY through
//    the existing order → payment → escrow pipeline.
// ============================================================

// ------------------------------------------------------------------
// Status machine — explicit, server-enforced transitions. Frontend
// requests can never set status directly (routes only expose
// actions; the service decides the resulting state).
// ------------------------------------------------------------------

export const AUCTION_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SCHEDULED', 'CANCELLED'],
  SCHEDULED: ['ACTIVE', 'DRAFT', 'CANCELLED'],
  ACTIVE: ['ENDING', 'CANCELLED', 'DISPUTED'],
  ENDING: ['ENDED_AWAITING_PAYMENT', 'ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET', 'CANCELLED', 'DISPUTED'],
  ENDED_AWAITING_PAYMENT: ['PAYMENT_PENDING', 'SOLD', 'WINNER_PAYMENT_EXPIRED', 'DISPUTED', 'CANCELLED'],
  PAYMENT_PENDING: ['SOLD', 'WINNER_PAYMENT_EXPIRED', 'DISPUTED'],
  SOLD: ['DISPUTED'],
  ENDED_NO_BIDS: ['SCHEDULED'],
  ENDED_RESERVE_NOT_MET: ['SCHEDULED'],
  WINNER_PAYMENT_EXPIRED: ['ENDED_AWAITING_PAYMENT', 'UNSOLD', 'DISPUTED'],
  UNSOLD: ['SCHEDULED'],
  CANCELLED: [],
  DISPUTED: ['ENDED_AWAITING_PAYMENT', 'SOLD', 'UNSOLD', 'CANCELLED', 'WINNER_PAYMENT_EXPIRED'],
};

export function auctionTransitionAllowed(from: string, to: string): boolean {
  return (AUCTION_TRANSITIONS[from] ?? []).includes(to);
}

export const AUCTION_TERMINAL_STATUSES = [
  'SOLD',
  'ENDED_NO_BIDS',
  'ENDED_RESERVE_NOT_MET',
  'UNSOLD',
  'CANCELLED',
] as const;

export const AUCTION_OPEN_STATUSES = ['ACTIVE', 'ENDING'] as const;

/** Ending window used by the lifecycle job to flip ACTIVE → ENDING. */
export const AUCTION_ENDING_WINDOW_MINUTES = 10;

// ------------------------------------------------------------------
// Pure decision helpers (unit-tested — no I/O)
// ------------------------------------------------------------------

export interface AuctionLike {
  id: number;
  vendor_id: number;
  mode: string;
  status: string;
  quantity: number;
  start_price: Prisma.Decimal | number;
  min_increment: Prisma.Decimal | number;
  reserve_price: Prisma.Decimal | number | null;
  buy_now_price: Prisma.Decimal | number | null;
  buy_now_available: boolean;
  starts_at: Date;
  ends_at: Date;
  anti_sniping_enabled: boolean;
  anti_sniping_window_minutes: number;
  anti_sniping_extension_minutes: number;
  max_extensions: number | null;
  extension_count: number;
  current_price: Prisma.Decimal | number | null;
  current_bid_id: number | null;
  bid_count: number;
  payment_deadline_minutes: number;
}

export interface BidLike {
  id: number;
  bidder_id: number;
  amount: Prisma.Decimal | number;
  status: string;
  accepted_at: Date;
}

const n2 = (v: Prisma.Decimal | number | string | null | undefined): number =>
  v == null ? 0 : Math.round(Number(v) * 100) / 100;

/**
 * Prisma separates "column is NULL" (Prisma.JsonNull) from "the JSON value
 * is the literal null". Vendor-authored rules are an optional document, so
 * an absent value clears the column.
 */
const jsonOrNull = (v: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull =>
  v == null ? Prisma.JsonNull : (v as Prisma.InputJsonValue);

/**
 * Minimum acceptable next bid. Pure.
 * No bids yet → start_price; otherwise current_price + min_increment.
 */
export function minimumNextBid(auction: Pick<AuctionLike, 'start_price' | 'min_increment' | 'current_price'>): number {
  // No bids yet → the starting price opens the auction. Once there IS a
  // highest bid, the next bid must clear it by at least the increment
  // (spec §4: ₦50,000 highest + ₦2,000 increment → ₦52,000 minimum).
  if (auction.current_price == null) return n2(auction.start_price);
  return Math.round((n2(auction.current_price) + n2(auction.min_increment)) * 100) / 100;
}

/** Is the auction accepting bids right now? Pure. */
export function isAuctionOpen(auction: AuctionLike, now: Date): boolean {
  if (!(AUCTION_OPEN_STATUSES as readonly string[]).includes(auction.status)) return false;
  return now >= auction.starts_at && now < auction.ends_at;
}

/** Is `now` inside the configurable anti-sniping window before close? Pure. */
export function isInSnipingWindow(auction: AuctionLike, now: Date): boolean {
  if (!auction.anti_sniping_enabled) return false;
  const msLeft = auction.ends_at.getTime() - now.getTime();
  return msLeft > 0 && msLeft <= auction.anti_sniping_window_minutes * 60_000;
}

/**
 * Anti-sniping decision. Pure.
 * Returns the NEW end time when a qualifying bid arrives inside the
 * window and extensions remain, else null (no extension).
 * The extension is applied in the SAME transaction as the bid, so a
 * bid can never be accepted against an already-closed auction and a
 * viewer never sees an end time the database did not commit.
 *
 * The new end time is computed from the CURRENT END TIME, not from `now`.
 * Extending from `now` gives the bidder only the remainder of the window:
 * a bid landing the instant the window opens (2 min − 1 ms left) would push
 * the end out by 1 ms, and a bid 90 s before close would add 30 s. That
 * defeats the mechanism precisely when it is needed. `ends_at + extension`
 * always grants a full extension period, regardless of where in the window
 * the bid lands.
 */
export function computeSnipingExtension(
  auction: AuctionLike,
  now: Date,
  overrideMaxExtensions?: number | null
): Date | null {
  if (!isInSnipingWindow(auction, now)) return null;
  const maxExt = overrideMaxExtensions !== undefined ? overrideMaxExtensions : auction.max_extensions;
  if (maxExt !== null && auction.extension_count >= maxExt) return null;
  // Inside the window `now < ends_at`, so the max() only guards against a
  // clock that moved backwards — it never shortens an auction.
  const base = Math.max(auction.ends_at.getTime(), now.getTime());
  return new Date(base + auction.anti_sniping_extension_minutes * 60_000);
}

/**
 * Winner selection. Pure.
 * Highest amount wins; equal amounts are broken by the FIRST
 * bid the server accepted (accepted_at ASC) — the published
 * default tie-break rule. Cancelled bids never win.
 */
export function resolveWinningBid(bids: BidLike[]): BidLike | null {
  const eligible = bids.filter((b) => b.status !== 'CANCELLED');
  if (eligible.length === 0) return null;
  return eligible.reduce((best, cur) => {
    if (n2(cur.amount) > n2(best.amount)) return cur;
    if (n2(cur.amount) === n2(best.amount) && cur.accepted_at.getTime() < best.accepted_at.getTime()) {
      return cur;
    }
    return best;
  });
}

/** Reserve evaluation. Pure — never exposes the reserve amount. */
export function reserveMet(
  auction: Pick<AuctionLike, 'reserve_price'>,
  winningAmount: number
): boolean {
  const reserve = auction.reserve_price == null ? null : n2(auction.reserve_price);
  if (reserve == null) return true; // no reserve → always met
  return winningAmount >= reserve;
}

/**
 * Bid validation decision. Pure (unit-tested) — every rule the
 * backend applies before a bid row can exist.
 */
export type BidEligibility =
  | { ok: true }
  | { ok: false; code: string; message: string };

export function evaluateBidEligibility(input: {
  auction: AuctionLike;
  now: Date;
  bidderId: number;
  vendorId: number;
  bidderAccountStatus: string;
  bidderEmailVerified: boolean;
  amount: number;
  config: AuctionConfig;
}): BidEligibility {
  const { auction, now, bidderId, vendorId, amount, config } = input;

  if (auction.vendor_id === bidderId || vendorId === bidderId) {
    return { ok: false, code: 'AUCTION_SELF_BID_FORBIDDEN', message: 'You cannot bid on your own auction listing' };
  }
  if (input.bidderAccountStatus !== 'ACTIVE') {
    return { ok: false, code: 'AUCTION_BIDDER_INELIGIBLE', message: 'Your account is not eligible to place bids' };
  }
  if (config.bidder_verification_required && !input.bidderEmailVerified) {
    return { ok: false, code: 'AUCTION_BIDDER_UNVERIFIED', message: 'Email verification is required to bid on this marketplace' };
  }
  if (!isAuctionOpen(auction, now)) {
    if (now < auction.starts_at) {
      return { ok: false, code: 'AUCTION_NOT_STARTED', message: 'This auction has not started yet' };
    }
    return { ok: false, code: 'AUCTION_CLOSED', message: 'This auction has ended' };
  }
  const minNext = minimumNextBid(auction);
  if (amount < minNext) {
    return {
      ok: false,
      code: 'AUCTION_BID_TOO_LOW',
      message: `Bid must be at least ₦${minNext.toLocaleString()} (current highest ₦${n2(auction.current_price ?? auction.start_price).toLocaleString()} + minimum increment ₦${n2(auction.min_increment).toLocaleString()})`,
    };
  }
  // Sanity ceiling so a fat-fingered amount cannot poison the auction.
  // (100× the maximum configured start price — a hard upper bound, not a
  // pricing rule.)
  if (amount > config.max_start_price * 100) {
    return { ok: false, code: 'AUCTION_BID_EXCESSIVE', message: 'Bid exceeds the platform maximum for a single bid' };
  }
  return { ok: true };
}

/** Fraud risk signals. Pure — proportionate, evidence-only. */
export interface FraudSignal {
  kind: string;
  severity: number; // 0–100
  detail: string;
}

export function evaluateBidFraudSignals(input: {
  amount: number;
  config: AuctionConfig;
  accountAgeHours: number;
  emailVerified: boolean;
  bidsByUserLastHour: number;
  bidsInFinalMinuteByUser: number;
  distinctBiddersSameIp: number;
  isVendorNetwork: boolean;
}): FraudSignal[] {
  const signals: FraudSignal[] = [];
  const { config } = input;
  if (input.amount >= config.high_value_bid_amount && (input.accountAgeHours < config.new_account_age_hours || !input.emailVerified)) {
    signals.push({
      kind: 'HIGH_VALUE_FROM_NEW_OR_UNVERIFIED',
      severity: 60,
      detail: `High-value bid (₦${input.amount.toLocaleString()}) from a new or unverified account`,
    });
  }
  if (input.bidsByUserLastHour >= config.rate_limits.bids_per_hour_per_user) {
    signals.push({ kind: 'BID_VELOCITY', severity: 55, detail: 'Bid velocity above platform rate limit' });
  }
  if (input.bidsInFinalMinuteByUser >= 3) {
    signals.push({ kind: 'LAST_SECOND_BURST', severity: 50, detail: 'Repeated last-minute bids in the final minute' });
  }
  if (input.distinctBiddersSameIp >= 3) {
    signals.push({ kind: 'SHARED_NETWORK_BIDDERS', severity: 45, detail: 'Multiple bidding accounts observed from one network address' });
  }
  if (input.isVendorNetwork) {
    signals.push({ kind: 'VENDOR_NETWORK_BID', severity: 80, detail: 'Bid arrived from a network recently used by the vendor' });
  }
  return signals;
}

/**
 * Mask a display name for public auction surfaces. Pure.
 * Never returns email/phone/account id — only an opaque,
 * recognisable-but-not-identifying label.
 */
export function maskDisplayName(firstName?: string | null, lastName?: string | null): string {
  const mask = (s?: string | null) => {
    const clean = (s ?? '').trim();
    if (!clean) return '***';
    if (clean.length <= 2) return clean[0] + '***';
    return clean.slice(0, 2) + '***';
  };
  return `${mask(firstName)} ${mask(lastName)}`.trim();
}

export function maskUsername(username?: string | null): string {
  const clean = (username ?? '').trim();
  if (!clean) return 'bidder';
  if (clean.length <= 3) return clean[0] + '***';
  return clean.slice(0, 3) + '***';
}

// ------------------------------------------------------------------
// Contexts
// ------------------------------------------------------------------

export function auctionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'auction.platform',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Auction event audit trail (append-only)
// ------------------------------------------------------------------

export async function recordAuctionEvent(
  tx: Prisma.TransactionClient,
  input: {
    auctionId: number;
    tenantId: number | null;
    eventType: string;
    actorId?: number | null;
    actorRole?: string | null;
    metadata?: Record<string, unknown> | null;
  }
): Promise<void> {
  await tx.auctionEvent.create({
    data: withTenantId({
      auction_id: input.auctionId,
      event_type: input.eventType,
      actor_id: input.actorId ?? null,
      actor_role: input.actorRole ?? null,
      metadata: jsonOrNull(input.metadata),
      tenant_id: input.tenantId ?? null,
    }),
  });
}

/**
 * The attempt that currently holds the win.
 *
 * `auction_winners` keeps one row per attempt: a winner who never paid leaves
 * an EXPIRED row behind, and the fallback bidder gets a new one. "Current" is
 * therefore the PAID attempt if the sale completed, else the newest
 * PENDING_PAYMENT attempt, else the newest row (for history views).
 */
export function pickCurrentWinner<T extends { status: string; id: number }>(winners: T[] | null | undefined): T | null {
  if (!winners || winners.length === 0) return null;
  const paid = winners.find((w) => w.status === 'PAID');
  if (paid) return paid;
  const pending = winners.filter((w) => w.status === 'PENDING_PAYMENT').sort((a, b) => b.id - a.id);
  if (pending.length) return pending[0];
  return [...winners].sort((a, b) => b.id - a.id)[0];
}

// ------------------------------------------------------------------
// Post-commit side effects (notifications + realtime). Registered
// via onPostCommit so a rolled-back bid never notifies anyone.
// ------------------------------------------------------------------

async function notifyUserBestEffort(
  userId: number,
  payload: { type: any; title: string; body: string; data?: Record<string, unknown> }
): Promise<void> {
  try {
    const { notify } = await import('./notification.service.js');
    await notify(userId, payload);
  } catch (err) {
    console.error('[auction] notification failed (non-fatal):', (err as Error).message);
  }
}

async function broadcastAuctionBestEffort(
  auctionId: number,
  event: string,
  payload: unknown
): Promise<void> {
  try {
    const { broadcastAuctionEvent } = await import('../socket/index.js');
    broadcastAuctionEvent(auctionId, event, payload);
  } catch {
    // socket server not initialised (workers/tests) — non-fatal
  }
}

// ------------------------------------------------------------------
// Create / update / publish / cancel — vendor surface
// ------------------------------------------------------------------

export interface CreateAuctionInput {
  productId: number;
  startPrice: number;
  minIncrement: number;
  reservePrice?: number | null;
  buyNowPrice?: number | null;
  startsAt: Date;
  endsAt: Date;
  quantity?: number;
  antiSnipingEnabled?: boolean;
  antiSnipingWindowMinutes?: number;
  antiSnipingExtensionMinutes?: number;
  paymentDeadlineMinutes?: number;
  rules?: {
    description?: string;
    cancellation_policy?: string;
    fallback_to_next_bidder?: boolean;
    buy_now_rules?: string;
    [k: string]: unknown;
  } | null;
}

/**
 * Money sanity check. Returns an error message, or null when valid.
 * Never throws: `validateAuctionConfig` is a pure verdict function and its
 * callers decide the HTTP mapping.
 */
function checkMoney(value: number, field: string): string | null {
  if (!Number.isFinite(value)) return `${field} must be a number`;
  if (value <= 0) return `${field} must be greater than zero`;
  if (Math.round(value * 100) / 100 !== value) return `${field} must have at most 2 decimal places`;
  return null;
}

/** Backend validation of vendor-supplied auction configuration. Pure. */
export function validateAuctionConfig(
  input: CreateAuctionInput,
  config: AuctionConfig,
  productCategoryId: number | null
): { ok: true } | { ok: false; code: string; message: string } {
  const moneyError =
    checkMoney(input.startPrice, 'startPrice') ??
    checkMoney(input.minIncrement, 'minIncrement') ??
    (input.reservePrice != null ? checkMoney(input.reservePrice, 'reservePrice') : null) ??
    (input.buyNowPrice != null ? checkMoney(input.buyNowPrice, 'buyNowPrice') : null);
  if (moneyError) {
    return { ok: false, code: 'AUCTION_INVALID_VALUE', message: moneyError };
  }

  if (!isCategoryAuctionEligible(config, productCategoryId)) {
    return { ok: false, code: 'AUCTION_CATEGORY_INELIGIBLE', message: 'Auctions are not enabled for this product category' };
  }
  if (input.startPrice < config.min_start_price) {
    return { ok: false, code: 'AUCTION_START_PRICE_TOO_LOW', message: `Starting bid must be at least ₦${config.min_start_price.toLocaleString()}` };
  }
  if (input.startPrice > config.max_start_price) {
    return { ok: false, code: 'AUCTION_START_PRICE_TOO_HIGH', message: `Starting bid exceeds the platform maximum of ₦${config.max_start_price.toLocaleString()}` };
  }
  if (input.minIncrement < config.min_bid_increment) {
    return { ok: false, code: 'AUCTION_INCREMENT_TOO_LOW', message: `Minimum bid increment must be at least ₦${config.min_bid_increment.toLocaleString()}` };
  }
  if (input.minIncrement > config.max_bid_increment) {
    return { ok: false, code: 'AUCTION_INCREMENT_TOO_HIGH', message: `Minimum bid increment exceeds the platform maximum of ₦${config.max_bid_increment.toLocaleString()}` };
  }
  if (!config.reserve_price_allowed && input.reservePrice != null) {
    return { ok: false, code: 'AUCTION_RESERVE_NOT_ALLOWED', message: 'Reserve prices are not permitted on this platform' };
  }
  if (input.reservePrice != null && input.reservePrice < input.startPrice) {
    return { ok: false, code: 'AUCTION_RESERVE_BELOW_START', message: 'Reserve price cannot be below the starting bid' };
  }
  if (input.buyNowPrice != null) {
    if (!config.buy_now_allowed) {
      return { ok: false, code: 'AUCTION_BUY_NOW_NOT_ALLOWED', message: 'Buy Now is not permitted on auctions on this platform' };
    }
    if (input.buyNowPrice <= input.startPrice) {
      return { ok: false, code: 'AUCTION_BUY_NOW_BELOW_START', message: 'Buy Now price must exceed the starting bid' };
    }
  }
  const durationMs = input.endsAt.getTime() - input.startsAt.getTime();
  const durationMinutes = durationMs / 60_000;
  if (durationMinutes <= 0) {
    return { ok: false, code: 'AUCTION_INVALID_WINDOW', message: 'Auction end time must be after the start time' };
  }
  if (durationMinutes < config.min_duration_minutes) {
    return { ok: false, code: 'AUCTION_DURATION_TOO_SHORT', message: `Auction duration must be at least ${config.min_duration_minutes} minutes` };
  }
  if (durationMinutes > config.max_duration_minutes) {
    return { ok: false, code: 'AUCTION_DURATION_TOO_LONG', message: `Auction duration cannot exceed ${config.max_duration_minutes} minutes` };
  }
  if (input.startsAt.getTime() < Date.now() - 24 * 60 * 60_000) {
    return { ok: false, code: 'AUCTION_START_IN_PAST', message: 'Auction start time cannot be more than 24 hours in the past' };
  }
  const qty = input.quantity ?? 1;
  if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
    return { ok: false, code: 'AUCTION_INVALID_QUANTITY', message: 'Quantity must be an integer between 1 and 100' };
  }
  return { ok: true };
}

export async function createAuction(vendorId: number, input: CreateAuctionInput, createdByRole?: string) {
  const config = await getAuctionConfig();
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    // Feature gate: platform-wide switch (Super Admin control).
    if (!config.enabled) {
      throw createError(403, 'AUCTION_DISABLED', 'The auction module is currently disabled platform-wide');
    }
    const product = await tx.product.findUnique({
      where: { id: input.productId },
      select: { id: true, vendor_id: true, status: true, stock: true, category_id: true, name: true, sale_mode: true },
    });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.vendor_id !== vendorId) {
      throw createError(403, 'AUCTION_FORBIDDEN', 'You can only auction your own products');
    }
    if (product.status === 'DRAFT' || product.status === 'REJECTED') {
      throw createError(400, 'AUCTION_PRODUCT_NOT_LISTABLE', 'Only published products can be auctioned');
    }
    const existing = await tx.auction.findUnique({ where: { product_id: product.id } });
    if (existing && !['DRAFT', 'CANCELLED', 'ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET', 'UNSOLD'].includes(existing.status)) {
      throw createError(409, 'AUCTION_ALREADY_EXISTS', 'This product already has a live or scheduled auction');
    }
    if (product.stock < (input.quantity ?? 1)) {
      throw createError(400, 'AUCTION_INSUFFICIENT_STOCK', 'Insufficient stock for the auction quantity');
    }

    const validation = validateAuctionConfig(input, config, product.category_id);
    if (!validation.ok) {
      throw createError(400, validation.code, validation.message);
    }

    // Active-auction cap per vendor (fraud/abuse surface).
    const activeCount = await tx.auction.count({
      where: {
        vendor_id: vendorId,
        status: { in: ['SCHEDULED', 'ACTIVE', 'ENDING'] },
      },
    });
    if (activeCount >= config.max_active_auctions_per_vendor) {
      throw createError(429, 'AUCTION_VENDOR_LIMIT', `You cannot run more than ${config.max_active_auctions_per_vendor} active auctions`);
    }

    const mode = input.buyNowPrice != null && config.buy_now_allowed ? 'AUCTION_BUY_NOW' : 'AUCTION';
    const now = new Date();
    const status: string = input.startsAt.getTime() <= now.getTime() ? 'ACTIVE' : 'SCHEDULED';

    const data = {
      product_id: product.id,
      vendor_id: vendorId,
      mode: mode as never,
      status: status as never,
      quantity: input.quantity ?? 1,
      start_price: input.startPrice,
      min_increment: input.minIncrement,
      reserve_price: input.reservePrice ?? null,
      buy_now_price: input.buyNowPrice != null && mode === 'AUCTION_BUY_NOW' ? input.buyNowPrice : null,
      buy_now_available: input.buyNowPrice != null && mode === 'AUCTION_BUY_NOW',
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      original_ends_at: input.endsAt,
      anti_sniping_enabled: input.antiSnipingEnabled ?? config.anti_sniping.enabled,
      anti_sniping_window_minutes: input.antiSnipingWindowMinutes ?? config.anti_sniping.window_minutes,
      anti_sniping_extension_minutes: input.antiSnipingExtensionMinutes ?? config.anti_sniping.extension_minutes,
      max_extensions: input.antiSnipingEnabled === false ? null : (config.anti_sniping.max_extensions ?? null),
      payment_deadline_minutes: input.paymentDeadlineMinutes ?? config.payment_deadline_minutes,
      rules: jsonOrNull(input.rules),
    };

    const auction = await tx.auction.upsert({
      where: { product_id: product.id },
      create: withTenantId(data),
      update: withTenantId({ ...data, extension_count: 0, bid_count: 0, current_price: null, current_bid_id: null, winner_bid_id: null, ended_at: null, cancelled_at: null, cancelled_by: null, cancel_reason: null, final_price: null, fallback_depth: 0 }),
      include: { product: { select: { id: true, name: true, slug: true } } },
    });

    await recordAuctionEvent(tx, {
      auctionId: auction.id,
      tenantId: auction.tenant_id ?? null,
      eventType: existing ? 'auction_updated' : 'created',
      actorId: vendorId,
      actorRole: 'VENDOR',
      metadata: { mode: auction.mode, status: auction.status, startsAt: auction.starts_at, endsAt: auction.ends_at },
    });

    // Catalog-level declaration (read surface only — the Auction row
    // remains the authoritative runtime state).
    await tx.product.update({
      where: { id: product.id },
      data: { sale_mode: mode === 'AUCTION_BUY_NOW' ? 'AUCTION_BUY_NOW' : 'AUCTION' },
    });

    onPostCommit(() => broadcastAuctionBestEffort(auction.id, 'auction:created', { auctionId: auction.id }));
    return auction;
  });
}

export async function updateAuction(vendorId: number, auctionId: number, input: Partial<CreateAuctionInput>) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.vendor_id !== vendorId) {
      throw createError(403, 'AUCTION_FORBIDDEN', 'You can only edit your own auctions');
    }
    if (!['DRAFT', 'SCHEDULED'].includes(auction.status)) {
      throw createError(409, 'AUCTION_NOT_EDITABLE', 'Only draft or scheduled auctions can be edited');
    }
    const merged: CreateAuctionInput = {
      productId: auction.product_id,
      startPrice: input.startPrice != null ? input.startPrice : Number(auction.start_price),
      minIncrement: input.minIncrement != null ? input.minIncrement : Number(auction.min_increment),
      reservePrice:
        input.reservePrice !== undefined
          ? input.reservePrice
          : auction.reserve_price == null
            ? null
            : Number(auction.reserve_price),
      buyNowPrice:
        input.buyNowPrice !== undefined
          ? input.buyNowPrice
          : auction.buy_now_price == null
            ? null
            : Number(auction.buy_now_price),
      startsAt: input.startsAt ?? auction.starts_at,
      endsAt: input.endsAt ?? auction.ends_at,
      quantity: input.quantity ?? auction.quantity,
      antiSnipingEnabled: input.antiSnipingEnabled ?? auction.anti_sniping_enabled,
      paymentDeadlineMinutes: input.paymentDeadlineMinutes ?? auction.payment_deadline_minutes,
      rules: input.rules !== undefined ? input.rules : (auction.rules as any),
    };
    const config = await getAuctionConfig();
    const product = await tx.product.findUnique({ where: { id: auction.product_id }, select: { category_id: true } });
    const validation = validateAuctionConfig(merged, config, product?.category_id ?? null);
    if (!validation.ok) throw createError(400, validation.code, validation.message);

    const updated = await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({
        mode: merged.buyNowPrice != null ? 'AUCTION_BUY_NOW' : 'AUCTION',
        quantity: merged.quantity,
        start_price: merged.startPrice,
        min_increment: merged.minIncrement,
        reserve_price: merged.reservePrice ?? null,
        buy_now_price: merged.buyNowPrice ?? null,
        buy_now_available: merged.buyNowPrice != null,
        starts_at: merged.startsAt,
        ends_at: merged.endsAt,
        // Nothing has extended this lot yet (it is DRAFT/SCHEDULED), so the
        // "original" end is whatever the vendor just chose. Keeping the old
        // value made the field describe an auction that no longer exists.
        original_ends_at: merged.endsAt,
        anti_sniping_enabled: merged.antiSnipingEnabled,
        payment_deadline_minutes: merged.paymentDeadlineMinutes,
        rules: jsonOrNull(merged.rules),
      }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'auction_updated',
      actorId: vendorId, actorRole: 'VENDOR', metadata: { fields: Object.keys(input) },
    });
    return updated;
  });
}

export async function publishAuction(vendorId: number, auctionId: number) {
  const config = await getAuctionConfig();
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.vendor_id !== vendorId) throw createError(403, 'AUCTION_FORBIDDEN', 'Not your auction');
    if (auction.status !== 'DRAFT' && auction.status !== 'SCHEDULED') {
      throw createError(409, 'AUCTION_INVALID_STATE', `Cannot publish an auction in ${auction.status}`);
    }
    const now = new Date();
    const next = now >= auction.starts_at ? 'ACTIVE' : 'SCHEDULED';
    // A lot created with a future start is SCHEDULED from the moment of
    // creation, and the vendor console deliberately offers Publish for
    // DRAFT *and* SCHEDULED (re-running every precondition, or pushing the
    // lot live once starts_at has passed). Before its start time that is a
    // SCHEDULED → SCHEDULED no-op, which the transition map rejects — so the
    // button always failed with "Invalid transition SCHEDULED → SCHEDULED".
    // A same-state publish is an idempotent re-validation, not a transition.
    const isNoopRepublish = auction.status === next;
    if (!isNoopRepublish && !auctionTransitionAllowed(auction.status, next)) {
      throw createError(409, 'AUCTION_INVALID_TRANSITION', `Invalid transition ${auction.status} → ${next}`);
    }

    // ------------------------------------------------------------------
    // Creation-time validation is not enough. A draft can sit for days,
    // during which the product is delisted, stock is sold elsewhere, the
    // platform rules change, or an incident closes the module. Publishing
    // re-checks every precondition, because publishing is the moment the
    // lot becomes buyable.
    // ------------------------------------------------------------------
    if (!config.enabled) {
      throw createError(403, 'AUCTION_DISABLED', 'The auction module is currently disabled platform-wide');
    }
    const product = await tx.product.findUnique({
      where: { id: auction.product_id },
      select: { id: true, status: true, stock: true, category_id: true },
    });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Auctioned product no longer exists');
    if (product.status === 'DRAFT' || product.status === 'REJECTED') {
      throw createError(400, 'AUCTION_PRODUCT_NOT_LISTABLE', 'The product is no longer published, so it cannot be auctioned');
    }
    if (product.stock < auction.quantity) {
      throw createError(400, 'AUCTION_INSUFFICIENT_STOCK', 'Insufficient stock for the auction quantity');
    }
    const validation = validateAuctionConfig(
      {
        productId: auction.product_id,
        startPrice: Number(auction.start_price),
        minIncrement: Number(auction.min_increment),
        reservePrice: auction.reserve_price == null ? null : Number(auction.reserve_price),
        buyNowPrice: auction.buy_now_price == null ? null : Number(auction.buy_now_price),
        startsAt: auction.starts_at,
        endsAt: auction.ends_at,
        quantity: auction.quantity,
        antiSnipingEnabled: auction.anti_sniping_enabled,
        paymentDeadlineMinutes: auction.payment_deadline_minutes,
        rules: auction.rules as any,
      },
      config,
      product.category_id
    );
    if (!validation.ok) throw createError(400, validation.code, validation.message);

    // The vendor cap excludes this auction (it is still DRAFT/SCHEDULED-owned
    // by the same vendor, and counting it would block a legitimate re-publish).
    const activeCount = await tx.auction.count({
      // Same definition as createAuction, so publishing cannot push a vendor
      // past a cap they were already at.
      where: { vendor_id: vendorId, status: { in: ['SCHEDULED', 'ACTIVE', 'ENDING'] }, id: { not: auctionId } },
    });
    if (activeCount >= config.max_active_auctions_per_vendor) {
      throw createError(429, 'AUCTION_VENDOR_LIMIT', `You cannot run more than ${config.max_active_auctions_per_vendor} active auctions`);
    }

    // Same-state re-publish: every precondition above was re-checked; there
    // is no status change to write and no second 'published' event to log.
    if (isNoopRepublish) return auction;

    const updated = await tx.auction.update({ where: { id: auctionId }, data: withTenantId({ status: next }) });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'published',
      actorId: vendorId, actorRole: 'VENDOR',
      metadata: { nextStatus: next, productStatus: product.status, stock: product.stock },
    });
    return updated;
  });
}

/**
 * Vendor cancellation — policy-gated. Arbitrary cancellation after
 * bids have been placed is prevented unless the vendor's published
 * rules explicitly permit it. Every cancellation is audited and
 * suspicious ones are flagged for admin review.
 */
export async function cancelAuction(
  vendorId: number,
  auctionId: number,
  reason: string,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({
      where: { id: auctionId },
      include: { bids: { select: { id: true, bidder_id: true } } },
    });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.vendor_id !== vendorId) throw createError(403, 'AUCTION_FORBIDDEN', 'Not your auction');
    if (!auctionTransitionAllowed(auction.status, 'CANCELLED')) {
      throw createError(409, 'AUCTION_CANCEL_NOT_ALLOWED', `An auction in ${auction.status} cannot be cancelled`);
    }
    const hasBids = auction.bid_count > 0 || auction.bids.length > 0;
    if (hasBids && auction.status !== 'DRAFT' && auction.status !== 'SCHEDULED') {
      const rules = (auction.rules ?? {}) as Record<string, unknown>;
      const policy = String(rules.cancellation_policy ?? '').toUpperCase();
      const permits = policy.includes('ALLOW') || policy.includes('PERMIT') || policy === 'ANYTIME';
      if (!permits) {
        throw createError(409, 'AUCTION_CANCEL_POLICY_BLOCKED', 'Bids have been placed and your published cancellation policy does not permit cancellation now');
      }
    }
    const suspicious = hasBids && auction.current_price != null;
    const updated = await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({
        status: 'CANCELLED',
        cancelled_at: new Date(),
        cancelled_by: vendorId,
        cancel_reason: reason,
      }),
    });
    // A cancellation can land while a winner holds the lot (policy permits it
    // after bids). Close that attempt and void its unpaid order, or the order
    // would remain payable for an auction that no longer exists.
    const closedAttempts = await closeLiveWinnerAttempt(tx, auction, 'Auction cancelled by the vendor — order voided');
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'cancelled',
      actorId: vendorId, actorRole: 'VENDOR',
      metadata: { reason, hadBids: hasBids, suspicious, closedWinnerAttempts: closedAttempts, ipAddress: meta?.ipAddress ?? null },
    });
    if (suspicious) {
      // Flag for admin review — a vendor cancelling a live auction
      // with bids is the classic "avoid a legitimate winner" pattern.
      const { notifyAdminsOfSuspiciousCancellation } = await import('./auctionFraud.service.js');
      onPostCommit(() => notifyAdminsOfSuspiciousCancellation(auction.id, vendorId, reason));
    }
    onPostCommit(() => broadcastAuctionBestEffort(auctionId, 'auction:cancelled', { auctionId, reason }));
    return updated;
  });
}

// ------------------------------------------------------------------
// Reads
// ------------------------------------------------------------------

export interface AuctionListFilter {
  status?: string;
  categoryId?: number;
  vendorId?: number;
  search?: string;
  page?: number;
  limit?: number;
  /**
   * Staff listings only. Without it a DRAFT auction is invisible: an
   * unpublished lot is not part of the marketplace yet, and its price,
   * product and buy-now terms must not leak through a crafted query string.
   */
  includeDraft?: boolean;
}

export async function listAuctions(filter: AuctionListFilter = {}) {
  return withTenantContext(auctionPlatformContext(), async (tx) => {
    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.min(100, Math.max(1, filter.limit ?? 20));
    const empty = { items: [] as never[], total: 0, page, limit };

    const where: Record<string, unknown> = {};
    const requested = filter.status && filter.status !== 'ALL' ? filter.status : null;
    if (requested) {
      // A filter value is client input: an unknown status must not reach
      // Prisma as an enum value (that is a 500), and DRAFT belongs to the
      // vendor until it is published.
      if (!(requested in AUCTION_TRANSITIONS)) return empty;
      if (requested === 'DRAFT' && !filter.includeDraft) return empty;
      where.status = requested;
    } else if (!filter.includeDraft) {
      // `?status=ALL` used to drop the filter entirely and return drafts too.
      where.status = { not: 'DRAFT' };
    }
    if (filter.categoryId) where.product = { category_id: filter.categoryId };
    if (filter.vendorId) where.vendor_id = filter.vendorId;
    if (filter.search) {
      where.product = { ...(where.product as object ?? {}), name: { contains: filter.search, mode: 'insensitive' as never } };
    }
    const [items, total] = await Promise.all([
      tx.auction.findMany({
        where,
        include: {
          product: { select: { id: true, name: true, slug: true, images: true, price: true, category_id: true } },
          current_bid: { select: { id: true, amount: true, accepted_at: true } },
        },
        orderBy: { ends_at: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.auction.count({ where }),
    ]);
    const now = new Date();
    return { items: items.map((a) => decorateAuctionCard(a, now)), total, page, limit };
  });
}

/** Public auction view — privacy-masked, never exposes PII. */
export async function getAuctionPublicView(auctionId: number, viewerUserId?: number | null) {
  return withTenantContext(auctionPlatformContext(), async (tx) => {
    const auction = await tx.auction.findUnique({
      where: { id: auctionId },
      include: {
        product: {
          include: {
            vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
            category: { select: { id: true, name: true } },
          },
        },
        bids: {
          orderBy: { accepted_at: 'desc' },
          take: 50,
          include: { bidder: { select: { first_name: true, last_name: true } } },
        },
        winners: { orderBy: { id: 'asc' } },
        watchers: { select: { user_id: true } },
      },
    });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    // 404, not 403: an unpublished lot should not even confirm that the id
    // exists. The owning vendor may preview their own draft.
    if (auction.status === 'DRAFT' && auction.vendor_id !== viewerUserId) {
      throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }
    return decorateAuctionView(auction, viewerUserId ?? null);
  });
}

export async function getAuctionByProductId(productId: number, viewerUserId?: number | null) {
  return withTenantContext(auctionPlatformContext(), async (tx) => {
    const auction = await tx.auction.findUnique({
      where: { product_id: productId },
      include: {
        product: {
          include: {
            vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
            category: { select: { id: true, name: true } },
          },
        },
        bids: {
          orderBy: { accepted_at: 'desc' },
          take: 50,
          include: { bidder: { select: { first_name: true, last_name: true } } },
        },
        winners: { orderBy: { id: 'asc' } },
        watchers: { select: { user_id: true } },
      },
    });
    if (!auction) return null;
    // The banner on a product page is public. A draft auction has no banner
    // yet, and returning one would advertise an unpublished lot.
    if (auction.status === 'DRAFT' && auction.vendor_id !== viewerUserId) return null;
    return decorateAuctionView(auction, viewerUserId ?? null);
  });
}

/** Enrich an auction row with derived, privacy-safe display fields. Pure-ish. */
export function decorateAuctionView(
  auction: any,
  viewerUserId: number | null,
  now: Date = new Date()
): any {
  const currentPrice = auction.current_price == null ? null : n2(auction.current_price);
  const startPrice = n2(auction.start_price);
  const minNext = minimumNextBid(auction);
  const reserve = auction.reserve_price == null ? null : n2(auction.reserve_price);
  const reserveRevealed = auction.status === 'SOLD' || auction.status === 'ENDED_AWAITING_PAYMENT' || auction.status === 'WINNER_PAYMENT_EXPIRED';
  // Reserve status is disclosed only as met/not-met (and only after
  // close, or when the current price already provably meets it).
  const reserveMetFlag = reserve == null ? null : reserveMet(auction, currentPrice ?? startPrice);
  const open = isAuctionOpen(auction, now);
  const msLeft = Math.max(0, auction.ends_at.getTime() - now.getTime());
  // For a SCHEDULED listing the meaningful countdown is the time until bidding
  // opens, not the remaining lot time. Both are server-computed.
  const startsInMs = Math.max(0, new Date(auction.starts_at).getTime() - now.getTime());

  let myBidStatus: 'HIGHEST' | 'OUTBID' | null = null;
  if (viewerUserId != null && auction.bids?.length) {
    const mine = auction.bids.filter((b: any) => b.bidder_id === viewerUserId);
    if (mine.length) {
      const myHighest = mine.reduce((a: any, b: any) => (n2(b.amount) > n2(a.amount) ? b : a));
      myBidStatus = auction.current_bid_id === myHighest.id ? 'HIGHEST' : 'OUTBID';
    }
  }

  // The winner row carries `bidder_id`, which is an account id. Nobody but
  // staff may receive one, so it is replaced by a scoped boolean.
  const currentWinner = pickCurrentWinner<any>(auction.winners);
  const winnerIsMine =
    viewerUserId != null && (currentWinner as { bidder_id?: number } | null)?.bidder_id === viewerUserId;
  const winner = currentWinner
    ? {
        id: currentWinner.id,
        final_amount: currentWinner.final_amount == null ? null : n2(currentWinner.final_amount),
        status: currentWinner.status,
        payment_deadline: currentWinner.payment_deadline,
        order_id: currentWinner.order_id ?? null,
        is_mine: winnerIsMine,
        // Only the offer holder learns whether the consent step is already
        // recorded — the pay page reads this after a reload instead of
        // re-asking for consent that the server has already accepted.
        ...(winnerIsMine
          ? { fallback_accepted: (currentWinner as { fallback_offered?: boolean }).fallback_offered === true }
          : {}),
      }
    : null;

  const isWatching =
    viewerUserId != null &&
    Array.isArray(auction.watchers) &&
    auction.watchers.some((w: any) => w.user_id === viewerUserId);

  return {
    ...auction,
    current_price: currentPrice,
    start_price: startPrice,
    min_increment: n2(auction.min_increment),
    minimum_next_bid: minNext,
    reserve_price: reserveRevealed && reserve != null ? reserve : undefined,
    reserve_met: reserveMetFlag,
    reserve_set: reserve != null,
    buy_now_price: auction.buy_now_price == null ? null : n2(auction.buy_now_price),
    buy_now_available: Boolean(auction.buy_now_price != null && (auction.mode === 'AUCTION_BUY_NOW' || auction.mode === 'BUY_NOW') && open),
    time_remaining_ms: msLeft,
    starts_in_ms: startsInMs,
    is_open: open,
    is_watching: isWatching,
    watcher_count: auction.watchers?.length ?? 0,
    my_bid_status: myBidStatus,
    winner,
    // Privacy-masked bid history: display names only, no PII.
    // `is_winning_bid` is derived from the auction row rather than a bid
    // status, because the enum has no WON value (see docs 02 §1).
    bid_history: (auction.bids ?? []).map((b: any) => ({
      id: b.id,
      amount: n2(b.amount),
      accepted_at: b.accepted_at,
      status: b.status,
      is_winning_bid: auction.winner_bid_id != null && auction.winner_bid_id === b.id,
      display_name: maskDisplayName(b.bidder?.first_name, b.bidder?.last_name),
    })),
    bids: undefined,
    watchers: undefined,
    winners: undefined,
  };
}

/**
 * Catalogue card projection — the same derived fields the detail view
 * exposes, minus anything that needs a bidder join: no bid history, no
 * winner, no PII. Used by `listAuctions` so list consumers never have to
 * recompute a countdown from their own clock.
 */
export function decorateAuctionCard(auction: any, now: Date = new Date()): any {
  const reserve = auction.reserve_price == null ? null : n2(auction.reserve_price);
  const currentPrice = auction.current_price == null ? null : n2(auction.current_price);
  const open = isAuctionOpen(auction, now);
  return {
    ...auction,
    start_price: n2(auction.start_price),
    min_increment: n2(auction.min_increment),
    current_price: currentPrice,
    buy_now_price: auction.buy_now_price == null ? null : n2(auction.buy_now_price),
    final_price: auction.final_price == null ? null : n2(auction.final_price),
    minimum_next_bid: minimumNextBid(auction),
    reserve_price: undefined, // never disclosed while the auction is live
    reserve_set: reserve != null,
    reserve_met: reserve == null ? null : reserveMet(auction, currentPrice ?? n2(auction.start_price)),
    buy_now_available: Boolean(auction.buy_now_price != null && (auction.mode === 'AUCTION_BUY_NOW' || auction.mode === 'BUY_NOW') && open),
    time_remaining_ms: Math.max(0, new Date(auction.ends_at).getTime() - now.getTime()),
    is_open: open,
  };
}

export async function listBids(auctionId: number, page = 1, limit = 50) {
  return withTenantContext(auctionPlatformContext(), async (tx) => {
    const where = { auction_id: auctionId, status: { not: 'CANCELLED' as never } };
    const [items, total] = await Promise.all([
      tx.auctionBid.findMany({
        where,
        include: { bidder: { select: { id: true, first_name: true, last_name: true } } },
        orderBy: [{ accepted_at: 'desc' }],
        skip: (page - 1) * Math.min(100, Math.max(1, limit)),
        take: Math.min(100, Math.max(1, limit)),
      }),
      tx.auctionBid.count({ where }),
    ]);
    return {
      items: items.map((b) => ({
        id: b.id,
        amount: n2(b.amount),
        accepted_at: b.accepted_at,
        status: b.status,
        display_name: maskDisplayName(b.bidder?.first_name, b.bidder?.last_name),
      })),
      total,
      page,
      limit: Math.min(100, Math.max(1, limit)),
    };
  });
}

// ------------------------------------------------------------------
// THE BID PATH — atomic, row-locked, server-ordered
// ------------------------------------------------------------------

export interface PlaceBidResult {
  accepted: true;
  bid: any;
  auction: { id: number; current_price: number; ends_at: Date; status: string; minimum_next_bid: number };
  extended: boolean;
  outbidUserId: number | null;
  newLeader: boolean;
}

export interface PlaceBidMeta {
  idempotencyKey?: string;
  ipAddress?: string;
  deviceFingerprint?: string;
  userAgent?: string;
}

export async function placeBid(
  auctionId: number,
  bidderId: number,
  rawAmount: number,
  meta: PlaceBidMeta = {}
): Promise<PlaceBidResult> {
  const amount = Math.round(rawAmount * 100) / 100;

  // Idempotent replay: the same key returns the original bid.
  if (meta.idempotencyKey) {
    const existing = await withTenantContext(auctionPlatformContext(), (tx) =>
      tx.auctionBid.findUnique({ where: { idempotency_key: meta.idempotencyKey } })
    );
    if (existing) {
      // A key belongs to one bid. Reusing it against a different auction is a
      // client bug, not a replay — returning the other auction's bid would
      // report a bid that was never placed here.
      if (existing.auction_id !== auctionId) {
        throw createError(409, 'AUCTION_BID_REPLAY', 'This idempotency key was already used for a different auction');
      }
      const auction = await withTenantContext(auctionPlatformContext(), (tx) =>
        tx.auction.findUnique({ where: { id: existing.auction_id } })
      );
      return {
        accepted: true,
        bid: existing,
        auction: {
          id: existing.auction_id,
          current_price: auction ? n2(auction.current_price ?? 0) : amount,
          ends_at: auction?.ends_at ?? new Date(),
          status: auction?.status ?? 'ACTIVE',
          minimum_next_bid: auction ? minimumNextBid(auction) : amount,
        },
        extended: false,
        outbidUserId: null,
        newLeader: auction?.current_bid_id === existing.id,
      };
    }
  }

  let outbidTarget: number | null = null;

  // ONE transaction: row lock → validate → insert → flip → extend.
  // Concurrent bids serialise on the FOR UPDATE lock; the second
  // transaction re-reads state INSIDE the lock, so its validation
  // always runs against the committed winner of the first.
  const result: PlaceBidResult = await withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auctionRows = await tx.$queryRawUnsafe<any[]>(
      `SELECT * FROM "auctions" WHERE "id" = $1 FOR UPDATE`,
      auctionId
    );
    const auction: AuctionLike & { tenant_id: number | null; product_id: number } | undefined = auctionRows[0];
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');

    const now = new Date();
    const product = await tx.product.findUnique({
      where: { id: auction.product_id },
      select: { id: true, name: true, vendor_id: true, category_id: true, status: true, stock: true },
    });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Auctioned product not found');
    if (product.status === 'DRAFT' || product.status === 'REJECTED' || product.stock < 1) {
      throw createError(409, 'AUCTION_PRODUCT_UNAVAILABLE', 'The auctioned product is no longer available');
    }

    const bidder = await tx.user.findUnique({
      where: { id: bidderId },
      select: { id: true, account_status: true, email_verified: true, created_at: true, tenant_id: true },
    });
    if (!bidder) throw createError(404, 'USER_NOT_FOUND', 'Bidder account not found');

    const config = await getAuctionConfig();

    // Platform-wide kill switch. It stops NEW activity only: in-flight
    // auctions still close, winners can still pay, and refunds still work,
    // because those paths never read this flag.
    if (!config.enabled) {
      throw createError(403, 'AUCTION_DISABLED', 'The auction module is currently disabled platform-wide');
    }

    // Step 3 — full server-side validation before any write.
    const eligibility = evaluateBidEligibility({
      auction,
      now,
      bidderId,
      vendorId: auction.vendor_id,
      bidderAccountStatus: bidder.account_status,
      bidderEmailVerified: bidder.email_verified,
      amount,
      config,
    });
    if (!eligibility.ok) {
      throw createError(
        eligibility.code === 'AUCTION_BID_TOO_LOW' ? 409 : 400,
        eligibility.code,
        eligibility.message
      );
    }

    // Rate limiting (spec §4 Step 3 — fraud/rate controls).
    const hourAgo = new Date(now.getTime() - 60 * 60_000);
    const bidsLastHour = await tx.auctionBid.count({
      where: { bidder_id: bidderId, accepted_at: { gte: hourAgo } },
    });
    if (bidsLastHour >= config.rate_limits.bids_per_hour_per_user) {
      throw createError(429, 'AUCTION_BID_RATE_LIMITED', 'You are placing bids too quickly — slow down and try again');
    }
    const minuteAgo = new Date(now.getTime() - 60_000);
    const bidsLastMinute = await tx.auctionBid.count({
      where: { bidder_id: bidderId, accepted_at: { gte: minuteAgo } },
    });
    if (bidsLastMinute >= config.rate_limits.bids_per_minute_per_user) {
      throw createError(429, 'AUCTION_BID_RATE_LIMITED', 'Too many bids in a minute — slow down and try again');
    }

    // No "same amount twice" shortcut here: a repeat of a leading bid is
    // already rejected by `evaluateBidEligibility` (the minimum next bid is
    // strictly higher), and a resubmission of *someone else's* old amount is
    // a real bid. Silently answering `accepted: true` with a stale row would
    // report a bid that this request never placed.

    // Fraud signals — evaluated, recorded as evidence; only the
    // hard self-bid rule blocks. Proportionate per spec §13.
    const accountAgeHours = bidder.created_at
      ? (now.getTime() - new Date(bidder.created_at).getTime()) / 3_600_000
      : 999_999;
    const finalMinuteBids = await tx.auctionBid.count({
      where: {
        auction_id: auctionId,
        bidder_id: bidderId,
        accepted_at: { gte: new Date(auction.ends_at.getTime() - 60_000) },
      },
    });
    const ipBidders = meta.ipAddress
      ? await tx.auctionBid.count({
          where: { auction_id: auctionId, ip_address: meta.ipAddress },
        })
      : 0;
    const vendorLoginRecent = await tx.loginActivity.count({
      where: {
        user_id: auction.vendor_id,
        ip_address: meta.ipAddress ?? '__none__',
        created_at: { gte: new Date(now.getTime() - 7 * 24 * 3600_000) },
      },
    });
    const signals = evaluateBidFraudSignals({
      amount,
      config,
      accountAgeHours,
      emailVerified: bidder.email_verified,
      bidsByUserLastHour: bidsLastHour,
      bidsInFinalMinuteByUser: finalMinuteBids,
      distinctBiddersSameIp: ipBidders + 1,
      isVendorNetwork: vendorLoginRecent > 0 && auction.vendor_id !== bidderId,
    });

    // Step 4 — accept the bid. All writes commit or none do.
    const previousLeader = auction.current_bid_id
      ? await tx.auctionBid.findUnique({ where: { id: auction.current_bid_id }, select: { bidder_id: true, id: true } })
      : null;

    const newEnd = computeSnipingExtension(auction, now, config.anti_sniping.max_extensions);

    const bid = await tx.auctionBid.create({
      data: withTenantId({
        auction_id: auctionId,
        bidder_id: bidderId,
        amount,
        status: 'ACTIVE',
        idempotency_key: meta.idempotencyKey ?? null,
        accepted_at: now,
        ip_address: meta.ipAddress ?? null,
        device_fingerprint: meta.deviceFingerprint ?? null,
        metadata: {
          risk_signals: signals,
          user_agent_truncated: (meta.userAgent ?? '').slice(0, 256),
        } as unknown as Prisma.InputJsonValue,
        tenant_id: auction.tenant_id ?? null,
      }),
    });

    // Demote the previous leader (immutable history — status flip only).
    // `id: { not: bid.id }` is essential: without it this update also flips
    // the bid that was created two statements ago, leaving `current_bid_id`
    // pointing at an OUTBID row and every later view calling the leader
    // "outbid".
    if (previousLeader && previousLeader.id !== bid.id) {
      await tx.auctionBid.updateMany({
        where: { auction_id: auctionId, status: 'ACTIVE', id: { not: bid.id } },
        data: { status: 'OUTBID' },
      });
      outbidTarget = previousLeader.bidder_id;
    }

    const update: Record<string, unknown> = {
      current_price: amount,
      current_bid_id: bid.id,
      bid_count: { increment: 1 },
    };
    let extended = false;
    if (newEnd) {
      extended = true;
      update.ends_at = newEnd;
      update.extension_count = { increment: 1 };
    }
    await tx.auction.update({ where: { id: auctionId }, data: update });

    // Captured inside the transaction — the post-commit hook below runs
    // after COMMIT, when the transaction client is already closed.
    const watcherRows = await tx.auctionWatcher.findMany({
      where: { auction_id: auctionId },
      select: { user_id: true },
    });

    await recordAuctionEvent(tx, {
      auctionId,
      tenantId: auction.tenant_id ?? null,
      eventType: 'bid_accepted',
      actorId: bidderId,
      actorRole: 'CUSTOMER',
      metadata: {
        amount,
        bidId: bid.id,
        extended,
        newEnd: newEnd ? newEnd.toISOString() : null,
        riskSignals: signals.map((s) => s.kind),
      },
    });

    onPostCommit(async () => {
      // Outbid notification to the PREVIOUS leader (never to the
      // new leader, and never exposes anyone's PII).
      if (outbidTarget && outbidTarget !== bidderId) {
        await notifyUserBestEffort(outbidTarget, {
          type: 'MARKETPLACE',
          title: 'You have been outbid',
          body: `Your bid on “${product.name}” was outbid. The current highest bid is ₦${amount.toLocaleString()}.`,
          data: { auctionId, entityType: 'auction', entityId: auctionId, eventKey: `auction-outbid:${auctionId}:${bid.id}` },
        });
      }
      await notifyUserBestEffort(bidderId, {
        type: 'MARKETPLACE',
        title: 'Bid accepted',
        body: `Your bid of ₦${amount.toLocaleString()} on “${product.name}” is now the highest.`,
        data: { auctionId, entityType: 'auction', entityId: auctionId, eventKey: `auction-lead:${auctionId}:${bid.id}` },
      });
      if (extended) {
        await notifyUserBestEffort(previousLeader ? previousLeader.bidder_id : bidderId, {
          type: 'MARKETPLACE',
          title: 'Auction extended',
          body: `A last-minute bid extended “${product.name}” by the anti-sniping window.`,
          data: { auctionId, entityType: 'auction', entityId: auctionId, eventKey: `auction-extended:${auctionId}:${bid.id}` },
        });
      }
      // Watchers (eligible, non-bidder) get a light-touch alert.
      for (const w of watcherRows) {
        if (w.user_id !== bidderId && w.user_id !== outbidTarget) {
          await notifyUserBestEffort(w.user_id, {
            type: 'MARKETPLACE',
            title: 'Auction activity',
            body: `“${product.name}” has a new highest bid of ₦${amount.toLocaleString()}.`,
            data: { auctionId, entityType: 'auction', entityId: auctionId, eventKey: `auction-watch:${auctionId}:${bid.id}` },
          });
        }
      }
      await broadcastAuctionBestEffort(auctionId, 'auction:bid', {
        auctionId,
        currentPrice: amount,
        bidCount: (auction.bid_count ?? 0) + 1,
        minimumNextBid: minimumNextBid({ ...auction, current_price: amount }),
        endsAt: newEnd ?? auction.ends_at,
        extended,
        bidId: bid.id,
      });
      // Async fraud review for elevated-risk signals (never blocks the bid).
      if (signals.some((s) => s.severity >= 55)) {
        const { createAuctionFraudAlert } = await import('./auctionFraud.service.js');
        await createAuctionFraudAlert({ auctionId, bidderId, vendorId: auction.vendor_id, signals, amount, evidence: { ipAddress: meta.ipAddress ?? null } });
      }
    });

    return {
      accepted: true,
      bid,
      auction: {
        id: auction.id,
        current_price: amount,
        ends_at: newEnd ?? auction.ends_at,
        status: auction.status,
        minimum_next_bid: Math.round((amount + n2(auction.min_increment)) * 100) / 100,
      },
      extended,
      outbidUserId: outbidTarget,
      newLeader: true,
    } as PlaceBidResult;
  });

  return result;
}

// ------------------------------------------------------------------
// Buy Now — immediate purchase at the configured price
// ------------------------------------------------------------------

export async function buyNow(auctionId: number, buyerId: number, meta: PlaceBidMeta = {}) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const rows = await tx.$queryRawUnsafe<any[]>(
      `SELECT * FROM "auctions" WHERE "id" = $1 FOR UPDATE`,
      auctionId
    );
    const auction: AuctionLike & { tenant_id: number | null; product_id: number; vendor_id: number } | undefined = rows[0];
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');

    const buyNowConfig = await getAuctionConfig();
    if (!buyNowConfig.enabled) {
      throw createError(403, 'AUCTION_DISABLED', 'The auction module is currently disabled platform-wide');
    }

    const now = new Date();
    if (auction.mode !== 'AUCTION_BUY_NOW' || !auction.buy_now_price || !auction.buy_now_available) {
      throw createError(409, 'AUCTION_BUY_NOW_UNAVAILABLE', 'Buy Now is not available on this auction');
    }
    // Buy Now follows the same window as bidding: the lot is not for sale
    // before its announced start. The UI already hides the button then
    // (`buy_now_available` is false unless the auction is open), so allowing it
    // here would let a crafted request buy stock the vendor had not released.
    if (auction.status === 'SCHEDULED' || !isAuctionOpen(auction, now)) {
      throw createError(
        409,
        auction.status === 'SCHEDULED' ? 'AUCTION_NOT_STARTED' : 'AUCTION_CLOSED',
        auction.status === 'SCHEDULED' ? 'This auction has not started yet' : 'This auction has ended'
      );
    }
    if (auction.vendor_id === buyerId) {
      throw createError(403, 'AUCTION_SELF_PURCHASE_FORBIDDEN', 'You cannot Buy Now your own auction listing');
    }
    const buyer = await tx.user.findUnique({ where: { id: buyerId }, select: { id: true, account_status: true, tenant_id: true } });
    if (!buyer || buyer.account_status !== 'ACTIVE') {
      throw createError(400, 'AUCTION_BUYER_INELIGIBLE', 'Your account is not eligible to purchase');
    }
    const product = await tx.product.findUnique({ where: { id: auction.product_id }, select: { id: true, name: true, stock: true, vendor_id: true } });
    if (!product || product.stock < auction.quantity) {
      throw createError(409, 'AUCTION_PRODUCT_UNAVAILABLE', 'The auctioned product is no longer available');
    }

    const unitPrice = n2(auction.buy_now_price);
    // ONE live winner per auction — the partial unique index
    // auction_winners_one_live plus this guarded check make "bid and buy-now
    // selling twice" impossible (spec §16.12). Expired attempts from an
    // earlier cycle are history, not a current sale.
    const alreadyWon = await tx.auctionWinner.findFirst({
      where: { auction_id: auctionId, status: { in: ['PENDING_PAYMENT', 'PAID'] } },
      select: { id: true },
    });
    if (alreadyWon) throw createError(409, 'AUCTION_ALREADY_SOLD', 'This auction already has a winner');

    const winner = await tx.auctionWinner.create({
      data: withTenantId({
        auction_id: auctionId,
        winning_bid_id: null, // Buy Now wins without a bid row
        bidder_id: buyerId,
        final_amount: Math.round(unitPrice * auction.quantity * 100) / 100,
        status: 'PENDING_PAYMENT',
        payment_deadline: new Date(now.getTime() + (auction.payment_deadline_minutes || 1440) * 60_000),
        tenant_id: auction.tenant_id ?? null,
      }),
    });

    await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({
        status: 'ENDED_AWAITING_PAYMENT',
        buy_now_available: false,
        ended_at: now,
        final_price: unitPrice,
      }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'buy_now_purchased',
      actorId: buyerId, actorRole: 'CUSTOMER',
      metadata: { amount: unitPrice, quantity: auction.quantity, winnerId: winner.id },
    });

    onPostCommit(async () => {
      await notifyUserBestEffort(buyerId, {
        type: 'MARKETPLACE',
        title: 'Buy Now purchase reserved',
        body: `You bought “${product.name}” for ₦${(unitPrice * auction.quantity).toLocaleString()}. Complete payment within the deadline to secure it.`,
        data: { auctionId, winnerId: winner.id, entityType: 'auction', entityId: auctionId },
      });
      await notifyUserBestEffort(auction.vendor_id, {
        type: 'MARKETPLACE',
        title: 'Buy Now purchase',
        body: `“${product.name}” was purchased via Buy Now for ₦${(unitPrice * auction.quantity).toLocaleString()}.`,
        data: { auctionId, winnerId: winner.id, entityType: 'auction', entityId: auctionId },
      });
      await broadcastAuctionBestEffort(auctionId, 'auction:buy_now', { auctionId, winnerId: winner.id });
    });

    return { winner, auctionId, unitPrice, quantity: auction.quantity };
  });
}

// ------------------------------------------------------------------
// Watch / unwatch
// ------------------------------------------------------------------

export async function watchAuction(userId: number, auctionId: number) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId }, select: { id: true, vendor_id: true, status: true, tenant_id: true } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    // An unpublished lot is invisible: watching it would confirm the id exists.
    if (auction.status === 'DRAFT') throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.vendor_id === userId) throw createError(400, 'AUCTION_WATCH_SELF', 'You cannot watch your own auction');
    return tx.auctionWatcher.upsert({
      where: { auction_id_user_id: { auction_id: auctionId, user_id: userId } },
      create: withTenantId({ auction_id: auctionId, user_id: userId }),
      update: {},
    });
  });
}

export async function unwatchAuction(userId: number, auctionId: number) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    return tx.auctionWatcher.deleteMany({ where: { auction_id: auctionId, user_id: userId } });
  });
}

// ------------------------------------------------------------------
// Winner determination + close (lifecycle job + admin)
// ------------------------------------------------------------------

export interface CloseAuctionResult {
  auctionId: number;
  outcome: 'SOLD' | 'NO_BIDS' | 'RESERVE_NOT_MET';
  winnerId: number | null;
  finalAmount: number | null;
}

/**
 * Close an auction and determine the winner from the final valid
 * bid recorded in the database. Idempotent: re-running on an
 * already-closed auction returns the recorded outcome.
 */
export async function closeAuction(auctionId: number): Promise<CloseAuctionResult> {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const rows = await tx.$queryRawUnsafe<any[]>(
      `SELECT * FROM "auctions" WHERE "id" = $1 FOR UPDATE`,
      auctionId
    );
    const auction = rows[0];
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (!['ACTIVE', 'ENDING'].includes(auction.status)) {
      // Already closed — return the recorded outcome (idempotent).
      if (auction.status === 'SOLD' || auction.status === 'ENDED_AWAITING_PAYMENT' || auction.status === 'PAYMENT_PENDING') {
        const recorded = await tx.auctionWinner.findFirst({
          where: { auction_id: auctionId },
          orderBy: { id: 'desc' },
          select: { id: true },
        });
        return { auctionId, outcome: 'SOLD', winnerId: recorded?.id ?? null, finalAmount: auction.final_price == null ? null : n2(auction.final_price) };
      }
      if (auction.status === 'ENDED_NO_BIDS') return { auctionId, outcome: 'NO_BIDS', winnerId: null, finalAmount: null };
      if (auction.status === 'ENDED_RESERVE_NOT_MET') return { auctionId, outcome: 'RESERVE_NOT_MET', winnerId: null, finalAmount: null };
      throw createError(409, 'AUCTION_INVALID_STATE', `Auction is ${auction.status}`);
    }

    const now = new Date();
    if (auction.ends_at.getTime() > now.getTime()) {
      throw createError(409, 'AUCTION_NOT_ENDED', 'Auction has not reached its end time');
    }

    const bids = await tx.auctionBid.findMany({
      where: { auction_id: auctionId, status: { not: 'CANCELLED' as never } },
      orderBy: [{ amount: 'desc' }, { accepted_at: 'asc' }],
    });

    const product = await tx.product.findUnique({
      where: { id: auction.product_id },
      select: { id: true, name: true, slug: true, vendor_id: true },
    });

    // Scenario B — no bids
    if (bids.length === 0) {
      const updated = await tx.auction.update({
        where: { id: auctionId },
        data: withTenantId({ status: 'ENDED_NO_BIDS', ended_at: now }),
      });
      await recordAuctionEvent(tx, { auctionId, tenantId: updated.tenant_id ?? null, eventType: 'ended', actorId: null, actorRole: 'SYSTEM', metadata: { outcome: 'NO_BIDS' } });
      onPostCommit(() => notifyUserBestEffort(auction.vendor_id, {
        type: 'MARKETPLACE', title: 'Auction ended — no bids',
        body: `Your auction for “${product?.name ?? 'your product'}” ended with no bids. You can relist it.`,
        data: { auctionId, entityType: 'auction', entityId: auctionId },
      }));
      return { auctionId, outcome: 'NO_BIDS', winnerId: null, finalAmount: null };
    }

    // Scenario D — tie-break: highest amount, earliest accepted wins.
    const winning = resolveWinningBid(bids as BidLike[]);
    const winningAmount = n2(winning!.amount);

    // Scenario C — reserve not met
    if (!reserveMet(auction, winningAmount)) {
      const updated = await tx.auction.update({
        where: { id: auctionId },
        data: withTenantId({ status: 'ENDED_RESERVE_NOT_MET', ended_at: now, final_price: winningAmount }),
      });
      await recordAuctionEvent(tx, { auctionId, tenantId: updated.tenant_id ?? null, eventType: 'ended', actorId: null, actorRole: 'SYSTEM', metadata: { outcome: 'RESERVE_NOT_MET' } });
      onPostCommit(() => notifyUserBestEffort(auction.vendor_id, {
        type: 'MARKETPLACE', title: 'Reserve price not met',
        body: `Your auction for “${product?.name ?? 'your product'}” closed below its reserve price. No winner was declared.`,
        data: { auctionId, entityType: 'auction', entityId: auctionId },
      }));
      return { auctionId, outcome: 'RESERVE_NOT_MET', winnerId: null, finalAmount: winningAmount };
    }

    // Scenario A — valid bids, reserve met: highest eligible bidder wins.
    const deadline = new Date(now.getTime() + (auction.payment_deadline_minutes || 1440) * 60_000);
    const winner = await tx.auctionWinner.create({
      data: withTenantId({
        auction_id: auctionId,
        winning_bid_id: winning!.id,
        bidder_id: winning!.bidder_id,
        final_amount: Math.round(winningAmount * auction.quantity * 100) / 100,
        status: 'PENDING_PAYMENT',
        payment_deadline: deadline,
        tenant_id: auction.tenant_id ?? null,
      }),
    });

    // Demote every non-winning bid to OUTBID (history stays intact).
    await tx.auctionBid.updateMany({
      where: { auction_id: auctionId, status: 'ACTIVE', id: { not: winning!.id } },
      data: { status: 'OUTBID' },
    });
    // Re-assert the winner as ACTIVE. The sweep above now excludes it, so this
    // is a belt-and-braces guard rather than the primary mechanism: the enum is
    // deliberately only ACTIVE/OUTBID/CANCELLED, and "won" is expressed by the
    // winner row + auction status, not by mutating the immutable bid record.
    await tx.auctionBid.updateMany({
      where: { id: winning!.id },
      data: { status: 'ACTIVE' },
    });

    await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({
        status: 'ENDED_AWAITING_PAYMENT',
        ended_at: now,
        winner_bid_id: winning!.id,
        final_price: winningAmount,
      }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'winner_determined',
      actorId: null, actorRole: 'SYSTEM',
      metadata: { winnerId: winner.id, bidderId: winning!.bidder_id, finalAmount: winningAmount, paymentDeadline: deadline.toISOString() },
    });

    onPostCommit(async () => {
      await notifyUserBestEffort(winning!.bidder_id, {
        type: 'MARKETPLACE',
        title: 'You won the auction! 🎉',
        body: `You won “${product?.name ?? 'the auctioned product'}” for ₦${(winningAmount * auction.quantity).toLocaleString()}. Complete payment by ${deadline.toISOString()}.`,
        data: { auctionId, winnerId: winner.id, entityType: 'auction', entityId: auctionId },
      });
      await notifyUserBestEffort(auction.vendor_id, {
        type: 'MARKETPLACE',
        title: 'Auction sold — awaiting payment',
        body: `“${product?.name ?? 'your product'}” sold for ₦${winningAmount.toLocaleString()}. The winner has until ${deadline.toISOString()} to pay.`,
        data: { auctionId, winnerId: winner.id, entityType: 'auction', entityId: auctionId },
      });
      await broadcastAuctionBestEffort(auctionId, 'auction:winner', {
        auctionId, winnerId: winner.id, finalAmount: winningAmount, endsAt: auction.ends_at,
      });
    });

    return { auctionId, outcome: 'SOLD', winnerId: winner.id, finalAmount: winningAmount };
  });
}

// ------------------------------------------------------------------
// Winner purchase finalisation — the ONLY path that creates the
// auction order, and it runs through the EXISTING order engine.
// ------------------------------------------------------------------

export async function finalizeWinnerPurchase(
  auctionId: number,
  winnerUserId: number,
  input: { shippingAddress?: any; paymentMethod?: string; idempotencyKey?: string }
) {
  // ------------------------------------------------------------------
  // Phase 1 — order creation (own short transaction).
  //
  // Nothing here moves money. The order is created through the existing
  // order service, which re-verifies the auction linkage against the
  // committed winner row before it prices anything.
  //
  // A double-clicked "Pay" is two transactions racing on
  // `orders.idempotency_key` (and `orders.auction_winner_id`). The loser hits
  // a unique violation — correct, because it must not create a second order —
  // but a 500 is the wrong answer for a customer who simply clicked twice.
  // The loser re-reads the winner the winner-of-the-race just stamped.
  // ------------------------------------------------------------------
  const phaseOne = () => withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({
      where: { id: auctionId },
      include: {
        winners: { orderBy: { id: 'desc' } },
        product: { select: { id: true, name: true, price: true, vendor_id: true, product_type: true } },
      },
    });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.status !== 'ENDED_AWAITING_PAYMENT' && auction.status !== 'PAYMENT_PENDING') {
      throw createError(409, 'AUCTION_NOT_AWAITING_PAYMENT', 'This auction is not awaiting a winner payment');
    }
    const winner = auction.winners.find((w) => w.status === 'PENDING_PAYMENT') ?? pickCurrentWinner(auction.winners);
    if (!winner) throw createError(409, 'AUCTION_NO_WINNER', 'No winner recorded for this auction');
    if (winner.bidder_id !== winnerUserId) {
      throw createError(403, 'AUCTION_FORBIDDEN', 'Only the winning bidder can complete this purchase');
    }
    if (winner.status !== 'PENDING_PAYMENT') {
      throw createError(409, 'AUCTION_WINNER_RESOLVED', `This winning bid is already ${winner.status}`);
    }
    if (new Date(winner.payment_deadline).getTime() < Date.now()) {
      throw createError(410, 'AUCTION_PAYMENT_DEADLINE_PASSED', 'The payment deadline has passed — the winning offer expired');
    }

    // Scenario E — a fallback offer is an invitation, not a sale. The bid was
    // placed to win the close, not to be handed the lot after someone else
    // defaulted; accepting the offer is a separate, auditable consent step
    // (POST /accept-fallback). Paying without it would bind a bidder to a
    // purchase they never agreed to, at a moment chosen by the previous
    // winner's failure.
    if (auction.fallback_depth > 0 && (winner as { fallback_offered?: boolean }).fallback_offered !== true) {
      throw createError(409, 'AUCTION_FALLBACK_NOT_ACCEPTED',
        'This lot was offered to you as a fallback — accept the offer before paying');
    }

    // A physical lot cannot be delivered without somewhere to deliver it.
    // The order service only prices shipping when an address is present, so
    // an address-less physical order would silently ship for free.
    const requiresAddress = (auction.product?.product_type ?? 'PHYSICAL') === 'PHYSICAL';
    if (requiresAddress) {
      const addr = input.shippingAddress;
      const filled = (value: unknown, min = 1) =>
        typeof value === 'string' && value.trim().length >= min;
      const complete =
        addr && typeof addr === 'object' &&
        ['country', 'state', 'city'].every((k) => filled((addr as Record<string, unknown>)[k], 2)) &&
        [addr.street, addr.address, addr.line1].some((v) => filled(v, 3));
      if (!complete) {
        throw createError(400, 'AUCTION_SHIPPING_ADDRESS_REQUIRED',
          'A delivery address (street, city, state, country) is required to buy this item');
      }
    }

    // Idempotent: a replay returns the existing linked order.
    if (winner.order_id) {
      const existing = await tx.order.findUnique({ where: { id: winner.order_id } });
      if (existing) {
        return { winner, auction, order: existing, createdOrder: false };
      }
    }

    const { createOrder } = await import('./order.service.js');
    const perUnit = n2(auction.final_price ?? auction.current_price ?? auction.start_price);
    // The order engine re-verifies this linkage against the committed
    // winner row before it prices anything (see CreateOrderInput.auction).
    const order = await createOrder({
      customerId: winnerUserId,
      vendorId: auction.vendor_id,
      items: [{ productId: auction.product_id, productName: auction.product.name, quantity: auction.quantity, unitPrice: perUnit }],
      paymentMethod: input.paymentMethod || 'WALLET',
      shippingAddress: input.shippingAddress,
      currency: 'NGN',
      notes: `Auction #${auction.id} winning bid (auction purchase)`,
      idempotencyKey: input.idempotencyKey ?? `auction-winner-order:${winner.id}`,
      auction: {
        auctionId: auction.id,
        auctionWinnerId: winner.id,
        unitPrice: perUnit,
        quantity: auction.quantity,
      },
    });

    await tx.auctionWinner.update({
      where: { id: winner.id },
      data: withTenantId({ order_id: order.id }),
    });
    await tx.auction.update({ where: { id: auctionId }, data: { status: 'PAYMENT_PENDING' } });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'payment_deadline_set',
      actorId: winnerUserId, actorRole: 'CUSTOMER',
      metadata: { orderId: order.id, amount: Number(order.total_amount) },
    });

    return { winner, auction, order, createdOrder: true };
  });

  let prepared: { winner: any; auction: any; order: any; createdOrder: boolean };
  try {
    prepared = await phaseOne();
  } catch (e) {
    if ((e as { code?: string }).code !== 'P2002') throw e;
    // The concurrent request committed the order (and stamped `order_id`).
    const recovered = await withTenantContext(getServiceContext('auction.service'), async (tx) => {
      const auction = await tx.auction.findUnique({
        where: { id: auctionId },
        include: { winners: { orderBy: { id: 'desc' } } },
      });
      if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      const winner = auction.winners.find((w: any) => w.status === 'PENDING_PAYMENT' && w.bidder_id === winnerUserId)
        ?? auction.winners.find((w: any) => w.bidder_id === winnerUserId);
      if (!winner?.order_id) return null;
      const order = await tx.order.findUnique({ where: { id: winner.order_id }, include: { items: true } });
      return order ? { winner, auction, order } : null;
    });
    if (!recovered) throw e; // a genuine conflict we cannot resolve as a replay
    prepared = { ...recovered, createdOrder: false };
  }

  const { winner, auction, order } = prepared;

  // Already settled — a retried click or a refreshed page.
  if (order.status === 'PAID') {
    return { winner, order, paid: true, payment: null, createdOrder: false };
  }

  // ------------------------------------------------------------------
  // Phase 2 — money. Runs OUTSIDE the order transaction: provider calls
  // must never hold a Postgres transaction open.
  //
  // Only an explicit, user-initiated request reaches this point. Placing a
  // bid never charges anything, and nothing here is triggered by the
  // auction closing on its own.
  // ------------------------------------------------------------------
  const method = String(input.paymentMethod || 'WALLET').toUpperCase();
  const amount = Number(order.total_amount);

  if (method === 'WALLET' || method === 'GIFT_CARD') {
    if (method === 'WALLET') {
      const { payOrderWithWallet } = await import('./order.service.js');
      // Guarded debit + order PAID + escrow hold + auction SOLD, all in the
      // payment transaction. Throws before moving any money on replay.
      await payOrderWithWallet({
        customerId: winnerUserId,
        vendorId: auction.vendor_id,
        orderId: order.id,
        amount,
      });
    } else {
      const { payOrderWithGiftCard } = await import('./giftCardCheckout.service.js');
      await payOrderWithGiftCard({
        customerId: winnerUserId,
        vendorId: auction.vendor_id,
        orderId: order.id,
      });
    }

    // Same post-payment hooks the standard checkout runs (best-effort).
    try {
      const { grantAccessForOrder } = await import('./digitalProduct.service.js');
      await grantAccessForOrder(order.id);
    } catch (e) { console.error('[auction] digital grant failed:', redactError(e)); }
    try {
      const loyalty = await import('./loyalty.service.js');
      await loyalty.accrueForOrder(winnerUserId, order.id, amount);
    } catch (e) { console.error('[auction] loyalty accrue failed:', redactError(e)); }

    const settled = await withTenantContext(getServiceContext('auction.service'), (tx) =>
      tx.order.findUnique({ where: { id: order.id } })
    );
    return { winner, order: settled ?? order, paid: true, payment: null, createdOrder: prepared.createdOrder };
  }

  // Gateway rail: initialize server-side with the SERVER-computed total, so
  // the browser can never start a payment for a smaller amount than the order.
  const gateway = method as 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | 'BLOCKONOMICS';
  const { initializePayment } = await import('./paymentGateway.service.js');
  const txUser = await withTenantContext(getServiceContext('auction.service'), (db) =>
    db.user.findUnique({ where: { id: winnerUserId }, select: { email: true } })
  );
  const init = await initializePayment({
    userId: winnerUserId,
    gateway,
    amount,
    currency: 'NGN',
    email: txUser?.email ?? '',
    orderId: order.id,
    reference: `AUC-${auctionId}-${winner.id}-${Date.now().toString(36).toUpperCase()}`,
    metadata: { auctionId, auctionWinnerId: winner.id },
  });

  return {
    winner,
    order,
    paid: false,
    payment: {
      gateway,
      reference: init.reference,
      authorizationUrl: (init as { authorizationUrl?: string }).authorizationUrl ?? null,
    },
    createdOrder: prepared.createdOrder,
  };
}

/**
 * Reconciliation hook — called from the existing payment
 * confirmation points (wallet + gateway webhook) when an order
 * with an auction link becomes PAID. Moves the auction to SOLD
 * and the winner to PAID. Idempotent.
 */
const auctionStatusOf = (row: { status: string } | null): string => row?.status ?? 'UNKNOWN';

export async function reconcileAuctionOrderPayment(orderId: number): Promise<boolean> {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, tenant_id: true, auction_winner_id: true, auction_id: true, status: true, total_amount: true },
    });
    if (!order || order.auction_winner_id == null || order.status !== 'PAID') return false;

    const winner = await tx.auctionWinner.findUnique({ where: { id: order.auction_winner_id } });
    if (!winner || winner.status === 'PAID') return false;

    // The order was paid, but the SALE may already be dead: the vendor or an
    // admin can cancel after the winner opened a checkout, and an expired
    // attempt's order is voided by the sweep. Flipping the auction to SOLD
    // here would resurrect a cancelled sale and hide the fact that money has
    // to be refunded. Refuse the transition and leave an operator-visible trail.
    if (!auctionTransitionAllowed(auctionStatusOf(await tx.auction.findUnique({ where: { id: winner.auction_id }, select: { status: true } })), 'SOLD')) {
      await recordAuctionEvent(tx, {
        auctionId: winner.auction_id, tenantId: order.tenant_id ?? null,
        eventType: 'payment_after_auction_closed', actorId: winner.bidder_id, actorRole: 'SYSTEM',
        metadata: {
          orderId, winnerId: winner.id, amount: Number(order.total_amount),
          attemptStatus: winner.status,
          reason: 'order paid after the auction stopped accepting this sale — refund required',
        },
      });
      onPostCommit(async () => {
        await notifyUserBestEffort(winner.bidder_id, {
          type: 'MARKETPLACE', title: 'Payment received for a closed auction',
          body: `We received your payment for auction #${winner.auction_id}, but that sale had already closed. Our team will contact you about a refund.`,
          data: { auctionId: winner.auction_id, orderId, entityType: 'auction', entityId: winner.auction_id },
        });
      });
      return false;
    }

    await tx.auctionWinner.update({
      where: { id: winner.id },
      data: withTenantId({ status: 'PAID', paid_at: new Date() }),
    });
    await tx.auction.update({
      where: { id: winner.auction_id },
      data: withTenantId({ status: 'SOLD', final_price: winner.final_amount }),
    });
    await recordAuctionEvent(tx, {
      auctionId: winner.auction_id, tenantId: order.tenant_id ?? null, eventType: 'payment_confirmed',
      actorId: winner.bidder_id, actorRole: 'SYSTEM',
      metadata: { orderId, amount: Number(order.total_amount) },
    });
    onPostCommit(async () => {
      await notifyUserBestEffort(winner.bidder_id, {
        type: 'MARKETPLACE', title: 'Payment confirmed',
        body: `Your auction purchase payment was confirmed. The vendor will now fulfil your order.`,
        data: { auctionId: winner.auction_id, orderId, entityType: 'auction', entityId: winner.auction_id },
      });
      await broadcastAuctionBestEffort(winner.auction_id, 'auction:payment_confirmed', { auctionId: winner.auction_id, orderId });
    });
    return true;
  });
}

// ------------------------------------------------------------------
// Closing a live winner attempt outside the payment path
//
// Every path that ends a sale must close the attempt that holds it.
// Otherwise a PENDING_PAYMENT row outlives the sale, `listMyBids` keeps
// saying "awaiting payment", and a later relist cannot create a new live
// attempt (the partial unique index would reject it).
// ------------------------------------------------------------------

/**
 * Cancel a PENDING order created by a winner attempt that will never be paid.
 *
 * This is the difference between "the winner is late" and "the winner can
 * still take an item that has already been re-offered or cancelled": an
 * unpaid order left PENDING remains payable through the ordinary order
 * payment path, which would move money for a dead sale.
 */
async function voidAttemptOrder(
  tx: any,
  attempt: { id: number; bidder_id: number; order_id?: number | null },
  auctionId: number,
  tenantId: number | null,
  reason: string
): Promise<number | null> {
  if (!attempt.order_id) return null;
  const abandoned = await tx.order.findUnique({
    where: { id: attempt.order_id },
    select: { id: true, status: true },
  });
  if (!abandoned || abandoned.status !== 'PENDING') return null;
  const voided = await tx.order.updateMany({
    where: { id: abandoned.id, status: 'PENDING' },
    data: { status: 'CANCELLED', cancelled_at: new Date() },
  });
  if (voided.count === 0) return null;
  await tx.orderStatusHistory.create({
    data: withTenantId({
      order_id: abandoned.id,
      status: 'CANCELLED',
      // The bidder's own account is the actor of record: their non-payment
      // (or the operator's decision) caused the cancellation. The column is
      // a non-nullable Int with no FK, so a system actor cannot be null.
      changed_by: attempt.bidder_id,
      note: reason,
    }),
  });
  await recordAuctionEvent(tx, {
    auctionId, tenantId, eventType: 'admin_action',
    actorId: null, actorRole: 'SYSTEM',
    metadata: { action: 'abandoned_order_cancelled', orderId: abandoned.id, winnerId: attempt.id },
  });
  return abandoned.id;
}

/**
 * Close the attempt that currently holds the win.
 *
 * `CANCELLED` (not `EXPIRED`) is the right status when an operator or the
 * vendor ends the sale: `flagRepeatNonPayingBidder` counts `EXPIRED` rows, and
 * the bidder did nothing wrong. A `PAID` attempt is never touched here — money
 * moved, and only the refund/dispute machinery may unwind that.
 *
 * Returns the ids it closed (empty when there was nothing live).
 */
async function closeLiveWinnerAttempt(
  tx: any,
  auction: { id: number; tenant_id?: number | null },
  reason: string
): Promise<number[]> {
  const live = await tx.auctionWinner.findMany({
    where: { auction_id: auction.id, status: { in: ['PENDING_PAYMENT', 'PAID'] } },
    select: { id: true, status: true, bidder_id: true, order_id: true },
  });
  const closable = live.filter((w: any) => w.status === 'PENDING_PAYMENT');
  if (closable.length === 0) return [];
  await tx.auctionWinner.updateMany({
    where: { id: { in: closable.map((w: any) => w.id) }, status: 'PENDING_PAYMENT' },
    data: withTenantId({ status: 'CANCELLED', expired_at: new Date() }),
  });
  for (const w of closable) {
    await voidAttemptOrder(tx, w, auction.id, auction.tenant_id ?? null, reason);
    await recordAuctionEvent(tx, {
      auctionId: auction.id, tenantId: auction.tenant_id ?? null,
      eventType: 'winner_attempt_closed', actorId: null, actorRole: 'SYSTEM',
      metadata: { winnerId: w.id, status: 'CANCELLED', reason },
    });
  }
  return closable.map((w: any) => w.id);
}

// ------------------------------------------------------------------
// Scenario E — winner payment expiry + disclosed fallback policy
// ------------------------------------------------------------------

export interface ExpireWinnerResult {
  auctionId: number;
  outcome: 'FALLBACK_OFFERED' | 'UNSOLD';
  nextBidderId: number | null;
}

/**
 * Winner payment deadline lapsed. The winning attempt is marked
 * expired; the published default policy then offers the product to
 * the next eligible bidder AT THEIR ACCEPTED BID — but only after
 * they explicitly agree (they are never auto-charged). If nobody
 * accepts, the auction is UNSOLD and the vendor may relist.
 */
export async function expireWinnerPayment(auctionId: number): Promise<ExpireWinnerResult> {
  const config = await getAuctionConfig();
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const rows = await tx.$queryRawUnsafe<any[]>(`SELECT * FROM "auctions" WHERE "id" = $1 FOR UPDATE`, auctionId);
    const auction = rows[0];
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (!['ENDED_AWAITING_PAYMENT', 'PAYMENT_PENDING'].includes(auction.status)) {
      throw createError(409, 'AUCTION_NOT_AWAITING_PAYMENT', `Auction is ${auction.status}`);
    }
    // The LIVE attempt for this auction (expired attempts are history).
    const winner = await tx.auctionWinner.findFirst({
      where: { auction_id: auctionId, status: { in: ['PENDING_PAYMENT', 'PAID'] } },
      orderBy: { id: 'desc' },
    });
    if (!winner) throw createError(409, 'AUCTION_NO_WINNER', 'No winner to expire');
    if (new Date(winner.payment_deadline).getTime() > Date.now()) {
      throw createError(409, 'AUCTION_DEADLINE_NOT_PASSED', 'The payment deadline has not passed yet');
    }
    if (winner.status !== 'PENDING_PAYMENT') {
      throw createError(409, 'AUCTION_WINNER_RESOLVED', `Winner is already ${winner.status}`);
    }

    await tx.auctionWinner.update({
      where: { id: winner.id },
      data: withTenantId({ status: 'EXPIRED', expired_at: new Date() }),
    });

    // Void any order this attempt created. Without this, the expired winner
    // could still pay their abandoned PENDING order later and take the item
    // that has since been offered to someone else.
    await voidAttemptOrder(
      tx,
      winner,
      auctionId,
      auction.tenant_id ?? null,
      'Auction winner did not pay before the deadline — order voided'
    );
    // Record the lapse as its own status before anything is re-offered.
    // This is the only legal edge out of BOTH source states (the auction may
    // already be PAYMENT_PENDING when an abandoned gateway checkout lapses),
    // and it keeps the state machine honest instead of jumping straight back
    // to ENDED_AWAITING_PAYMENT for the next bidder.
    if (!auctionTransitionAllowed(auction.status, 'WINNER_PAYMENT_EXPIRED')) {
      throw createError(409, 'AUCTION_INVALID_TRANSITION', `Invalid transition ${auction.status} → WINNER_PAYMENT_EXPIRED`);
    }
    await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({ status: 'WINNER_PAYMENT_EXPIRED' }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'payment_expired',
      actorId: null, actorRole: 'SYSTEM',
      metadata: {
        winnerId: winner.id,
        finalAmount: n2(winner.final_amount),
        fromStatus: auction.status,
        voidedOrderId: winner.order_id ?? null,
      },
    });
    onPostCommit(() => notifyUserBestEffort(winner.bidder_id, {
      type: 'MARKETPLACE', title: 'Winning bid expired',
      body: `Your winning bid expired because payment was not completed within the deadline. The item may be offered to the next bidder.`,
      data: { auctionId, entityType: 'auction', entityId: auctionId },
    }));
    // Repeat non-payment is an AUCTION-specific risk pattern that the
    // documented fraud controls promise to surface. It was implemented but
    // never called, so the alert never fired. Best-effort and post-commit:
    // a review flag must never fail the expiry itself, and the bidder is not
    // penalised automatically — a human decides.
    onPostCommit(async () => {
      try {
        const { flagRepeatNonPayingBidder } = await import('./auctionFraud.service.js');
        await flagRepeatNonPayingBidder(winner.bidder_id);
      } catch (e) { console.error('[auction] non-payment flag failed:', redactError(e)); }
    });

    const rules = (auction.rules ?? {}) as Record<string, unknown>;
    const fallbackAllowed =
      config.fallback_to_next_bidder &&
      (rules.fallback_to_next_bidder !== false);

    if (fallbackAllowed && auction.fallback_depth < (config.max_fallback_depth ?? 3)) {
      // Bidders who already held the win and let it lapse are not offered it
      // again — otherwise a chain could loop between the same two accounts.
      const alreadyExpired = await tx.auctionWinner.findMany({
        where: { auction_id: auctionId, status: { in: ['EXPIRED', 'CANCELLED'] } },
        select: { bidder_id: true, winning_bid_id: true },
      });
      const expiredBidders = alreadyExpired.map((w) => w.bidder_id);
      const expiredBids = alreadyExpired.map((w) => w.winning_bid_id).filter((id): id is number => id != null);

      // Next eligible bidder: highest remaining bid that is not a lapsed
      // attempt, not the vendor, from an active verified account, and that
      // still clears the reserve. We walk down the ladder rather than taking
      // the top row, so one suspended bidder cannot strand the lot.
      const candidates = await tx.auctionBid.findMany({
        where: {
          auction_id: auctionId,
          status: { not: 'CANCELLED' as never },
          id: { notIn: [winner.winning_bid_id ?? -1, ...expiredBids] },
          bidder_id: { not: auction.vendor_id, notIn: expiredBidders },
        },
        include: { bidder: { select: { id: true, account_status: true, email_verified: true } } },
        orderBy: [{ amount: 'desc' }, { accepted_at: 'asc' }],
        take: 25,
      });
      const nextBid = candidates.find(
        (c) =>
          c.bidder &&
          c.bidder.account_status === 'ACTIVE' &&
          (!config.bidder_verification_required || c.bidder.email_verified) &&
          // A fallback may never undercut the vendor's reserve floor.
          reserveMet({ reserve_price: auction.reserve_price ?? null }, n2(c.amount))
      );

      if (nextBid) {
        await tx.auction.update({
          where: { id: auctionId },
          data: withTenantId({
            status: 'ENDED_AWAITING_PAYMENT',
            winner_bid_id: nextBid.id,
            final_price: n2(nextBid.amount),
            fallback_depth: auction.fallback_depth + 1,
          }),
        });
        const newWinner = await tx.auctionWinner.create({
          data: withTenantId({
            auction_id: auctionId,
            winning_bid_id: nextBid!.id,
            bidder_id: nextBid!.bidder_id,
            final_amount: Math.round(n2(nextBid!.amount) * auction.quantity * 100) / 100,
            status: 'PENDING_PAYMENT',
            payment_deadline: new Date(Date.now() + (auction.payment_deadline_minutes || 1440) * 60_000),
            tenant_id: auction.tenant_id ?? null,
          }),
        });
        await recordAuctionEvent(tx, {
          auctionId, tenantId: auction.tenant_id ?? null, eventType: 'fallback_offered',
          actorId: null, actorRole: 'SYSTEM',
          metadata: { offeredTo: nextBid!.bidder_id, amount: n2(nextBid!.amount), depth: auction.fallback_depth + 1 },
        });
        onPostCommit(async () => {
          await notifyUserBestEffort(nextBid!.bidder_id, {
            type: 'MARKETPLACE',
            title: 'You are next in line for this auction',
            body: `The winning bidder of “this auction” did not pay. Your bid of ₦${n2(nextBid!.amount).toLocaleString()} has been offered to you — accept it in My Bids & Auctions before the deadline. You will NOT be charged automatically.`,
            data: { auctionId, winnerId: newWinner.id, entityType: 'auction', entityId: auctionId },
          });
          // Public room payload: never an account id. The offer itself is
          // delivered privately by `notifyUserBestEffort` above; broadcasting
          // `offeredTo` would hand every watcher the winning account id of the
          // next bidder, which combined with the masked bid history is a
          // de-anonymisation vector.
          await broadcastAuctionBestEffort(auctionId, 'auction:fallback_offered', { auctionId });
        });
        return { auctionId, outcome: 'FALLBACK_OFFERED', nextBidderId: nextBid!.bidder_id };
      }
    }

    await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({ status: 'UNSOLD', final_price: n2(winner.final_amount) }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'ended',
      actorId: null, actorRole: 'SYSTEM', metadata: { outcome: 'UNSOLD', reason: 'winner_payment_expired_no_fallback' },
    });
    onPostCommit(() => notifyUserBestEffort(auction.vendor_id, {
      type: 'MARKETPLACE', title: 'Auction unpaid — marked unsold',
      body: `The winner of your auction did not pay within the deadline and no eligible bidder accepted the fallback offer. The item is now unsold and can be relisted.`,
      data: { auctionId, entityType: 'auction', entityId: auctionId },
    }));
    return { auctionId, outcome: 'UNSOLD', nextBidderId: null };
  });
}

/** The next bidder explicitly agrees to proceed under the disclosed rules. */
export async function acceptFallbackOffer(auctionId: number, userId: number) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({
      where: { id: auctionId },
      include: { winners: { orderBy: { id: 'desc' } } },
    });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.status !== 'ENDED_AWAITING_PAYMENT') {
      throw createError(409, 'AUCTION_NO_FALLBACK_OFFER', 'There is no active fallback offer on this auction');
    }
    const winner = auction.winners.find((w: any) => w.status === 'PENDING_PAYMENT') ?? null;
    if (!winner || winner.bidder_id !== userId) {
      throw createError(403, 'AUCTION_FORBIDDEN', 'This fallback offer was not made to you');
    }
    // Agreement recorded; purchase still completes through the
    // normal finalize + payment path — never an auto-charge.
    await tx.auctionWinner.update({
      where: { id: winner.id },
      data: withTenantId({ fallback_offered: true }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'fallback_accepted',
      actorId: userId, actorRole: 'CUSTOMER', metadata: { winnerId: winner.id },
    });
    return { auction, winner, accepted: true };
  });
}

// ------------------------------------------------------------------
// Customer dashboard views
// ------------------------------------------------------------------

export async function listMyBids(userId: number, filter?: { status?: string }) {
  return withTenantContext(getServiceContext('auction.service', { userId }), async (tx) => {
    const where: Record<string, unknown> = { bidder_id: userId };
    if (filter?.status) where.status = filter.status;
    const bids = await tx.auctionBid.findMany({
      where,
      include: {
        auction: {
          include: {
            product: { select: { id: true, name: true, slug: true, images: true } },
            // Required for the WIN/DID-NOT-WIN buckets. Without it every
            // closed auction looked "lost", including ones the caller won.
            winners: { select: { id: true, bidder_id: true, status: true, final_amount: true, order_id: true, payment_deadline: true } },
          },
        },
      },
      orderBy: { accepted_at: 'desc' },
      take: 200,
    });
    // Group by auction: a customer's position per auction.
    const byAuction = new Map<number, any>();
    for (const b of bids) {
      const a = b.auction;
      if (!byAuction.has(a.id)) byAuction.set(a.id, { auction: a, myBids: [] });
      byAuction.get(a.id).myBids.push(b);
    }
    return [...byAuction.values()].map(({ auction, myBids }) => {
      const myHighest = myBids.reduce((m: any, b: any) => (n2(b.amount) > n2(m.amount) ? b : m));
      const isLeader = auction.current_bid_id === myHighest.id;
      const attempt = pickCurrentWinner<any>(auction.winners);
      let bucket = 'LOST';
      if (['ACTIVE', 'ENDING'].includes(auction.status)) bucket = isLeader ? 'WINNING' : 'OUTBID';
      else if (auction.status === 'ENDED_AWAITING_PAYMENT' || auction.status === 'PAYMENT_PENDING') {
        bucket = attempt?.status === 'PENDING_PAYMENT' && attempt?.bidder_id === userId ? 'AWAITING_PAYMENT' : 'LOST';
      } else if (auction.status === 'SOLD') {
        bucket = attempt?.status === 'PAID' && attempt?.bidder_id === userId ? 'WON' : 'LOST';
      } else if (['ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET', 'UNSOLD', 'WINNER_PAYMENT_EXPIRED'].includes(auction.status)) {
        bucket = 'LOST';
      } else if (auction.status === 'CANCELLED') {
        bucket = 'CANCELLED';
      } else if (auction.status === 'DISPUTED') {
        // A dispute freezes the sale, it does not undo the bids. Telling the
        // current attempt's bidder they "lost" would be wrong in both
        // directions: a paid winner still won (the dispute is about
        // fulfilment), and a winner awaiting payment still holds the lot until
        // an admin resolves it.
        bucket = attempt?.bidder_id === userId
          ? (attempt.status === 'PAID' ? 'WON' : 'AWAITING_PAYMENT')
          : 'LOST';
      }
      return {
        auction: {
          id: auction.id,
          status: auction.status,
          product: auction.product,
          current_price: auction.current_price == null ? null : n2(auction.current_price),
          ends_at: auction.ends_at,
          my_highest_bid: n2(myHighest.amount),
          my_position: isLeader ? 'HIGHEST' : 'OUTBID',
          bucket,
          winner: attempt
            ? {
                status: attempt.status,
                final_amount: n2(attempt.final_amount),
                order_id: attempt.order_id ?? null,
                payment_deadline: attempt.payment_deadline,
                is_mine: attempt.bidder_id === userId,
              }
            : null,
        },
        bids: myBids.map((b: any) => ({ id: b.id, amount: n2(b.amount), accepted_at: b.accepted_at, status: b.status })),
      };
    });
  });
}

export async function listMyAuctions(vendorId: number, filter?: { status?: string }) {
  return withTenantContext(getServiceContext('auction.service', { userId: vendorId }), async (tx) => {
    const where: Record<string, unknown> = { vendor_id: vendorId };
    if (filter?.status) where.status = filter.status;
    const items = await tx.auction.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, slug: true, images: true } },
        current_bid: { select: { id: true, amount: true, accepted_at: true } },
        winners: {
          orderBy: { id: 'desc' },
          select: {
            id: true,
            status: true,
            final_amount: true,
            order_id: true,
            payment_deadline: true,
            bidder: { select: { first_name: true, last_name: true } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    const now = new Date();
    return items.map((a) => {
      const card = decorateAuctionCard(a, now);
      const attempt = pickCurrentWinner<any>(a.winners);
      return {
        ...card,
        winners: undefined,
        // The vendor sees a masked name, never the winner's account id.
        winner: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              final_amount: n2(attempt.final_amount),
              order_id: attempt.order_id ?? null,
              payment_deadline: attempt.payment_deadline,
              display_name: maskDisplayName(attempt.bidder?.first_name, attempt.bidder?.last_name),
            }
          : null,
      };
    });
  });
}

// ------------------------------------------------------------------
// Admin / Super Admin controls
// ------------------------------------------------------------------

export async function adminCancelAuction(
  adminId: number,
  auctionId: number,
  reason: string,
  meta?: { ipAddress?: string }
) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (!auctionTransitionAllowed(auction.status, 'CANCELLED')) {
      throw createError(409, 'AUCTION_INVALID_TRANSITION', `An auction in ${auction.status} cannot be cancelled`);
    }
    const updated = await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({ status: 'CANCELLED', cancelled_at: new Date(), cancelled_by: adminId, cancel_reason: reason }),
    });
    const closedAttempts = await closeLiveWinnerAttempt(tx, auction, 'Auction cancelled by an administrator — order voided');
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'cancelled',
      actorId: adminId, actorRole: 'ADMIN',
      metadata: { reason, closedWinnerAttempts: closedAttempts, ipAddress: meta?.ipAddress ?? null },
    });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(adminId, 'AUCTION_CANCELLED', 'auction', auctionId, { reason, auctionId });
    onPostCommit(() => broadcastAuctionBestEffort(auctionId, 'auction:cancelled', { auctionId, reason }));
    return updated;
  });
}

export async function adminResolveDispute(
  adminId: number,
  auctionId: number,
  resolution: { status: 'SOLD' | 'UNSOLD' | 'CANCELLED' | 'ENDED_AWAITING_PAYMENT'; note: string }
) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.status !== 'DISPUTED') {
      throw createError(409, 'AUCTION_NOT_DISPUTED', 'Only disputed auctions can be resolved this way');
    }
    if (!auctionTransitionAllowed(auction.status, resolution.status)) {
      throw createError(409, 'AUCTION_INVALID_TRANSITION', `Resolution ${resolution.status} is not valid from DISPUTED`);
    }
    // A resolution must leave the auction in a state that is actually
    // reachable, not just graph-legal:
    //  • SOLD requires money: a PAID attempt must exist. Marking SOLD from an
    //    opinion would create a sold auction with no paid order — exactly the
    //    P1 row the reconciliation query looks for.
    //  • ENDED_AWAITING_PAYMENT requires someone who can actually pay. With no
    //    live attempt the auction would wait forever (the sweep has nothing to
    //    expire), so the admin must choose UNSOLD and relist instead.
    const liveAttempts = await tx.auctionWinner.findMany({
      where: { auction_id: auctionId, status: { in: ['PENDING_PAYMENT', 'PAID'] } },
      select: { id: true, status: true },
    });
    if (resolution.status === 'SOLD' && !liveAttempts.some((w) => w.status === 'PAID')) {
      throw createError(409, 'AUCTION_NOT_PAID', 'No paid winning bid exists for this auction — it cannot be resolved to SOLD');
    }
    if (resolution.status === 'ENDED_AWAITING_PAYMENT' && !liveAttempts.some((w) => w.status === 'PENDING_PAYMENT')) {
      throw createError(409, 'AUCTION_NO_LIVE_WINNER', 'There is no winner waiting to pay — resolve to UNSOLD instead');
    }
    // Ending the sale voids everything still pending on it.
    const closedAttempts =
      resolution.status === 'UNSOLD' || resolution.status === 'CANCELLED'
        ? await closeLiveWinnerAttempt(tx, auction, `Auction dispute resolved to ${resolution.status} — order voided`)
        : [];
    const updated = await tx.auction.update({
      where: { id: auctionId },
      data: withTenantId({ status: resolution.status }),
    });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'dispute_resolved',
      actorId: adminId, actorRole: 'ADMIN',
      metadata: { resolution: resolution.status, note: resolution.note, closedWinnerAttempts: closedAttempts },
    });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(adminId, 'AUCTION_DISPUTE_RESOLVED', 'auction', auctionId, { resolution: resolution.status, note: resolution.note });
    return updated;
  });
}

export async function adminFlagDispute(auctionId: number, adminId: number, note: string) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (!auctionTransitionAllowed(auction.status, 'DISPUTED')) {
      throw createError(409, 'AUCTION_INVALID_TRANSITION', `An auction in ${auction.status} cannot be disputed`);
    }
    const updated = await tx.auction.update({ where: { id: auctionId }, data: { status: 'DISPUTED' } });
    await recordAuctionEvent(tx, {
      auctionId, tenantId: auction.tenant_id ?? null, eventType: 'disputed',
      actorId: adminId, actorRole: 'ADMIN', metadata: { note },
    });
    return updated;
  });
}

/** Cross-tenant discovery for the lifecycle job (platform context). */
/** Max auctions handled per lifecycle phase per tick. */
export const AUCTION_LIFECYCLE_BATCH_LIMIT = 200;

/**
 * Find the auctions a lifecycle tick has to act on.
 *
 * Each phase is capped at `limit` and ordered oldest-first, so a long outage
 * (worker down for hours) drains over successive ticks instead of loading the
 * entire backlog into one pass and holding the tick open. The scheduler also
 * refuses to overlap ticks, so an unbounded read here would stall recovery.
 */
export async function discoverAuctionsForLifecycle(now: Date, limit = AUCTION_LIFECYCLE_BATCH_LIMIT) {
  const take = Math.max(1, Math.min(1000, limit));
  return withTenantContext(auctionPlatformContext(), async (tx) => {
    const toActivate = await tx.auction.findMany({
      where: { status: 'SCHEDULED', starts_at: { lte: now } },
      select: { id: true, tenant_id: true },
      orderBy: { starts_at: 'asc' },
      take,
    });
    const toClose = await tx.auction.findMany({
      where: { status: { in: ['ACTIVE', 'ENDING'] }, ends_at: { lte: now } },
      select: { id: true, tenant_id: true },
      orderBy: { ends_at: 'asc' },
      take,
    });
    const endingSoon = await tx.auction.findMany({
      where: {
        status: 'ACTIVE',
        ends_at: { gt: now, lte: new Date(now.getTime() + AUCTION_ENDING_WINDOW_MINUTES * 60_000) },
      },
      select: { id: true, tenant_id: true },
      orderBy: { ends_at: 'asc' },
      take,
    });
    const expiredPayments = await tx.auctionWinner.findMany({
      where: {
        status: 'PENDING_PAYMENT',
        payment_deadline: { lte: now },
        auction: { status: { in: ['ENDED_AWAITING_PAYMENT', 'PAYMENT_PENDING'] } },
      },
      select: { id: true, auction_id: true, tenant_id: true },
      orderBy: { payment_deadline: 'asc' },
      take,
    });
    return { toActivate, toClose, endingSoon, expiredPayments };
  });
}

/** Lifecycle transitions executed by the durable job. */
export async function activateAuction(auctionId: number, tenantId: number | null): Promise<boolean> {
  return withTenantContext(getServiceContext('job.auctionLifecycle', { tenantId, platformRole: 'SUPER_ADMIN' }), async (tx) => {
    const guard = await tx.auction.updateMany({
      where: { id: auctionId, status: 'SCHEDULED', starts_at: { lte: new Date() } },
      data: withTenantId({ status: 'ACTIVE' }),
    });
    if (guard.count === 0) return false;
    await recordAuctionEvent(tx, { auctionId, tenantId, eventType: 'activated', actorId: null, actorRole: 'SYSTEM', metadata: {} });
    return true;
  });
}

export async function markAuctionEnding(auctionId: number, tenantId: number | null): Promise<boolean> {
  return withTenantContext(getServiceContext('job.auctionLifecycle', { tenantId, platformRole: 'SUPER_ADMIN' }), async (tx) => {
    const guard = await tx.auction.updateMany({
      where: { id: auctionId, status: 'ACTIVE' },
      data: withTenantId({ status: 'ENDING' }),
    });
    if (guard.count === 0) return false;
    await recordAuctionEvent(tx, { auctionId, tenantId, eventType: 'ending_soon', actorId: null, actorRole: 'SYSTEM', metadata: {} });
    onPostCommit(() => broadcastAuctionBestEffort(auctionId, 'auction:ending', { auctionId }));
    return true;
  });
}

/** Watcher count for vendor dashboards (anonymised — count only). */
export async function getAuctionWatcherCount(auctionId: number): Promise<number> {
  return withTenantContext(auctionPlatformContext(), async (tx) =>
    tx.auctionWatcher.count({ where: { auction_id: auctionId } })
  );
}

/** Vendor-facing anonymised bid history (masked names, amounts only). */
export async function getVendorBidHistory(auctionId: number, vendorId: number) {
  return withTenantContext(getServiceContext('auction.service'), async (tx) => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId }, select: { id: true, vendor_id: true } });
    if (!auction) throw createError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.vendor_id !== vendorId) throw createError(403, 'AUCTION_FORBIDDEN', 'Not your auction');
    return listBids(auctionId, 1, 100);
  });
}
