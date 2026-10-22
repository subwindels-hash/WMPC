import { describe, expect, it, vi } from 'vitest';
import type { EventTicketCleanup, Prisma } from '@prisma/client';
import { processClaimedEventTicketCleanupTx } from '../src/services/eventTicketCleanup.service.js';
import { calculateEventTicketRetention } from '../src/services/eventTicketRetention.js';

const endTime = new Date('2026-10-10T17:00:00.000Z');
const schedule = calculateEventTicketRetention({
  status: 'COMPLETED', endTime, timeZone: 'Africa/Lagos',
})!;

function claimedJob(): EventTicketCleanup {
  return {
    id: 901,
    tenant_id: 41,
    ticket_id: 71,
    event_id: 81,
    event_title: 'Retention test',
    ticket_name: 'General admission',
    status: 'PROCESSING',
    policy: schedule.policy,
    retention_anchor: schedule.retentionAnchor,
    retention_days: schedule.retentionDays,
    time_zone: schedule.timeZone,
    scheduled_for: schedule.scheduledFor,
    attempt_count: 1,
    last_attempt_at: schedule.scheduledFor,
    next_retry_at: null,
    processing_token: 'lease-901',
    lease_until: new Date(schedule.scheduledFor.getTime() + 300_000),
    deferral_reason: null,
    override_reason: null,
    last_error: null,
    listing_removed_at: null,
    purchase_count: 0,
    access_revoked_count: 0,
    public_listing_count: 0,
    outcome: null,
    permanently_deleted_at: null,
    processed_at: null,
    created_at: endTime,
    updated_at: endTime,
  };
}

function fixture(job = claimedJob(), purchaseCount = 0) {
  const event = {
    id: job.event_id,
    tenant_id: job.tenant_id,
    title: job.event_title,
    status: 'COMPLETED',
    end_time: endTime,
    time_zone: 'Africa/Lagos',
    cancelled_at: null,
  };
  const ticket = {
    id: job.ticket_id,
    event_id: job.event_id,
    name: job.ticket_name,
    quantity_sold: purchaseCount,
    listing_status: 'ACTIVE',
  };
  const tx = {
    eventTicketCleanup: {
      findFirst: vi.fn().mockResolvedValue(job),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    event: { findUnique: vi.fn().mockResolvedValue(event) },
    eventTicket: {
      findUnique: vi.fn()
        .mockResolvedValueOnce(ticket)
        .mockResolvedValue({ quantity_sold: purchaseCount, listing_status: 'DELISTED' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    ticketPurchase: {
      count: vi.fn().mockResolvedValue(purchaseCount),
      aggregate: vi.fn().mockResolvedValue({ _max: { created_at: endTime } }),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: purchaseCount }),
      deleteMany: vi.fn(),
    },
    retentionPolicy: { findMany: vi.fn().mockResolvedValue([]) },
    product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    walletLedger: { count: vi.fn().mockResolvedValue(0) },
    paymentIntent: { findMany: vi.fn().mockResolvedValue([]) },
    dispute: { count: vi.fn().mockResolvedValue(0) },
    paymentDispute: { count: vi.fn().mockResolvedValue(0) },
    refund: { count: vi.fn().mockResolvedValue(0) },
    paymentTransaction: { count: vi.fn().mockResolvedValue(0) },
    order: { count: vi.fn().mockResolvedValue(0), deleteMany: vi.fn() },
    escrowLedger: { count: vi.fn().mockResolvedValue(0) },
    vendorSettlement: { count: vi.fn().mockResolvedValue(0) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  return { tx, ticket };
}

describe('event ticket cleanup processor', () => {
  it('does not delete or revoke anything before end + 30 days', async () => {
    const { tx } = fixture();
    const result = await processClaimedEventTicketCleanupTx(
      tx as unknown as Prisma.TransactionClient,
      claimedJob(),
      new Date(schedule.scheduledFor.getTime() - 1),
    );
    expect(result.outcome).toBe('RESCHEDULED');
    expect(tx.eventTicket.deleteMany).not.toHaveBeenCalled();
    expect(tx.eventTicket.updateMany).not.toHaveBeenCalled();
    expect(tx.ticketPurchase.updateMany).not.toHaveBeenCalled();
    expect(tx.ticketPurchase.count).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action_type: 'event_ticket_cleanup_rescheduled' }),
    }));
  });

  it('permanently deletes only a confirmed unsold, delisted ticket type', async () => {
    const { tx } = fixture();
    const result = await processClaimedEventTicketCleanupTx(
      tx as unknown as Prisma.TransactionClient,
      claimedJob(),
      schedule.scheduledFor,
    );
    expect(result).toMatchObject({ outcome: 'DELETED', purchaseCount: 0, accessRevokedCount: 0 });
    expect(tx.eventTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { listing_status: 'DELISTED', delisted_at: schedule.scheduledFor },
    }));
    expect(tx.eventTicket.deleteMany).toHaveBeenCalledWith({
      where: { id: 71, listing_status: 'DELISTED' },
    });
    expect(tx.ticketPurchase.deleteMany).not.toHaveBeenCalled();
    expect(tx.order.deleteMany).not.toHaveBeenCalled();
  });

  it('archives a sold listing and revokes QR access while retaining every purchase', async () => {
    const { tx } = fixture(claimedJob(), 2);
    const result = await processClaimedEventTicketCleanupTx(
      tx as unknown as Prisma.TransactionClient,
      claimedJob(),
      schedule.scheduledFor,
    );
    expect(result).toMatchObject({ outcome: 'ARCHIVED', purchaseCount: 2, accessRevokedCount: 2 });
    expect(tx.ticketPurchase.updateMany).toHaveBeenCalledWith({
      where: { ticket_id: 71, access_revoked_at: null },
      data: {
        qr_code: null,
        access_revoked_at: schedule.scheduledFor,
        access_revoked_reason: 'EVENT_RETENTION_EXPIRED',
      },
    });
    expect(tx.eventTicket.deleteMany).not.toHaveBeenCalled();
    expect(tx.ticketPurchase.deleteMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action_type: 'event_ticket_cleanup_completed',
        metadata: expect.objectContaining({ financialRecordsPreserved: true }),
      }),
    }));
  });

  it('delists but defers all destructive work while an order dispute is open', async () => {
    const { tx } = fixture(claimedJob(), 1);
    tx.ticketPurchase.findMany.mockResolvedValue([{ order_id: 44 }]);
    tx.dispute.count.mockResolvedValue(1);
    const result = await processClaimedEventTicketCleanupTx(
      tx as unknown as Prisma.TransactionClient,
      claimedJob(),
      schedule.scheduledFor,
    );
    expect(result).toMatchObject({ outcome: 'DEFERRED', reasons: ['OPEN_DISPUTE'] });
    expect(tx.eventTicket.updateMany).toHaveBeenCalled(); // public removal is allowed
    expect(tx.ticketPurchase.updateMany).not.toHaveBeenCalled();
    expect(tx.eventTicket.deleteMany).not.toHaveBeenCalled();
    expect(tx.eventTicketCleanup.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'DEFERRED', deferral_reason: 'OPEN_DISPUTE' }),
    }));
  });

  it('replays an already completed/missing claim without duplicate side effects', async () => {
    const job = claimedJob();
    const { tx } = fixture(job);
    tx.eventTicketCleanup.findFirst.mockResolvedValue(null);
    const result = await processClaimedEventTicketCleanupTx(
      tx as unknown as Prisma.TransactionClient,
      job,
      schedule.scheduledFor,
    );
    expect(result.outcome).toBe('ALREADY_ABSENT');
    expect(tx.eventTicket.deleteMany).not.toHaveBeenCalled();
    expect(tx.ticketPurchase.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
