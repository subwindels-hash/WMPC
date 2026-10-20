import { withTenantContext, withTenantId, getServiceContext } from '../config/database.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { notify } from './notification.service.js';
import type { FraudSignal } from './auction.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Auction Module — fraud prevention glue
//
// Reuses the EXISTING fraud_alerts queue and admin review surface
// (FraudAlert + fraud.service workflows). Auction-specific signals
// are merely new alert types, not a second fraud system.
//
// Doctrine (spec §13): risk signals are PROPORTIONATE. A shared
// network address is a signal, never proof; every automated flag
// lands in PENDING_REVIEW for a human, and no customer is
// penalised automatically by this module.
// ============================================================

export async function createAuctionFraudAlert(input: {
  auctionId: number;
  bidderId: number | null;
  vendorId: number;
  signals: FraudSignal[];
  amount: number;
  evidence?: Record<string, unknown>;
}): Promise<{ created: boolean }> {
  if (input.signals.length === 0) return { created: false };
  const top = input.signals.reduce((a, b) => (b.severity > a.severity ? b : a));
  // The reviewer cares about the ACCOUNT under suspicion. For a bidder-side
  // signal that is the bidder; when no bidder is attributable (vendor-side
  // patterns) it falls back to the vendor so the alert is never unassigned.
  const targetUserId = input.bidderId ?? input.vendorId;

  // Alert types are the vocabulary the existing fraud-review queue already
  // filters on. A high-value bid from a fresh or unverified account is a
  // *pattern* signal, not evidence of self-bidding: mapping it to
  // AUCTION_SELF_BID would put the wrong label in front of the reviewer and
  // skew any count of self-bid incidents.
  const alertType =
    top.kind === 'VENDOR_NETWORK_BID'
      ? 'AUCTION_SHILL_BIDDING'
      : top.kind === 'SHARED_NETWORK_BIDDERS'
        ? 'AUCTION_SELF_BID'
        : 'AUCTION_SUSPICIOUS_PATTERN';

  try {
    return await withTenantContext(getServiceContext('auctionFraud.service'), async (tx) => {
      const alert = await tx.fraudAlert.create({
        data: withTenantId({
          alert_type: alertType as never,
          severity: Math.min(100, Math.max(0, top.severity)),
          status: 'PENDING_REVIEW',
          target_user_id: targetUserId,
          title: `Auction risk signal: ${top.kind.replace(/_/g, ' ').toLowerCase()}`,
          description: `Auction #${input.auctionId} bid of ₦${input.amount.toLocaleString()} raised ${input.signals.length} risk signal(s): ${input.signals.map((s) => s.kind).join(', ')}. Review is required — this flag alone is not proof of fraud.`,
          evidence: {
            auctionId: input.auctionId,
            bidderId: input.bidderId,
            vendorId: input.vendorId,
            amount: input.amount,
            ...(input.evidence ?? {}),
          },
          risk_factors: input.signals as unknown as never,
        }),
      });
      // Notify every admin so a human reviews it; auction bids are never
      // auto-cancelled on this basis.
      try {
        const admins = await tx.user.findMany({
          where: { role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } }, account_status: 'ACTIVE' },
          select: { id: true },
          take: 50,
        });
        for (const a of admins) {
          await notify(a.id, {
            type: 'FRAUD',
            title: 'Auction fraud alert needs review',
            body: `Auction #${input.auctionId}: ${top.kind.replace(/_/g, ' ').toLowerCase()} (severity ${top.severity}).`,
            data: { auctionId: input.auctionId, alertId: alert.id, entityType: 'fraud_alert', entityId: alert.id },
          });
        }
      } catch { /* notification is best-effort */ }
      return { created: true };
    });
  } catch (err) {
    // Fraud reporting must never break a legitimate bid.
    console.error('[auctionFraud] alert creation failed (non-fatal):', (err as Error).message);
    return { created: false };
  }
}

export async function notifyAdminsOfSuspiciousCancellation(
  auctionId: number,
  vendorId: number,
  reason: string
): Promise<void> {
  try {
    await withTenantContext(getServiceContext('auctionFraud.service'), async (tx) => {
      const admins = await tx.user.findMany({
        where: { role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } }, account_status: 'ACTIVE' },
        select: { id: true },
        take: 50,
      });
      for (const a of admins) {
        await notify(a.id, {
          type: 'MARKETPLACE',
          title: 'Suspicious auction cancellation',
          body: `Vendor #${vendorId} cancelled auction #${auctionId} while it had bids. Reason: ${reason}. Review required.`,
          data: { auctionId, vendorId, entityType: 'auction', entityId: auctionId },
        });
      }
    });
  } catch (err) {
    console.error('[auctionFraud] admin cancellation notice failed (non-fatal):', (err as Error).message);
  }
}

/** Winning-payment-failure pattern — repeated non-paying winners. */
export async function flagRepeatNonPayingBidder(bidderId: number): Promise<void> {
  try {
    await withTenantContext(getServiceContext('auctionFraud.service'), async (tx) => {
      const expired = await tx.auctionWinner.count({
        where: { bidder_id: bidderId, status: 'EXPIRED' },
      });
      if (expired < 2) return;
      await tx.fraudAlert.create({
        data: withTenantId({
          alert_type: 'AUCTION_SUSPICIOUS_PATTERN' as never,
          severity: Math.min(90, 40 + expired * 15),
          status: 'PENDING_REVIEW',
          target_user_id: bidderId,
          title: 'Repeated auction non-payment',
          description: `Bidder #${bidderId} has ${expired} expired auction wins without payment.`,
          evidence: { bidderId, expiredWins: expired },
          risk_factors: [{ kind: 'REPEAT_NON_PAYMENT', severity: 60, detail: `${expired} expired wins` }] as unknown as never,
        }),
      });
    });
  } catch (err) {
    console.error('[auctionFraud] non-payment flag failed (non-fatal):', (err as Error).message);
  }
}

// Re-exported for the auction service's dynamic import surface.
export { prisma };
