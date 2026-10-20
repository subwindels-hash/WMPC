import { withTenantContext, getServiceContext } from '../config/database.js';
import {
  discoverAuctionsForLifecycle,
  activateAuction,
  markAuctionEnding,
  closeAuction,
  expireWinnerPayment,
  recordAuctionEvent,
} from '../services/auction.service.js';

// ------------------------------------------------------------------
// Auction Lifecycle Job (Session 37, spec §9)
//
// Durable, idempotent sweep over server-controlled timestamps:
//   • SCHEDULED → ACTIVE once starts_at has passed
//   • ACTIVE    → ENDING inside the closing window (drives the
//                 final countdown state for viewers)
//   • ACTIVE/ENDING → closed once ends_at has passed, running the
//                 documented winner-selection outcomes
//   • PENDING_PAYMENT winners past their deadline → expired, then
//                 the published fallback policy runs
//
// Failure recovery: every transition is a guarded conditional
// update (updateMany with the expected `from` status), so a retry
// after a crash mid-sweep is a no-op rather than a duplicate. Each
// row is processed in its OWN short transaction — never one giant
// transaction — and a single failure is logged and surfaced as an
// auction_event (lifecycle_failed) instead of aborting the sweep.
// Unprocessed rows are simply picked up by the next tick, so a
// worker restart never loses an auction.
// ------------------------------------------------------------------

const TICK_INTERVAL_MS = 60 * 1000;
const ENDING_WINDOW_SENTINEL = 10; // minutes; must match auction.service

export interface AuctionLifecycleSummary {
  activated: number;
  markingEnding: number;
  closed: number;
  expiredWinners: number;
  failed: number;
  checked: number;
}

async function recordLifecycleFailure(auctionId: number, tenantId: number | null, error: unknown): Promise<void> {
  try {
    await withTenantContext(
      getServiceContext('job.auctionLifecycle', { tenantId, platformRole: 'SUPER_ADMIN' }),
      async (tx) => {
        await recordAuctionEvent(tx, {
          auctionId,
          tenantId,
          eventType: 'lifecycle_failed',
          actorId: null,
          actorRole: 'SYSTEM',
          metadata: { error: (error as Error).message, at: new Date().toISOString() },
        });
      }
    );
  } catch {
    // Never let bookkeeping failure abort the sweep.
  }
}

export async function runAuctionLifecycleJob(now: Date = new Date()): Promise<AuctionLifecycleSummary> {
  const summary: AuctionLifecycleSummary = {
    activated: 0,
    markingEnding: 0,
    closed: 0,
    expiredWinners: 0,
    failed: 0,
    checked: 0,
  };

  let discovered;
  try {
    discovered = await discoverAuctionsForLifecycle(now);
  } catch (err) {
    console.error('[AuctionLifecycle] discovery failed:', (err as Error).message);
    summary.failed++;
    return summary;
  }

  summary.checked =
    discovered.toActivate.length +
    discovered.toClose.length +
    discovered.endingSoon.length +
    discovered.expiredPayments.length;

  // 1) Activate scheduled auctions whose start time has arrived.
  for (const auction of discovered.toActivate) {
    try {
      if (await activateAuction(auction.id, auction.tenant_id ?? null)) summary.activated++;
    } catch (err) {
      summary.failed++;
      console.error(`[AuctionLifecycle] activate failed for auction ${auction.id}:`, (err as Error).message);
      await recordLifecycleFailure(auction.id, auction.tenant_id ?? null, err);
    }
  }

  // 2) Flag auctions entering the closing window (drives ENDING UI state).
  for (const auction of discovered.endingSoon) {
    try {
      if (await markAuctionEnding(auction.id, auction.tenant_id ?? null)) summary.markingEnding++;
    } catch (err) {
      summary.failed++;
      console.error(`[AuctionLifecycle] ending flag failed for auction ${auction.id}:`, (err as Error).message);
      await recordLifecycleFailure(auction.id, auction.tenant_id ?? null, err);
    }
  }

  // 3) Close auctions whose end time has passed.
  for (const auction of discovered.toClose) {
    try {
      const result = await closeAuction(auction.id);
      if (result.outcome === 'SOLD' || result.outcome === 'NO_BIDS' || result.outcome === 'RESERVE_NOT_MET') {
        summary.closed++;
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      // A concurrent handler already closed it — that is success, not failure.
      if (code === 'AUCTION_INVALID_STATE' || code === 'AUCTION_NOT_ENDED') continue;
      summary.failed++;
      console.error(`[AuctionLifecycle] close failed for auction ${auction.id}:`, (err as Error).message);
      await recordLifecycleFailure(auction.id, auction.tenant_id ?? null, err);
    }
  }

  // 4) Expire unpaid winners past their deadline (Scenario E).
  for (const won of discovered.expiredPayments) {
    try {
      await expireWinnerPayment(won.auction_id);
      summary.expiredWinners++;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'AUCTION_WINNER_RESOLVED' || code === 'AUCTION_NOT_AWAITING_PAYMENT' || code === 'AUCTION_DEADLINE_NOT_PASSED') {
        continue; // raced with the winner paying just in time
      }
      summary.failed++;
      console.error(`[AuctionLifecycle] expire failed for auction ${won.auction_id}:`, (err as Error).message);
      await recordLifecycleFailure(won.auction_id, won.tenant_id ?? null, err);
    }
  }

  if (summary.checked > 0) {
    console.log(
      `[AuctionLifecycle] tick: activated=${summary.activated} ending=${summary.markingEnding} closed=${summary.closed} expired=${summary.expiredWinners} failed=${summary.failed}`
    );
  }
  return summary;
}

// ---- Scheduler registration (same pattern as escrowRelease.job) ----

let running = false;
let timer: NodeJS.Timeout | null = null;

export function startAuctionLifecycleWorker(intervalMs = TICK_INTERVAL_MS): void {
  if (timer) return; // already scheduled
  console.log(`[AuctionLifecycle] Scheduler started (every ${Math.round(intervalMs / 1000)}s)`);
  timer = setInterval(async () => {
    if (running) return; // overlap guard
    running = true;
    try {
      await runAuctionLifecycleJob();
    } catch (err) {
      console.error('[AuctionLifecycle] Tick failed:', (err as Error).message);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
}

export function stopAuctionLifecycleWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
