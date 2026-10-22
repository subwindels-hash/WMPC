import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  discoverEventsNeedingSynchronization,
  processClaimedEventTicketCleanupTx,
  synchronizeEventTicketCleanup,
} from '../src/services/eventTicketCleanup.service.js';
import type { EventTicketCleanup } from '@prisma/client';

let tenantId = 0;
let vendorId = 0;
let customerId = 0;
const eventIds: number[] = [];
const orderIds: number[] = [];
const cleanupIds: number[] = [];
const retentionPolicyIds: number[] = [];

interface Fixture {
  eventId: number;
  ticketId: number;
  purchaseId?: number;
  orderId?: number;
  job: EventTicketCleanup;
}

async function createFixture(options: {
  sold?: boolean;
  openDispute?: boolean;
  retentionHold?: boolean;
} = {}): Promise<Fixture> {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const event = await tx.event.create({
      data: {
        tenant_id: tenantId,
        vendor_id: vendorId,
        title: `Cleanup DB ${suffix}`,
        slug: `cleanup-db-${suffix}`,
        start_time: new Date('2026-10-10T16:00:00.000Z'),
        end_time: new Date('2026-10-10T17:00:00.000Z'),
        time_zone: 'Africa/Lagos',
        status: 'COMPLETED',
      },
    });
    eventIds.push(event.id);
    const ticket = await tx.eventTicket.create({
      data: {
        tenant_id: tenantId,
        event_id: event.id,
        name: 'General admission',
        price: 2500,
        quantity_total: 20,
        quantity_sold: options.sold ? 1 : 0,
      },
    });

    let orderId: number | undefined;
    let purchaseId: number | undefined;
    if (options.sold) {
      const order = await tx.order.create({
        data: {
          tenant_id: tenantId,
          order_number: `TIX-CLEANUP-${suffix}`,
          customer_id: customerId,
          vendor_id: vendorId,
          status: 'COMPLETED',
          subtotal: 2500,
          total_amount: 2500,
          payment_method: 'WALLET',
          payment_reference: `wallet-${suffix}`,
        },
      });
      orderId = order.id;
      orderIds.push(order.id);
      await tx.paymentTransaction.create({
        data: {
          tenant_id: tenantId,
          user_id: customerId,
          order_id: order.id,
          gateway: 'PAYSTACK',
          gateway_reference: `gateway-${suffix}`,
          amount: 2500,
          status: 'SUCCESS',
        },
      });
      const purchase = await tx.ticketPurchase.create({
        data: {
          tenant_id: tenantId,
          event_id: event.id,
          ticket_id: ticket.id,
          user_id: customerId,
          order_id: order.id,
          quantity: 1,
          unit_price: 2500,
          total_amount: 2500,
          status: 'CHECKED_IN',
          ticket_code: `WMPC-DB-${suffix}`,
          qr_code: 'data:image/png;base64,retain-until-due',
          checked_in_at: new Date('2026-10-10T17:30:00.000Z'),
          check_in_by: vendorId,
        },
      });
      purchaseId = purchase.id;
      if (options.openDispute) {
        await tx.dispute.create({
          data: {
            tenant_id: tenantId,
            order_id: order.id,
            opened_by: customerId,
            reason: 'Chargeback review in progress',
            status: 'OPEN',
          },
        });
      }
    }

    if (options.retentionHold) {
      const policy = await tx.retentionPolicy.create({
        data: {
          tenant_id: tenantId,
          entity_type: 'ticket_purchases',
          retention_days: 365,
          action: 'archive',
          is_active: true,
        },
      });
      retentionPolicyIds.push(policy.id);
    }

    await synchronizeEventTicketCleanup(tx, event.id);
    const scheduled = await tx.eventTicketCleanup.findUniqueOrThrow({ where: { ticket_id: ticket.id } });
    const job = await tx.eventTicketCleanup.update({
      where: { id: scheduled.id },
      data: {
        status: 'PROCESSING',
        processing_token: `lease-${suffix}`,
        lease_until: new Date(scheduled.scheduled_for.getTime() + 300_000),
        attempt_count: 1,
        last_attempt_at: scheduled.scheduled_for,
      },
    });
    cleanupIds.push(job.id);
    return { eventId: event.id, ticketId: ticket.id, orderId, purchaseId, job };
  });
}

async function process(fixture: Fixture, now: Date) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    processClaimedEventTicketCleanupTx(tx, fixture.job, now),
  );
}

describeDb('event ticket cleanup with real PostgreSQL and RLS', () => {
  beforeAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const suffix = uniq();
      const tenant = await tx.tenant.create({
        data: { name: `Ticket cleanup ${suffix}`, slug: `ticket-cleanup-${suffix}` },
      });
      tenantId = tenant.id;
      const vendorRole = await tx.role.upsert({
        where: { name: 'VENDOR' }, update: {}, create: { name: 'VENDOR' },
      });
      const customerRole = await tx.role.upsert({
        where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER' },
      });
      const vendor = await tx.user.create({
        data: {
          tenant_id: tenantId,
          email: `cleanup-vendor-${suffix}@example.test`,
          password_hash: 'test-only',
          first_name: 'Cleanup',
          last_name: 'Vendor',
          role_id: vendorRole.id,
        },
      });
      const customer = await tx.user.create({
        data: {
          tenant_id: tenantId,
          email: `cleanup-customer-${suffix}@example.test`,
          password_hash: 'test-only',
          first_name: 'Cleanup',
          last_name: 'Customer',
          role_id: customerRole.id,
        },
      });
      vendorId = vendor.id;
      customerId = customer.id;
    });
  }, 60_000);

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (cleanupIds.length) {
        await tx.auditLog.deleteMany({ where: { entity_type: 'event_ticket_cleanup', entity_id: { in: cleanupIds } } });
        await tx.eventTicketCleanup.deleteMany({ where: { id: { in: cleanupIds } } });
      }
      if (orderIds.length) {
        await tx.dispute.deleteMany({ where: { order_id: { in: orderIds } } });
        await tx.refund.deleteMany({ where: { order_id: { in: orderIds } } });
        await tx.paymentTransaction.deleteMany({ where: { order_id: { in: orderIds } } });
      }
      if (eventIds.length) {
        await tx.ticketPurchase.deleteMany({ where: { event_id: { in: eventIds } } });
        await tx.eventTicket.deleteMany({ where: { event_id: { in: eventIds } } });
        await tx.event.deleteMany({ where: { id: { in: eventIds } } });
      }
      if (orderIds.length) await tx.order.deleteMany({ where: { id: { in: orderIds } } });
      if (retentionPolicyIds.length) await tx.retentionPolicy.deleteMany({ where: { id: { in: retentionPolicyIds } } });
      if (vendorId || customerId) {
        await tx.user.deleteMany({ where: { id: { in: [vendorId, customerId].filter(Boolean) } } });
      }
      if (tenantId) await tx.tenant.deleteMany({ where: { id: tenantId } });
    });
  }, 60_000);

  itDb('does nothing destructive before the exact retention boundary', async () => {
    const fixture = await createFixture();
    const result = await process(fixture, new Date(fixture.job.scheduled_for.getTime() - 1));
    expect(result.outcome).toBe('RESCHEDULED');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      expect(await tx.eventTicket.findUnique({ where: { id: fixture.ticketId } })).toMatchObject({ listing_status: 'ACTIVE' });
      expect(await tx.eventTicketCleanup.findUnique({ where: { id: fixture.job.id } })).toMatchObject({ status: 'SCHEDULED' });
    });
  });

  itDb('deletes an unsold listing at the boundary and replays without duplicate work', async () => {
    const fixture = await createFixture();
    expect((await process(fixture, fixture.job.scheduled_for)).outcome).toBe('DELETED');
    expect((await process(fixture, fixture.job.scheduled_for)).outcome).toBe('ALREADY_ABSENT');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      expect(await tx.eventTicket.findUnique({ where: { id: fixture.ticketId } })).toBeNull();
      expect(await tx.eventTicketCleanup.findUnique({ where: { id: fixture.job.id } })).toMatchObject({
        status: 'COMPLETED', outcome: 'DELETED', purchase_count: 0,
      });
      expect(await tx.auditLog.count({
        where: { entity_type: 'event_ticket_cleanup', entity_id: fixture.job.id, action_type: 'event_ticket_cleanup_completed' },
      })).toBe(1);
    });
  });

  itDb('revokes sold-ticket access but preserves purchase, order, payment and attendance records', async () => {
    const fixture = await createFixture({ sold: true });
    const before = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => ({
      order: await tx.order.findUniqueOrThrow({ where: { id: fixture.orderId! } }),
      payment: await tx.paymentTransaction.findFirstOrThrow({ where: { order_id: fixture.orderId! } }),
      purchase: await tx.ticketPurchase.findUniqueOrThrow({ where: { id: fixture.purchaseId! } }),
    }));
    expect((await process(fixture, fixture.job.scheduled_for)).outcome).toBe('ARCHIVED');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const purchase = await tx.ticketPurchase.findUniqueOrThrow({ where: { id: fixture.purchaseId! } });
      expect(purchase).toMatchObject({
        order_id: fixture.orderId,
        ticket_code: before.purchase.ticket_code,
        status: 'CHECKED_IN',
        checked_in_at: before.purchase.checked_in_at,
        check_in_by: vendorId,
        qr_code: null,
        access_revoked_reason: 'EVENT_RETENTION_EXPIRED',
      });
      expect(purchase.access_revoked_at).not.toBeNull();
      expect(await tx.order.findUnique({ where: { id: fixture.orderId! } })).toEqual(before.order);
      expect(await tx.paymentTransaction.findFirst({ where: { order_id: fixture.orderId! } })).toEqual(before.payment);
      expect(await tx.eventTicket.findUnique({ where: { id: fixture.ticketId } })).toMatchObject({ listing_status: 'DELISTED' });
    });
  });

  itDb('delists but does not revoke access while a dispute is unresolved', async () => {
    const fixture = await createFixture({ sold: true, openDispute: true });
    const result = await process(fixture, fixture.job.scheduled_for);
    expect(result).toMatchObject({ outcome: 'DEFERRED', reasons: ['OPEN_DISPUTE'] });
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      expect(await tx.eventTicket.findUnique({ where: { id: fixture.ticketId } })).toMatchObject({ listing_status: 'DELISTED' });
      expect(await tx.ticketPurchase.findUnique({ where: { id: fixture.purchaseId! } })).toMatchObject({
        qr_code: 'data:image/png;base64,retain-until-due', access_revoked_at: null,
      });
      expect(await tx.dispute.findUnique({ where: { order_id: fixture.orderId! } })).toMatchObject({ status: 'OPEN' });
      expect(await tx.eventTicketCleanup.findUnique({ where: { id: fixture.job.id } })).toMatchObject({
        status: 'DEFERRED', deferral_reason: 'OPEN_DISPUTE',
      });
    });
  });

  itDb('honors a longer legal retention policy and recalculates a rescheduled event', async () => {
    const held = await createFixture({ sold: true, retentionHold: true });
    expect((await process(held, held.job.scheduled_for)).outcome).toBe('DEFERRED');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      expect(await tx.ticketPurchase.findUnique({ where: { id: held.purchaseId! } })).toMatchObject({ access_revoked_at: null });

      const moved = await createFixture();
      const newEnd = new Date('2026-11-20T17:00:00.000Z');
      await tx.event.update({ where: { id: moved.eventId }, data: { end_time: newEnd } });
      const result = await withTenantContext(TEST_SUPER_CONTEXT, (inner) =>
        processClaimedEventTicketCleanupTx(inner, moved.job, moved.job.scheduled_for),
      );
      expect(result.outcome).toBe('RESCHEDULED');
      expect(await tx.eventTicketCleanup.findUnique({ where: { id: moved.job.id } })).toMatchObject({
        status: 'SCHEDULED', scheduled_for: new Date('2026-12-20T17:00:00.000Z'),
      });
      expect(await tx.eventTicket.findUnique({ where: { id: moved.ticketId } })).toMatchObject({ listing_status: 'ACTIVE' });
    });
  });

  itDb('discovers legacy/missing schedules with parameterized PostgreSQL anti-joins', async () => {
    const fixture = await createFixture();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.eventTicketCleanup.delete({ where: { id: fixture.job.id } });
    });
    const missing = await discoverEventsNeedingSynchronization(100);
    expect(missing).toContain(fixture.eventId);

    const recreated = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await synchronizeEventTicketCleanup(tx, fixture.eventId);
      return tx.eventTicketCleanup.findUniqueOrThrow({ where: { ticket_id: fixture.ticketId } });
    });
    cleanupIds.push(recreated.id);
    const synchronized = await discoverEventsNeedingSynchronization(100);
    expect(synchronized).not.toContain(fixture.eventId);
  });
});
